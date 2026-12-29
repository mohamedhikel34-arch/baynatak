-- ============================================================
-- بياناتك — مخطط قاعدة البيانات (PostgreSQL / Supabase)
-- التطبيق الحالي يعمل محليًا بتخزين JSON بنفس الشكل.
-- لتفعيل Supabase: نفّذ هذا الملف في SQL Editor ثم املأ متغيرات البيئة.
-- ملاحظة: لا تُخزَّن صفوف الملفات هنا — النتائج المجمّعة فقط.
-- ============================================================

create extension if not exists "pgcrypto";

-- المستخدمون
create table if not exists users (
  id                text primary key default ('usr_' || encode(gen_random_bytes(9), 'hex')),
  name              text not null,
  email             citext unique not null,
  password_hash     text not null,                 -- scrypt (خادم) أو Supabase Auth
  is_admin          boolean not null default false,
  status            text not null default 'active' check (status in ('active','suspended')),
  subscription_plan text check (subscription_plan in ('single','monthly','yearly')),
  credits           integer not null default 0,
  used_this_period  integer not null default 0,
  period_start      timestamptz,
  expires_at        timestamptz,
  created_at        timestamptz not null default now()
);

-- الجلسات (كوكي HttpOnly)
create table if not exists sessions (
  token      text primary key,
  user_id    text not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists sessions_user_idx on sessions(user_id);

-- الملفات الأصلية (المسار في تخزين خاص غير عام)
create table if not exists files (
  id            text primary key default ('file_' || encode(gen_random_bytes(9), 'hex')),
  user_id       text not null references users(id) on delete cascade,
  original_name text not null,
  storage_key   text not null,           -- مفتاح داخل bucket خاص
  mime          text,
  byte_size     bigint not null,
  sha256        text,
  created_at    timestamptz not null default now(),
  delete_after  timestamptz not null,    -- 30 يومًا افتراضيًا
  deleted_at    timestamptz
);
create index if not exists files_user_idx on files(user_id);
create index if not exists files_retention_idx on files(delete_after) where deleted_at is null;

-- الطلبات وحالة الدفع والتحليل
create table if not exists orders (
  id                   text primary key default ('ord_' || encode(gen_random_bytes(9), 'hex')),
  user_id              text not null references users(id) on delete cascade,
  plan_id              text not null check (plan_id in ('single','monthly','yearly')),
  plan_label           text not null,
  amount               numeric(12,2) not null,
  currency             text not null default 'EGP',
  status               text not null default 'pending_payment'
                       check (status in ('pending_payment','paid','analyzing','completed','failed','canceled')),
  stage                text,                      -- reading | analyzing | saving | done | error
  payment_status       text not null default 'unpaid'
                       check (payment_status in ('unpaid','paid','failed','canceled')),
  payment_mode         text,                      -- mock | paymob | entitlement
  payment_ref          text,
  provider_order_id    text,
  file_id              text references files(id) on delete set null,
  file_name            text,
  domain               text not null,
  domain_label         text,
  mapping              jsonb not null default '{}'::jsonb,
  exclude_duplicates   boolean not null default false,
  entitlement_consumed boolean not null default false,
  entitlement_refunded boolean not null default false,
  retries              integer not null default 0,
  error_code           text,
  error_message        text,
  report_id            text,
  created_at           timestamptz not null default now(),
  paid_at              timestamptz,
  started_at           timestamptz,
  completed_at         timestamptz,
  failed_at            timestamptz
);
create index if not exists orders_user_idx on orders(user_id, created_at desc);
create index if not exists orders_status_idx on orders(status);

-- التقارير (نتائج مجمّعة فقط، بدون صفوف خام)
create table if not exists reports (
  id             text primary key default ('rep_' || encode(gen_random_bytes(9), 'hex')),
  order_id       text references orders(id) on delete cascade,
  user_id        text not null references users(id) on delete cascade,
  title          text not null,
  domain         text not null,
  domain_label   text,
  analysis_type  text,
  file_name      text,
  file_size      bigint,
  sheet_name     text,
  row_count      integer not null default 0,
  used_rows      integer not null default 0,
  headers        jsonb not null default '[]'::jsonb,
  mapping        jsonb not null default '{}'::jsonb,
  summary        jsonb not null default '{}'::jsonb,   -- KPIs + series + cube + top lists
  findings       jsonb not null default '[]'::jsonb,
  warnings       jsonb not null default '[]'::jsonb,
  methods        jsonb not null default '[]'::jsonb,
  kpi_status     jsonb not null default '[]'::jsonb,
  analyzed_at    timestamptz not null default now()
);
create index if not exists reports_user_idx on reports(user_id, analyzed_at desc);

-- الأسئلة الشائعة (قابلة للتعديل من الإدارة)
create table if not exists faqs (
  id         text primary key default ('faq_' || encode(gen_random_bytes(6), 'hex')),
  question   text not null,
  answer     text not null,
  sort_order integer not null default 0,
  active     boolean not null default true
);

-- إعدادات الموقع والأسعار (صف واحد)
create table if not exists settings (
  id         integer primary key default 1 check (id = 1),
  plans      jsonb not null,
  site_texts jsonb not null default '{}'::jsonb,
  business_types jsonb not null default '[]'::jsonb,
  max_file_mb integer not null default 20,
  retention_days integer not null default 30,
  support_email text,
  support_phone text,
  updated_at timestamptz not null default now()
);

-- تذاكر الدعم
create table if not exists support_tickets (
  id         text primary key default ('tkt_' || encode(gen_random_bytes(8), 'hex')),
  user_id    text references users(id) on delete set null,
  order_id   text,
  email      text not null,
  subject    text,
  message    text not null,
  status     text not null default 'open' check (status in ('open','in_progress','closed')),
  created_at timestamptz not null default now()
);

-- سجل الوصول (بدون محتوى ملفات)
create table if not exists access_log (
  id         bigserial primary key,
  actor_id   text,
  action     text not null,
  target     text,
  created_at timestamptz not null default now()
);

-- ============================================================
-- Row Level Security (Supabase)
-- كل مستخدم يرى ملفاته وتقاريره فقط. عمليات الخادم تستخدم service_role.
-- ============================================================
alter table users           enable row level security;
alter table sessions        enable row level security;
alter table files           enable row level security;
alter table orders          enable row level security;
alter table reports         enable row level security;
alter table support_tickets enable row level security;

create policy "own profile"  on users  for select using (auth.uid()::text = id);
create policy "own files"    on files  for all    using (auth.uid()::text = user_id);
create policy "own orders"   on orders for select using (auth.uid()::text = user_id);
create policy "own reports"  on reports for all   using (auth.uid()::text = user_id);
create policy "own tickets"  on support_tickets for select using (auth.uid()::text = user_id);

-- ============================================================
-- تخزين خاص للملفات الأصلية (Supabase Storage)
-- ============================================================
insert into storage.buckets (id, name, public)
values ('uploads', 'uploads', false)
on conflict (id) do nothing;

-- لا قراءة عامة: الوصول عبر روابط موقّعة مؤقتة فقط ينشئها الخادم
create policy "no public read" on storage.objects
  for select using (bucket_id = 'uploads' and auth.role() = 'service_role');
