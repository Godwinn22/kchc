-- KCHC public content and administrator access.
-- Apply through the Supabase CLI or SQL editor only after a project exists.

create extension if not exists pgcrypto;

create type public.content_status as enum ('draft', 'published');
create type public.admin_role as enum ('admin');

create table public.profiles (
	id uuid primary key references auth.users(id) on delete cascade,
	role public.admin_role not null default 'admin',
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);

create table public.events (
	id uuid primary key default gen_random_uuid(),
	slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
	title text not null check (char_length(trim(title)) between 1 and 160),
	description text,
	location text check (char_length(location) <= 240),
	start_datetime timestamptz,
	end_datetime timestamptz,
	registration_url text check (registration_url is null or registration_url ~ '^https?://'),
	cover_image_path text,
	status public.content_status not null default 'draft',
	published_at timestamptz,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now(),
	deleted_at timestamptz,
	check (end_datetime is null or start_datetime is null or end_datetime >= start_datetime),
	check ((status = 'draft' and published_at is null) or (status = 'published' and published_at is not null))
);

create table public.albums (
	id uuid primary key default gen_random_uuid(),
	slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
	title text not null check (char_length(trim(title)) between 1 and 160),
	description text,
	event_id uuid references public.events(id) on delete set null,
	cover_photo_id uuid,
	status public.content_status not null default 'draft',
	published_at timestamptz,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now(),
	deleted_at timestamptz,
	check ((status = 'draft' and published_at is null) or (status = 'published' and published_at is not null))
);

create table public.photos (
	id uuid primary key default gen_random_uuid(),
	album_id uuid not null references public.albums(id) on delete cascade,
	storage_path text not null unique check (storage_path ~ '^[a-z0-9-]+/.+'),
	alt_text text check (char_length(alt_text) <= 300),
	caption text check (char_length(caption) <= 500),
	sort_order integer not null default 0 check (sort_order >= 0),
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now(),
	deleted_at timestamptz
);

alter table public.albums add constraint albums_cover_photo_id_fkey
	foreign key (cover_photo_id) references public.photos(id) on delete set null;

create index events_public_listing_idx on public.events (start_datetime asc) where status = 'published' and deleted_at is null;
create index albums_public_listing_idx on public.albums (created_at desc) where status = 'published' and deleted_at is null;
create index photos_album_order_idx on public.photos (album_id, sort_order asc) where deleted_at is null;

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
	new.updated_at = now();
	return new;
end;
$$;

create trigger profiles_set_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger events_set_updated_at before update on public.events for each row execute function public.set_updated_at();
create trigger albums_set_updated_at before update on public.albums for each row execute function public.set_updated_at();
create trigger photos_set_updated_at before update on public.photos for each row execute function public.set_updated_at();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
	select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin');
$$;

revoke all on table public.profiles, public.events, public.albums, public.photos from anon, authenticated;
grant select on table public.events, public.albums, public.photos to anon;
grant select, insert, update, delete on table public.events, public.albums, public.photos to authenticated;
grant select on table public.profiles to authenticated;

alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.albums enable row level security;
alter table public.photos enable row level security;

create policy "Administrators can read their own profile" on public.profiles for select to authenticated using ((select auth.uid()) = id);

create policy "Visitors can read published events" on public.events for select to anon using (status = 'published' and deleted_at is null);
create policy "Administrators can manage events" on public.events for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "Visitors can read published albums" on public.albums for select to anon using (status = 'published' and deleted_at is null);
create policy "Administrators can manage albums" on public.albums for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "Visitors can read photos in published albums" on public.photos for select to anon using (
	deleted_at is null and exists (select 1 from public.albums where albums.id = photos.album_id and albums.status = 'published' and albums.deleted_at is null)
);
create policy "Administrators can manage photos" on public.photos for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- Private by default: public rendering will later use signed URLs from a trusted server boundary.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kchc-media', 'kchc-media', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "Administrators can manage KCHC media" on storage.objects for all to authenticated
using (bucket_id = 'kchc-media' and (select public.is_admin()))
with check (bucket_id = 'kchc-media' and (select public.is_admin()));

-- Create authorised profiles only after inviting users in Supabase Auth. Example:
-- insert into public.profiles (id, role) values ('<auth-user-uuid>', 'admin');
