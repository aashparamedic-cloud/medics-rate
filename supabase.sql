-- الصق هذا كله في Supabase > SQL Editor ثم Run
-- غيّر الإيميل في آخر سطر إلى إيميل المسؤول

create table if not exists admins (email text primary key);

create table if not exists records (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  email text not null default lower(auth.jwt()->>'email'),
  role text, name text, phone text,
  license_no text, license_path text,
  kind text, category text, priority text,
  message text not null,
  status text not null default 'جديد'
);

create or replace function is_admin() returns boolean
language sql security definer stable set search_path = public as $$
  select exists(select 1 from admins where lower(email) = lower(auth.jwt()->>'email'))
$$;

alter table admins  enable row level security;
alter table records enable row level security;

create policy "insert own" on records for insert to authenticated
  with check (email = lower(auth.jwt()->>'email'));
create policy "admin read"   on records for select to authenticated using (is_admin());
create policy "admin update" on records for update to authenticated using (is_admin());
create policy "admin delete" on records for delete to authenticated using (is_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('licenses','licenses', false, 2097152, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do nothing;

create policy "lic upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'licenses');
create policy "lic admin read" on storage.objects for select to authenticated
  using (bucket_id = 'licenses' and is_admin());
create policy "lic admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'licenses' and is_admin());

insert into admins (email) values ('omnaih.othman@gmail.com'),('aashparamedic@gmail.com'); 
