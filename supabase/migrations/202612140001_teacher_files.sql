create schema if not exists private;
create table private.teacher_signup (
  ip_hash text primary key, started timestamptz not null, attempts int not null
);
alter table private.teacher_signup enable row level security;
create function public.teacher_signup_slot(address text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from private.teacher_signup where started < now() - interval '1 hour';
  insert into private.teacher_signup values (md5(address),now(),1)
  on conflict (ip_hash) do update set attempts = private.teacher_signup.attempts+1
  returning attempts into n;
  return n <= 15;
end $$;
revoke all on function public.teacher_signup_slot(text) from public, anon, authenticated;
grant execute on function public.teacher_signup_slot(text) to service_role;

insert into storage.buckets (id,name,public,file_size_limit)
values ('teacher-files','teacher-files',false,20971520);
create policy teacher_read on storage.objects for select to authenticated
using (bucket_id='teacher-files' and (storage.foldername(name))[1]=(select auth.uid()::text));
create policy teacher_remove on storage.objects for delete to authenticated
using (bucket_id='teacher-files' and (storage.foldername(name))[1]=(select auth.uid()::text));

create function private.has_room() returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < 100 and coalesce(sum((metadata->>'size')::bigint),0) <= 83886080
  from storage.objects where bucket_id='teacher-files'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
$$;
revoke all on function private.has_room() from public, anon;
grant execute on function private.has_room() to authenticated;
create policy teacher_add on storage.objects for insert to authenticated
with check (bucket_id='teacher-files' and (storage.foldername(name))[1]=(select auth.uid()::text)
  and name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}_[A-Za-z0-9_-]{1,700}$'
  and (select auth.jwt()->'app_metadata'->>'teacher')='true' and (select private.has_room()));
