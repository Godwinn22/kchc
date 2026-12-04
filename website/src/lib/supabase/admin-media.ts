import type { PhotoRow } from './database.types';
import { createSupabaseServerClient } from './server';
import { parseMediaPath, withMediaVisibility, type MediaVisibility } from '../media-path';

type AdminSupabaseClient = ReturnType<typeof createSupabaseServerClient>;

export interface MediaMove {
	photoId: string;
	fromPath: string;
	toPath: string;
}

const BUCKETS: Record<MediaVisibility, string> = {
	private: 'kchc-private-media',
	public: 'kchc-public-media',
};

/** Move one photo under the current administrator's RLS identity and keep its DB path in sync. */
export async function movePhotoToVisibility(
	supabase: AdminSupabaseClient,
	photoId: string,
	storagePath: string,
	target: MediaVisibility,
): Promise<{ ok: true; path: string; change?: MediaMove } | { ok: false }> {
	const source = parseMediaPath(storagePath);
	if (source.visibility === target) return { ok: true, path: storagePath };
	const destinationPath = withMediaVisibility(target, source.objectPath);
	const { error: moveError } = await supabase.storage
		.from(BUCKETS[source.visibility])
		.move(source.objectPath, source.objectPath, { destinationBucket: BUCKETS[target] });
	if (moveError) {
		console.error('Unable to move album photo between visibility buckets:', moveError.message);
		return { ok: false };
	}

	const { data, error: pathError } = await supabase
		.from('photos')
		.update({ storage_path: destinationPath })
		.eq('id', photoId)
		.eq('storage_path', storagePath)
		.select('id')
		.maybeSingle();
	if (pathError || !data) {
		console.error('Unable to update album photo storage path:', pathError?.code ?? 'no matching row');
		const { error: rollbackError } = await supabase.storage
			.from(BUCKETS[target])
			.move(source.objectPath, source.objectPath, { destinationBucket: BUCKETS[source.visibility] });
		if (rollbackError) console.error('Unable to roll back album photo move:', rollbackError.message);
		return { ok: false };
	}
	return { ok: true, path: destinationPath, change: { photoId, fromPath: storagePath, toPath: destinationPath } };
}

export async function moveAlbumMedia(
	supabase: AdminSupabaseClient,
	albumId: string,
	target: MediaVisibility,
): Promise<{ ok: true; changes: MediaMove[] } | { ok: false }> {
	const { data, error } = await supabase
		.from('photos')
		.select('id, storage_path')
		.eq('album_id', albumId)
		.is('deleted_at', null)
		.order('sort_order', { ascending: true });
	if (error) {
		console.error('Unable to load album media before visibility change:', error.code);
		return { ok: false };
	}

	const changes: MediaMove[] = [];
	for (const photo of (data ?? []) as Pick<PhotoRow, 'id' | 'storage_path'>[]) {
		const result = await movePhotoToVisibility(supabase, photo.id, photo.storage_path, target);
		if (!result.ok) {
			await restoreMediaMoves(supabase, changes);
			return { ok: false };
		}
		if (result.change) changes.push(result.change);
	}
	return { ok: true, changes };
}

export async function restoreMediaMoves(supabase: AdminSupabaseClient, changes: MediaMove[]): Promise<void> {
	for (const change of [...changes].reverse()) {
		const source = parseMediaPath(change.fromPath);
		const restored = await movePhotoToVisibility(supabase, change.photoId, change.toPath, source.visibility);
		if (!restored.ok) console.error('An album photo could not be restored after a failed status update.');
	}
}
