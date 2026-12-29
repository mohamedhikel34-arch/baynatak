-- ============================================================
-- بياناتك — Supabase schema (v2: Supabase Auth + RLS + Storage)
-- يُنفّذ مرة واحدة على مشروع Supabase جديد (SQL Editor أو supabase db push).
-- ملاحظة: التطبيق الحالي ما زال يخزّن محليًا (JSON) حتى تُنفّذ طبقة Supabase
-- في الكود. الملف ده هو مخطط القاعدة نفسه، جاهز للتنفيذ والاختبار.
-- ============================================================

create extension if not exists "pgcrypto";
create extension if not exists "citext";

-- التحقق من جسم الدوال بيتأجل لحد ما الجداول تتعمل
set check_function_bodies = off;

-- ---------- دوال مساعدة ----------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- هل المستخدم الحالي مدير؟ (security definer لتجنّب تكرار RLS داخل السياسات)
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false);
$$;

-- ---------- الملف الشخصي (مرتبط بـauth.users) ----------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       citext not null unique,
  full_name   text,
  is_admin    boolean not null default false,
  status      text not null default 'active' check (status in ('active','suspended')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- الاشتراكات ----------
create table if not exists public.subscriptions (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references public.profiles(id) on delete cascade,
  plan                  text not null check (plan in ('single','monthly','yearly')),
  status                text not null default 'active' check (status in ('active','expired','canceled')),
  current_period_start  timestamptz not null default now(),
  current_period_end    timestamptz,
  files_limit           integer not null default 1,
  files_used            integer not null default 0,
  credits               integer not null default 0,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index if not exists subscriptions_user_idx on public.subscriptions(user_id, created_at desc);
drop trigger if exists trg_subscriptions_updated on public.subscriptions;
create trigger trg_subscriptions_updated before update on public.subscriptions
  for each row execute function public.set_updated_at();

-- ---------- الملفات (البيانات الوصفية فقط؛ البايتات في Storage خاص) ----------
create table if not exists public.files (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  bucket        text not null default 'uploads',
  storage_path  text not null,                 -- <user_id>/<uuid>.xlsx
  original_name text not null,
  mime          text,
  byte_size     bigint not null,
  sha256        text,
  created_at    timestamptz not null default now(),
  delete_after  timestamptz not null default (now() + interval '30 days'),
  deleted_at    timestamptz,
  unique (bucket, storage_path)
);
create index if not exists files_user_idx on public.files(user_id, created_at desc);
create index if not exists files_retention_idx on public.files(delete_after) where deleted_at is null;

-- ---------- الطلبات ----------
create table if not exists public.orders (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.profiles(id) on delete cascade,
  plan_id            text not null check (plan_id in ('single','monthly','yearly')),
  plan_label         text not null,
  amount             numeric(12,2) not null check (amount >= 0),
  currency           text not null default 'EGP',
  status             text not null default 'pending_payment'
                     check (status in ('pending_payment','paid','analyzing','completed','failed','canceled')),
  stage              text check (stage in ('queued','reading','analyzing','saving','done','error')),
  payment_status     text not null default 'unpaid' check (payment_status in ('unpaid','paid','failed','canceled')),
  payment_mode       text,                       -- mock | paymob | entitlement
  payment_ref        text,
  provider_order_id  text,
  file_id            uuid references public.files(id) on delete set null,
  report_id          uuid,
  domain             text not null,
  domain_label       text,
  mapping            jsonb not null default '{}'::jsonb,
  exclude_duplicates boolean not null default false,
  error_code         text,
  error_message      text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  paid_at            timestamptz,
  started_at         timestamptz,
  completed_at       timestamptz,
  failed_at          timestamptz
);
create index if not exists orders_user_idx on public.orders(user_id, created_at desc);
create index if not exists orders_status_idx on public.orders(status);
drop trigger if exists trg_orders_updated on public.orders;
create trigger trg_orders_updated before update on public.orders
  for each row execute function public.set_updated_at();

-- ---------- مهام التحليل (حالة صريحة + إعادة محاولة بدون خصم) ----------
create table if not exists public.analysis_jobs (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  status       text not null default 'queued'
               check (status in ('queued','reading','analyzing','saving','completed','failed')),
  attempts     integer not null default 0,
  charged      boolean not null default false,
  refunded     boolean not null default false,
  error_code   text,
  error_message text,
  started_at   timestamptz,
  finished_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists jobs_order_idx on public.analysis_jobs(order_id);
create index if not exists jobs_user_idx on public.analysis_jobs(user_id, created_at desc);
drop trigger if exists trg_jobs_updated on public.analysis_jobs;
create trigger trg_jobs_updated before update on public.analysis_jobs
  for each row execute function public.set_updated_at();

-- ---------- التقارير (نتائج مجمّعة فقط، بدون صفوف خام) ----------
create table if not exists public.reports (
  id             uuid primary key default gen_random_uuid(),
  order_id       uuid references public.orders(id) on delete set null,
  user_id        uuid not null references public.profiles(id) on delete cascade,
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
  summary        jsonb not null default '{}'::jsonb,
  findings       jsonb not null default '[]'::jsonb,
  warnings       jsonb not null default '[]'::jsonb,
  methods        jsonb not null default '[]'::jsonb,
  kpi_status     jsonb not null default '[]'::jsonb,
  analyzed_at    timestamptz not null default now(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists reports_user_idx on public.reports(user_id, analyzed_at desc);
drop trigger if exists trg_reports_updated on public.reports;
create trigger trg_reports_updated before update on public.reports
  for each row execute function public.set_updated_at();

alter table public.orders
  drop constraint if exists orders_report_fk;
alter table public.orders
  add constraint orders_report_fk foreign key (report_id) references public.reports(id) on delete set null;

-- ---------- محتوى الموقع (يُدار من لوحة الإدارة) ----------
create table if not exists public.site_settings (
  id              integer primary key default 1 check (id = 1),
  plans           jsonb not null default '{}'::jsonb,
  site_texts      jsonb not null default '{}'::jsonb,
  business_types  jsonb not null default '[]'::jsonb,
  max_file_mb     integer not null default 20,
  retention_days  integer not null default 30,
  support_email   text,
  support_phone   text,
  updated_at      timestamptz not null default now()
);

create table if not exists public.faqs (
  id          uuid primary key default gen_random_uuid(),
  question    text not null,
  answer      text not null,
  sort_order  integer not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
drop trigger if exists trg_faqs_updated on public.faqs;
create trigger trg_faqs_updated before update on public.faqs
  for each row execute function public.set_updated_at();

create table if not exists public.support_tickets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references public.profiles(id) on delete set null,
  order_id    uuid references public.orders(id) on delete set null,
  email       citext not null,
  subject     text,
  message     text not null,
  status      text not null default 'open' check (status in ('open','in_progress','closed')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
drop trigger if exists trg_tickets_updated on public.support_tickets;
create trigger trg_tickets_updated before update on public.support_tickets
  for each row execute function public.set_updated_at();

create table if not exists public.access_log (
  id          bigserial primary key,
  actor_id    uuid references public.profiles(id) on delete set null,
  action      text not null,
  target      text,
  created_at  timestamptz not null default now()
);

-- ============================================================
-- RLS: كل مستخدم يشوف بياناته فقط. الخادم يستخدم service_role.
-- ============================================================
alter table public.profiles       enable row level security;
alter table public.subscriptions  enable row level security;
alter table public.files          enable row level security;
alter table public.orders         enable row level security;
alter table public.analysis_jobs  enable row level security;
alter table public.reports        enable row level security;
alter table public.site_settings  enable row level security;
alter table public.faqs           enable row level security;
alter table public.support_tickets enable row level security;
alter table public.access_log     enable row level security;

drop policy if exists "profiles self read" on public.profiles;
create policy "profiles self read" on public.profiles
  for select using (auth.uid() = id or public.is_admin());

drop policy if exists "profiles self update" on public.profiles;
create policy "profiles self update" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "subscriptions own" on public.subscriptions;
create policy "subscriptions own" on public.subscriptions
  for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists "files own" on public.files;
create policy "files own" on public.files
  for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists "files own delete" on public.files;
create policy "files own delete" on public.files
  for delete using (auth.uid() = user_id);

drop policy if exists "orders own" on public.orders;
create policy "orders own" on public.orders
  for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists "jobs own" on public.analysis_jobs;
create policy "jobs own" on public.analysis_jobs
  for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists "reports own read" on public.reports;
create policy "reports own read" on public.reports
  for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists "reports own delete" on public.reports;
create policy "reports own delete" on public.reports
  for delete using (auth.uid() = user_id);

drop policy if exists "tickets own select" on public.support_tickets;
create policy "tickets own select" on public.support_tickets
  for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists "tickets own insert" on public.support_tickets;
create policy "tickets own insert" on public.support_tickets
  for insert with check (auth.uid() = user_id);

drop policy if exists "faqs public read" on public.faqs;
create policy "faqs public read" on public.faqs
  for select using (active or public.is_admin());

drop policy if exists "settings admin only" on public.site_settings;
create policy "settings admin only" on public.site_settings
  for select using (public.is_admin());

-- لا سياسة كتابة للعملاء على orders/files/reports/jobs/settings:
-- كل الكتابة تمر من الخادم بمفتاح service_role (يتخطى RLS).

-- ============================================================
-- Storage: bucket خاص + سياسات ملكية
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('uploads', 'uploads', false, 20971520,
        array['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
              'application/vnd.ms-excel','text/csv','application/octet-stream'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

drop policy if exists "uploads owner read" on storage.objects;
create policy "uploads owner read" on storage.objects
  for select using (bucket_id = 'uploads' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "uploads owner write" on storage.objects;
create policy "uploads owner write" on storage.objects
  for insert with check (bucket_id = 'uploads' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "uploads owner delete" on storage.objects;
create policy "uploads owner delete" on storage.objects
  for delete using (bucket_id = 'uploads' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- بيانات أولية ----------
insert into public.site_settings (id, plans, site_texts, business_types, max_file_mb, retention_days)
values (1,
  '{"single":{"id":"single","label":"تحليل ملف واحد","price":420,"currency":"EGP","files":1,"maxFileMb":20},
    "monthly":{"id":"monthly","label":"اشتراك شهري","price":2000,"currency":"EGP","filesPerPeriod":30,"maxFileMb":20},
    "yearly":{"id":"yearly","label":"اشتراك سنوي","price":18000,"currency":"EGP","filesPerPeriod":360,"maxFileMb":20,"monthlyEquivalent":1500,"savingVsMonthly":6000}}'::jsonb,
  '{"heroTitle":"افهم أرقامك. قرّر بثقة.","startingPriceNote":"تحليل الملف الواحد يبدأ من 420 جنيهًا."}'::jsonb,
  '[{"id": "ecommerce", "label": "متجر إلكتروني", "active": true}, {"id": "retail", "label": "محل بيع بالتجزئة", "active": true}, {"id": "supermarket", "label": "سوبرماركت أو بقالة", "active": true}, {"id": "restaurant", "label": "مطعم", "active": true}, {"id": "cafe", "label": "كافيه", "active": true}, {"id": "services", "label": "شركة خدمات", "active": true}, {"id": "factory", "label": "مصنع أو إنتاج", "active": true}, {"id": "education", "label": "تعليم أو تدريب", "active": true}, {"id": "realestate", "label": "عقارات", "active": true}, {"id": "clinic", "label": "عيادة أو مركز طبي", "active": true}, {"id": "pharmacy", "label": "صيدلية", "active": true}, {"id": "logistics", "label": "شحن أو لوجستيك", "active": true}, {"id": "wholesale", "label": "شركة توزيع أو جملة", "active": true}, {"id": "finance", "label": "مصروفات وإدارة مالية", "active": true}, {"id": "other", "label": "نشاط آخر", "active": true, "allowsCustom": true}]'::jsonb, 20, 30)
on conflict (id) do nothing;
