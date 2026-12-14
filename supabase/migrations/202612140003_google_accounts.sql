alter policy teacher_add on storage.objects
with check (bucket_id='teacher-files' and (storage.foldername(name))[1]=(select auth.uid()::text)
  and length(name) <= 774 and name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}_[A-Za-z0-9_-]+$'
  and ((select auth.jwt()->'app_metadata'->>'teacher')='true' or (select auth.jwt()->'app_metadata'->>'provider')='google') and (select private.has_room()));
