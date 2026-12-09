-- Private storage bucket for lost/found item photos.
-- Accessed only by the backend via the service role key (which bypasses RLS),
-- so no public read policies are defined.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'item-images',
  'item-images',
  false,
  10485760, -- 10 MB
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do nothing;
