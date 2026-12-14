-- Labels only. Document data stays in the existing private bucket.
create table public.lesson_labels (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  file_id uuid not null,
  classroom text not null default '' check (length(classroom) <= 24),
  planned date,
  primary key(user_id, file_id)
);
alter table public.lesson_labels enable row level security;
revoke all on public.lesson_labels from public, anon, authenticated;
grant select, insert, update, delete on public.lesson_labels to authenticated;
create policy own_lesson_labels on public.lesson_labels for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()) and exists (
  select 1 from storage.objects o where o.id = file_id
    and o.bucket_id='teacher-files' and o.name like (select auth.uid())::text || '/%'
));
