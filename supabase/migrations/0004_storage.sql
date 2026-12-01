-- Putt Putt's Hut Hut: private photo storage
--
-- Object paths are "<household_id>/<disc_id>/<file>". The first folder decides
-- who may touch the object. The bucket is private: the app shows photos
-- through short-lived signed URLs, never public links.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pphh-disc-photos', 'pphh-disc-photos', false, 2097152, array['image/webp', 'image/jpeg'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy pphh_disc_photos_select on storage.objects
  for select to authenticated
  using (bucket_id = 'pphh-disc-photos'
         and pphh_private.is_member(pphh_private.try_uuid((storage.foldername(name))[1])));

create policy pphh_disc_photos_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'pphh-disc-photos'
              and pphh_private.can_write(pphh_private.try_uuid((storage.foldername(name))[1])));

create policy pphh_disc_photos_update on storage.objects
  for update to authenticated
  using (bucket_id = 'pphh-disc-photos'
         and pphh_private.can_write(pphh_private.try_uuid((storage.foldername(name))[1])))
  with check (bucket_id = 'pphh-disc-photos'
              and pphh_private.can_write(pphh_private.try_uuid((storage.foldername(name))[1])));

create policy pphh_disc_photos_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'pphh-disc-photos'
         and pphh_private.can_write(pphh_private.try_uuid((storage.foldername(name))[1])));
