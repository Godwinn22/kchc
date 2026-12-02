import type { EventRecord } from './types';

/** Clearly labelled layout samples. Replace with confirmed KCHC events before launch. */
export const events: EventRecord[] = [
	{
		id: 'sample-event-01',
		slug: 'community-dialogue-sample',
		title: 'Community dialogue · sample event',
		description: 'Preview content for layout review. This is not a confirmed KCHC event.',
		start_datetime: '2027-03-18T10:00:00+01:00',
		location: 'Sample location · Owerri, Imo State',
		cover_image: '/images/sample-event.svg',
		preview_only: true,
	},
	{
		id: 'sample-event-02',
		slug: 'health-equity-gathering-sample',
		title: 'Health equity gathering · sample event',
		description: 'Preview content for layout review. This is not a confirmed KCHC event.',
		start_datetime: '2027-05-22T09:30:00+01:00',
		location: 'Sample location · Imo State',
		cover_image: '/images/sample-event.svg',
		preview_only: true,
	},
	{
		id: 'sample-event-03',
		slug: 'community-listening-session-sample',
		title: 'Community listening session · sample event',
		description: 'Preview content for layout review. This is not a confirmed KCHC event.',
		start_datetime: '2026-09-12T11:00:00+01:00',
		location: 'Sample location · Imo State',
		cover_image: '/images/sample-event.svg',
		preview_only: true,
	},
];
