import type { EventRow } from './database.types';
import { parseMediaPath, withMediaVisibility, type MediaVisibility } from '../media-path';
import { createSupabaseServerClient } from './server';

type AdminSupabaseClient = ReturnType<typeof createSupabaseServerClient>;

export interface EventCoverMove {
	eventId: string;
	fromPath: string;
	toPath: string;
}

const BUCKETS: Record<MediaVisibility, string> = {
	private: 'kchc-private-media',
	public: 'kchc-public-media',
};

/** Keep an event cover in the bucket that matches the event's publication state. */
export async function moveEventCover(
	supabase: AdminSupabaseClient,
	eventId: string,
	coverPath: string | null,
	target: MediaVisibility,
): Promise<{ ok: true; change?: EventCoverMove } | { ok: false }> {
	if (!coverPath) return { ok: true };
	const source = parseMediaPath(coverPath);
	if (source.visibility === target) return { ok: true };
	const destinationPath = withMediaVisibility(target, source.objectPath);
	const { error: moveError } = await supabase.storage
		.from(BUCKETS[source.visibility])
		.move(source.objectPath, source.objectPath, { destinationBucket: BUCKETS[target] });
	if (moveError) {
		console.error('Unable to move event cover between visibility buckets:', moveError.message);
		return { ok: false };
	}

	const { data, error } = await supabase
		.from('events')
		.update({ cover_image_path: destinationPath })
		.eq('id', eventId)
		.eq('cover_image_path', coverPath)
		.select('id')
		.maybeSingle();
	if (error || !data) {
		console.error('Unable to update event cover storage path:', error?.code ?? 'no matching event');
		const { error: rollbackError } = await supabase.storage
			.from(BUCKETS[target])
			.move(source.objectPath, source.objectPath, { destinationBucket: BUCKETS[source.visibility] });
		if (rollbackError) console.error('Unable to roll back event cover move:', rollbackError.message);
		return { ok: false };
	}
	return { ok: true, change: { eventId, fromPath: coverPath, toPath: destinationPath } };
}

export async function restoreEventCoverMove(supabase: AdminSupabaseClient, change: EventCoverMove): Promise<void> {
	const source = parseMediaPath(change.fromPath);
	const result = await moveEventCover(supabase, change.eventId, change.toPath, source.visibility);
	if (!result.ok) console.error('An event cover could not be restored after a failed event update.');
}

export async function removeEventCoverObject(supabase: AdminSupabaseClient, coverPath: string): Promise<void> {
	const media = parseMediaPath(coverPath);
	const { error } = await supabase.storage.from(BUCKETS[media.visibility]).remove([media.objectPath]);
	if (error) console.error('Unable to clean up replaced event cover:', error.message);
}

export function eventCoverVisibility(event: Pick<EventRow, 'status'>): MediaVisibility {
	return event.status === 'published' ? 'public' : 'private';
}
