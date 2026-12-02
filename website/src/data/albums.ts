import type { AlbumRecord } from './types';

/** Abstract cover art is used only to preview the gallery layout. */
export const albums: AlbumRecord[] = [
	{
		id: 'sample-album-01',
		slug: 'sample-album-one',
		title: 'Sample album · community',
		event_id: 'sample-event-03',
		cover_image: '/images/sample-album-one.svg',
		created_at: '2026-11-01T09:00:00+01:00',
		preview_only: true,
	},
	{
		id: 'sample-album-02',
		slug: 'sample-album-two',
		title: 'Sample album · advocacy',
		cover_image: '/images/sample-album-two.svg',
		created_at: '2026-10-12T09:00:00+01:00',
		preview_only: true,
	},
];
