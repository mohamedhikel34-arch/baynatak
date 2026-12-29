-- ============================================================
-- 0002: صلاحيات الأدوار (بعد 0001)
-- الجداول اللي بتتعمل من SQL Editor مش بتاخد grants تلقائيًا،
-- فبنمنح الصلاحيات هنا. RLS هي اللي بتحدد الصفوف المسموحة.
-- ============================================================

grant usage on schema public to anon, authenticated, service_role;

-- الخادم (service_role) بيتخطى RLS، فمحتاج صلاحيات كاملة
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;

-- المستخدم المسجّل: صلاحيات على الجداول، وRLS بتحدد الصفوف
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- الزائر (anon): قراءة الأسئلة الشائعة فقط
grant select on public.faqs to anon;

-- أي جدول جديد بعد كده ياخد نفس الصلاحيات تلقائيًا
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;

-- storage: الأدوار بتستخدم الـAPI بتاع التخزين (السياسات موجودة في 0001)
grant usage on schema storage to anon, authenticated, service_role;
