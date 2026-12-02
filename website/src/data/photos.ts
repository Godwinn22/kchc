import type { PhotoRecord } from './types';

/** Non-documentary artwork placeholders; replace with approved, consented photos. */
export const photos: PhotoRecord[] = [
	{
		id: 'sample-photo-01',
		album_id: 'sample-album-01',
		url: '/images/sample-album-one.svg',
		alt_text: 'Abstract green and mint placeholder artwork, not a documentary photo.',
		preview_only: true,
	},
	{
		id: 'sample-photo-02',
		album_id: 'sample-album-02',
		url: '/images/sample-album-two.svg',
		alt_text: 'Abstract marigold and green placeholder artwork, not a documentary photo.',
		preview_only: true,
	},
];
