-- Hosted image slices move from Cloudflare R2 to Supabase Storage.
-- The bucket is public so a magic link can show its slices to any LLM fetcher.
-- There are no storage.objects policies for anon or authenticated: uploads go
-- through signed upload URLs the Next.js app mints with the service role after
-- it checks the user and their link limit, and deletes go through the app too.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('captures', 'captures', true, 5242880, array['image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- The expiry job scans by age across all users.
create index if not exists captures_created_at_idx on public.captures (created_at);

alter table public.capture_assets rename column r2_key to storage_key;
