import { albums as sampleAlbums } from '../data/albums';
import { events as sampleEvents } from '../data/events';
import { photos as samplePhotos } from '../data/photos';
import type { AlbumRecord, EventRecord, PhotoRecord } from '../data/types';
import { createSupabaseBrowserClient } from './supabase/client';
import type { AlbumRow, EventRow, PhotoRow } from './supabase/database.types';
import { parseMediaPath } from './media-path';

const PUBLIC_MEDIA_BUCKET = 'kchc-public-media';

function hasSupabaseConfig(): boolean {
	return Boolean(import.meta.env.PUBLIC_SUPABASE_URL && import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}

function mediaUrl(path: string | null): string | null {
	if (!path || !hasSupabaseConfig()) return path;
	const media = parseMediaPath(path);
	if (media.visibility === 'private') return null;
	return createSupabaseBrowserClient().storage.from(PUBLIC_MEDIA_BUCKET).getPublicUrl(media.objectPath).data.publicUrl;
}

function toEventRecord(row: EventRow): EventRecord {
	return {
		id: row.id,
		slug: row.slug,
		title: row.title,
		description: row.description,
		start_datetime: row.start_datetime,
		location: row.location,
		cover_image: mediaUrl(row.cover_image_path),
	};
}

function toAlbumRecord(row: AlbumRow, coverPath: string | null = null): AlbumRecord {
	return {
		id: row.id,
		slug: row.slug,
		title: row.title,
		description: row.description,
		event_id: row.event_id,
		cover_image: mediaUrl(coverPath),
		created_at: row.created_at,
	};
}

function toPhotoRecord(row: PhotoRow): PhotoRecord {
	return {
		id: row.id,
		album_id: row.album_id,
		url: mediaUrl(row.storage_path) ?? '',
		alt_text: row.alt_text ?? '',
		caption: row.caption,
	};
}

function sampleUpcoming(limit: number, now: Date): EventRecord[] {
	return sampleEvents
		.filter((event) => event.start_datetime && new Date(event.start_datetime) > now)
		.sort((a, b) => new Date(a.start_datetime!).getTime() - new Date(b.start_datetime!).getTime())
		.slice(0, limit);
}

function samplePast(now: Date): EventRecord[] {
	return sampleEvents
		.filter((event) => event.start_datetime && new Date(event.start_datetime) <= now)
		.sort((a, b) => new Date(b.start_datetime!).getTime() - new Date(a.start_datetime!).getTime());
}

/** Server-side published event query; anonymous RLS also limits visible rows. */
export async function getUpcomingEvents(limit = 3, now = new Date()): Promise<EventRecord[]> {
	if (!hasSupabaseConfig()) return sampleUpcoming(limit, now);
	const { data, error } = await createSupabaseBrowserClient()
		.from('events')
		.select('*')
		.eq('status', 'published')
		.is('deleted_at', null)
		.gt('start_datetime', now.toISOString())
		.order('start_datetime', { ascending: true })
		.limit(limit);
	if (error) {
		console.error('Unable to load upcoming public events:', error.message);
		return [];
	}
	return (data ?? []).map(toEventRecord);
}

export async function getPastEvents(now = new Date()): Promise<EventRecord[]> {
	if (!hasSupabaseConfig()) return samplePast(now);
	const { data, error } = await createSupabaseBrowserClient()
		.from('events')
		.select('*')
		.eq('status', 'published')
		.is('deleted_at', null)
		.lte('start_datetime', now.toISOString())
		.order('start_datetime', { ascending: false });
	if (error) {
		console.error('Unable to load public event archive:', error.message);
		return [];
	}
	return (data ?? []).map(toEventRecord);
}

export async function getEventBySlug(slug: string): Promise<EventRecord | undefined> {
	if (!hasSupabaseConfig()) return sampleEvents.find((event) => event.slug === slug);
	const { data, error } = await createSupabaseBrowserClient()
		.from('events')
		.select('*')
		.eq('slug', slug)
		.eq('status', 'published')
		.is('deleted_at', null)
		.maybeSingle();
	if (error) {
		console.error('Unable to load public event:', error.message);
		return undefined;
	}
	return data ? toEventRecord(data) : undefined;
}

async function getAlbumRows(limit?: number): Promise<AlbumRow[]> {
	let query = createSupabaseBrowserClient()
		.from('albums')
		.select('*')
		.eq('status', 'published')
		.is('deleted_at', null)
		.order('created_at', { ascending: false });
	if (limit !== undefined) query = query.limit(limit);
	const { data, error } = await query;
	if (error) {
		console.error('Unable to load public albums:', error.message);
		return [];
	}
	return data ?? [];
}

async function attachAlbumCovers(rows: AlbumRow[]): Promise<AlbumRecord[]> {
	const photoIds = rows.map((row) => row.cover_photo_id).filter((id): id is string => Boolean(id));
	let photoPaths = new Map<string, string>();
	if (photoIds.length > 0) {
		const { data, error } = await createSupabaseBrowserClient()
			.from('photos')
			.select('id, storage_path')
			.in('id', photoIds)
			.is('deleted_at', null);
		if (error) console.error('Unable to load public album cover images:', error.message);
		const coverPhotos = (data ?? []) as Pick<PhotoRow, 'id' | 'storage_path'>[];
		photoPaths = new Map(coverPhotos.map((photo) => [photo.id, photo.storage_path]));
	}
	return rows.map((row) => toAlbumRecord(row, row.cover_photo_id ? photoPaths.get(row.cover_photo_id) ?? null : null));
}

export async function getAlbumForEvent(eventId: string): Promise<AlbumRecord | undefined> {
	if (!hasSupabaseConfig()) return sampleAlbums.find((album) => album.event_id === eventId);
	const rows = await getAlbumRows();
	const row = rows.find((album) => album.event_id === eventId);
	if (!row) return undefined;
	return (await attachAlbumCovers([row]))[0];
}

export async function getRecentAlbums(limit = 3): Promise<AlbumRecord[]> {
	if (!hasSupabaseConfig()) {
		return [...sampleAlbums].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, limit);
	}
	return attachAlbumCovers(await getAlbumRows(limit));
}

export async function getAlbumBySlug(slug: string): Promise<AlbumRecord | undefined> {
	if (!hasSupabaseConfig()) return sampleAlbums.find((album) => album.slug === slug);
	const rows = await getAlbumRows();
	const row = rows.find((album) => album.slug === slug);
	if (!row) return undefined;
	return (await attachAlbumCovers([row]))[0];
}

export async function getPhotosForAlbum(albumId: string): Promise<PhotoRecord[]> {
	if (!hasSupabaseConfig()) return samplePhotos.filter((photo) => photo.album_id === albumId);
	const { data, error } = await createSupabaseBrowserClient()
		.from('photos')
		.select('*')
		.eq('album_id', albumId)
		.is('deleted_at', null)
		.order('sort_order', { ascending: true });
	if (error) {
		console.error('Unable to load public album images:', error.message);
		return [];
	}
	return (data ?? []).map(toPhotoRecord);
}
