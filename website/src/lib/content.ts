import { albums } from '../data/albums';
import { events } from '../data/events';
import { photos } from '../data/photos';
import type { AlbumRecord, EventRecord, PhotoRecord } from '../data/types';

/** Small replaceable data boundary; Supabase queries can replace these file reads later. */
export function getUpcomingEvents(limit = 3, now = new Date()): EventRecord[] {
	return events
		.filter((event) => event.start_datetime && new Date(event.start_datetime) > now)
		.sort((a, b) => new Date(a.start_datetime!).getTime() - new Date(b.start_datetime!).getTime())
		.slice(0, limit);
}

export function getPastEvents(now = new Date()): EventRecord[] {
	return events
		.filter((event) => event.start_datetime && new Date(event.start_datetime) <= now)
		.sort((a, b) => new Date(b.start_datetime!).getTime() - new Date(a.start_datetime!).getTime());
}

export function getEventBySlug(slug: string): EventRecord | undefined {
	return events.find((event) => event.slug === slug);
}

export function getAlbumForEvent(eventId: string): AlbumRecord | undefined {
	return albums.find((album) => album.event_id === eventId);
}

export function getRecentAlbums(limit = 3): AlbumRecord[] {
	return [...albums]
		.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
		.slice(0, limit);
}

export function getPhotosForAlbum(albumId: string): PhotoRecord[] {
	return photos.filter((photo) => photo.album_id === albumId);
}
