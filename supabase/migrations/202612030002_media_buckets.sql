-- Add separate destinations for approved public images and unpublished media.
-- The existing kchc-media bucket and its policies are intentionally untouched.
-- This migration creates the buckets and access rules only; it does not move files.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
	('kchc-public-media', 'kchc-public-media', true, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
	('kchc-private-media', 'kchc-private-media', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Avoid silently accepting pre-existing buckets with different access settings.
do $$
begin
	if not exists (
		select 1 from storage.buckets
		where id = 'kchc-public-media' and public = true
			and file_size_limit = 10485760
			and allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']::text[]
	) then
		raise exception 'Existing kchc-public-media bucket has unexpected settings; inspect it before migration.';
	end if;

	if not exists (
		select 1 from storage.buckets
		where id = 'kchc-private-media' and public = false
			and file_size_limit = 10485760
			and allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']::text[]
	) then
		raise exception 'Existing kchc-private-media bucket has unexpected settings; inspect it before migration.';
	end if;
end;
$$;

-- The public bucket allows unauthenticated image retrieval through public URLs.
-- It does not grant anonymous object listing or mutations.
create policy "KCHC admins can inspect public media objects"
	on storage.objects for select to authenticated
	using (bucket_id = 'kchc-public-media' and (select public.is_admin()));

create policy "KCHC admins can upload public media"
	on storage.objects for insert to authenticated
	with check (bucket_id = 'kchc-public-media' and (select public.is_admin()));

create policy "KCHC admins can update public media"
	on storage.objects for update to authenticated
	using (bucket_id = 'kchc-public-media' and (select public.is_admin()))
	with check (bucket_id = 'kchc-public-media' and (select public.is_admin()));

create policy "KCHC admins can delete public media"
	on storage.objects for delete to authenticated
	using (bucket_id = 'kchc-public-media' and (select public.is_admin()));

-- The private bucket permits all object operations to explicitly authorised admins only.
create policy "KCHC admins can manage private media"
	on storage.objects for all to authenticated
	using (bucket_id = 'kchc-private-media' and (select public.is_admin()))
	with check (bucket_id = 'kchc-private-media' and (select public.is_admin()));
