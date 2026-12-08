import type { APIRoute } from 'astro';
import { createSupabaseServerClient } from '../../../lib/supabase/server';
import { moveAlbumMedia, movePhotoToVisibility, restoreMediaMoves } from '../../../lib/supabase/admin-media';
import { parseMediaPath } from '../../../lib/media-path';

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
	if (!isSameOrigin(request)) return noStore(new Response('Forbidden', { status: 403 }));
	const length = Number(request.headers.get('content-length') ?? 0);
	if (length > 32_768) return noStore(new Response('Request too large', { status: 413 }));

	const supabase = createSupabaseServerClient(request, cookies);
	const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
	const userId = claimsData?.claims?.sub;
	if (claimsError) return noStore(new Response('Unable to verify administrator access right now.', { status: 503 }));
	if (!userId) return noStore(redirect('/admin/sign-in/', 303));

	const { data: profile, error: profileError } = await supabase
		.from('profiles')
		.select('role')
		.eq('id', userId)
		.maybeSingle();
	if (profileError) return noStore(new Response('Unable to verify administrator access right now.', { status: 503 }));
	if ((profile as { role: string } | null)?.role !== 'admin') return noStore(new Response('Forbidden', { status: 403 }));

	const form = await request.formData();
	const albumIdValue = form.get('album_id');
	const intentValue = form.get('intent');
	if (
		(albumIdValue !== null && typeof albumIdValue !== 'string') ||
		(intentValue !== null && typeof intentValue !== 'string')
	) return noStore(redirect('/admin/gallery/?error=invalid', 303));
	const intent = intentValue ?? 'draft';
	if (!['draft', 'publish', 'publish-list', 'update', 'unpublish', 'delete', 'cover', 'photo-update', 'photo-delete'].includes(intent)) {
		return noStore(redirect('/admin/gallery/?error=invalid', 303));
	}
	const albumId = typeof albumIdValue === 'string' ? albumIdValue : '';
	if ((albumId && !isUuid(albumId)) || (!albumId && !['draft', 'publish'].includes(intent))) {
		return noStore(redirect('/admin/gallery/?error=not-found', 303));
	}

	if (intent === 'cover' || intent === 'photo-update' || intent === 'photo-delete') {
		const { data: parentAlbum, error: parentLookupError } = await supabase
			.from('albums').select('id').eq('id', albumId).is('deleted_at', null).maybeSingle();
		if (parentLookupError || !parentAlbum) return noStore(redirect('/admin/gallery/?error=not-found', 303));
		const photoIdValue = form.get('photo_id');
		if (typeof photoIdValue !== 'string' || !isUuid(photoIdValue)) {
			return noStore(redirect(albumUrl(albumId, 'error', 'not-found'), 303));
		}
		const { data: photo, error: photoLookupError } = await supabase
			.from('photos')
			.select('*')
			.eq('id', photoIdValue)
			.eq('album_id', albumId)
			.is('deleted_at', null)
			.maybeSingle();
		if (photoLookupError) {
			console.error('Unable to verify album photo:', photoLookupError.code);
			return noStore(redirect(albumUrl(albumId, 'error', 'save'), 303));
		}
		if (!photo) return noStore(redirect(albumUrl(albumId, 'error', 'not-found'), 303));

		if (intent === 'cover') {
			const { data: changedAlbum, error } = await supabase
				.from('albums')
				.update({ cover_photo_id: photo.id })
				.eq('id', albumId)
				.is('deleted_at', null)
				.select('id')
				.maybeSingle();
			if (error || !changedAlbum) {
				console.error('Unable to set album cover:', error?.code ?? 'album not found');
				return noStore(redirect(albumUrl(albumId, 'error', 'save'), 303));
			}
			return noStore(redirect(albumUrl(albumId, 'cover-updated'), 303));
		}

		if (intent === 'photo-update') {
			const altValue = form.get('alt_text');
			const captionValue = form.get('caption');
			if (typeof altValue !== 'string' || typeof captionValue !== 'string') {
				return noStore(redirect(albumUrl(albumId, 'error', 'invalid'), 303));
			}
			const altText = altValue.trim();
			const caption = captionValue.trim();
			if (altText.length > 300 || caption.length > 500) {
				return noStore(redirect(albumUrl(albumId, 'error', 'photo-details'), 303));
			}
			const { error } = await supabase.from('photos').update({
				alt_text: altText || null,
				caption: caption || null,
			}).eq('id', photo.id).eq('album_id', albumId).is('deleted_at', null);
			if (error) {
				console.error('Unable to update album photo details:', error.code);
				return noStore(redirect(albumUrl(albumId, 'error', 'save'), 303));
			}
			return noStore(redirect(albumUrl(albumId, 'photo-updated'), 303));
		}

		const movedPhoto = await movePhotoToVisibility(supabase, photo.id, photo.storage_path, 'private');
		if (!movedPhoto.ok) return noStore(redirect(albumUrl(albumId, 'error', 'media'), 303));
		const { data: album } = await supabase.from('albums').select('cover_photo_id').eq('id', albumId).maybeSingle();
		const removedCover = album?.cover_photo_id === photo.id;
		if (removedCover) {
			const { error } = await supabase.from('albums').update({ cover_photo_id: null }).eq('id', albumId);
			if (error) {
				if (movedPhoto.change) await restoreMediaMoves(supabase, [movedPhoto.change]);
				return noStore(redirect(albumUrl(albumId, 'error', 'save'), 303));
			}
		}
		const { data: removedPhoto, error } = await supabase
			.from('photos')
			.update({ deleted_at: new Date().toISOString() })
			.eq('id', photo.id)
			.eq('album_id', albumId)
			.is('deleted_at', null)
			.select('id')
			.maybeSingle();
		if (error || !removedPhoto) {
			if (removedCover) await supabase.from('albums').update({ cover_photo_id: photo.id }).eq('id', albumId);
			if (movedPhoto.change) await restoreMediaMoves(supabase, [movedPhoto.change]);
			console.error('Unable to remove album photo:', error?.code ?? 'photo not found');
			return noStore(redirect(albumUrl(albumId, 'error', 'save'), 303));
		}
		const privateLocation = parseMediaPath(movedPhoto.path);
		const { error: storageCleanupError } = await supabase.storage
			.from('kchc-private-media')
			.remove([privateLocation.objectPath]);
		if (storageCleanupError) {
			console.error('Album photo was removed from the database but its private object cleanup failed:', storageCleanupError.message);
			return noStore(redirect(albumUrl(albumId, 'photo-removed', 'cleanup'), 303));
		}
		return noStore(redirect(albumUrl(albumId, 'photo-removed'), 303));
	}

	if (intent === 'delete' || intent === 'unpublish') {
		const isDeleting = intent === 'delete';
		const { data: existingAlbum, error: lookupError } = await supabase
			.from('albums').select('id, status').eq('id', albumId).is('deleted_at', null).maybeSingle();
		if (lookupError || !existingAlbum) {
			return noStore(redirect('/admin/gallery/?error=not-found', 303));
		}
		if (!isDeleting && existingAlbum.status !== 'published') {
			return noStore(redirect('/admin/gallery/?error=not-found', 303));
		}
		const media = await moveAlbumMedia(supabase, albumId, 'private');
		if (!media.ok) return noStore(redirect(albumUrl(albumId, 'error', 'media'), 303));
		let updateQuery = supabase
			.from('albums')
			.update(isDeleting
				? { deleted_at: new Date().toISOString() }
				: { status: 'draft', published_at: null })
			.eq('id', albumId)
			.eq('status', existingAlbum.status);
		if (!isDeleting) updateQuery = updateQuery.eq('status', 'published');
		const { data: changedAlbum, error } = await updateQuery
			.is('deleted_at', null)
			.select('id')
			.maybeSingle();
		if (error) {
			console.error(`Unable to ${intent} administrator album:`, error.code);
			await restoreMediaMoves(supabase, media.changes);
			return noStore(redirect(isDeleting ? '/admin/gallery/?error=delete' : '/admin/gallery/?error=unpublish', 303));
		}
		if (!changedAlbum) {
			await restoreMediaMoves(supabase, media.changes);
			return noStore(redirect('/admin/gallery/?error=not-found', 303));
		}
		return noStore(redirect(isDeleting ? '/admin/gallery/?deleted=1' : '/admin/gallery/?unpublished=1', 303));
	}

	if (intent === 'publish-list') {
		const { data: album, error: albumError } = await supabase
			.from('albums')
			.select('id, status')
			.eq('id', albumId)
			.is('deleted_at', null)
			.maybeSingle();
		if (albumError) {
			console.error('Unable to verify album before publishing:', albumError.code);
			return noStore(redirect('/admin/gallery/?error=save', 303));
		}
		if (!album || album.status !== 'draft') return noStore(redirect('/admin/gallery/?error=not-editable', 303));

		const { data: photos, error: photosError } = await supabase
			.from('photos')
			.select('id')
			.eq('album_id', albumId)
			.is('deleted_at', null)
			.limit(1);
		if (photosError) {
			console.error('Unable to verify album photos before publishing:', photosError.code);
			return noStore(redirect('/admin/gallery/?error=save', 303));
		}
		if (!photos?.length) return noStore(redirect('/admin/gallery/?error=photos', 303));

		const media = await moveAlbumMedia(supabase, albumId, 'public');
		if (!media.ok) return noStore(redirect('/admin/gallery/?error=media', 303));
		const { data: publishedAlbum, error } = await supabase
			.from('albums')
			.update({ status: 'published', published_at: new Date().toISOString() })
			.eq('id', albumId)
			.eq('status', 'draft')
			.is('deleted_at', null)
			.select('id')
			.maybeSingle();
		if (error || !publishedAlbum) {
			console.error('Unable to publish administrator album:', error?.code ?? 'album changed');
			await restoreMediaMoves(supabase, media.changes);
			return noStore(redirect('/admin/gallery/?error=publish', 303));
		}
		return noStore(redirect('/admin/gallery/?published=1', 303));
	}

	const titleValue = form.get('title');
	const descriptionValue = form.get('description');
	const eventIdValue = form.get('event_id');
	if (
		typeof titleValue !== 'string' || typeof descriptionValue !== 'string' ||
		(eventIdValue !== null && typeof eventIdValue !== 'string')
	) return noStore(redirect('/admin/gallery/?error=invalid', 303));

	const title = titleValue.trim();
	const description = descriptionValue.trim();
	const eventId = typeof eventIdValue === 'string' && eventIdValue.trim() ? eventIdValue.trim() : null;
	if (!title || title.length > 160) return noStore(redirect('/admin/gallery/?error=title', 303));
	if (description.length > 10_000) return noStore(redirect('/admin/gallery/?error=description', 303));
	if (eventId && !isUuid(eventId)) return noStore(redirect('/admin/gallery/?error=event', 303));
	if (eventId) {
		const { data: relatedEvent, error } = await supabase
			.from('events')
			.select('id')
			.eq('id', eventId)
			.is('deleted_at', null)
			.maybeSingle();
		if (error) {
			console.error('Unable to verify album event association:', error.code);
			return noStore(redirect('/admin/gallery/?error=save', 303));
		}
		if (!relatedEvent) return noStore(redirect('/admin/gallery/?error=event', 303));
	}

	if (typeof albumIdValue === 'string' && albumIdValue) {
		if (!isUuid(albumIdValue)) return noStore(redirect('/admin/gallery/?error=not-editable', 303));
		const { data: existingAlbum, error: lookupError } = await supabase
			.from('albums')
			.select('id, status, published_at')
			.eq('id', albumIdValue)
			.is('deleted_at', null)
			.maybeSingle();
		if (lookupError) {
			console.error('Unable to verify album before update:', lookupError.code);
			return noStore(redirect('/admin/gallery/?error=save', 303));
		}
		if (!existingAlbum) return noStore(redirect('/admin/gallery/?error=not-editable', 303));

		const isExistingPublished = existingAlbum.status === 'published';
		if ((isExistingPublished && intent !== 'update') || (!isExistingPublished && intent === 'update')) {
			return noStore(redirect('/admin/gallery/?error=not-editable', 303));
		}
		const status = isExistingPublished || intent === 'publish' ? 'published' : 'draft';
		const publishedAt = isExistingPublished
			? existingAlbum.published_at
			: intent === 'publish' ? new Date().toISOString() : null;
		let mediaChanges: { photoId: string; fromPath: string; toPath: string }[] = [];
		if (intent === 'publish') {
			const { data: photos, error: photosError } = await supabase
				.from('photos').select('id').eq('album_id', albumId).is('deleted_at', null).limit(1);
			if (photosError) {
				console.error('Unable to verify album photos before publishing:', photosError.code);
				return noStore(redirect(albumUrl(albumId, 'error', 'save'), 303));
			}
			if (!photos?.length) return noStore(redirect(albumUrl(albumId, 'error', 'photos'), 303));
			const media = await moveAlbumMedia(supabase, albumId, 'public');
			if (!media.ok) return noStore(redirect(albumUrl(albumId, 'error', 'media'), 303));
			mediaChanges = media.changes;
		}
		const { data: updatedAlbum, error } = await supabase
			.from('albums')
			.update({
				title,
				description: description || null,
				event_id: eventId,
				status,
				published_at: publishedAt,
			})
			.eq('id', albumIdValue)
			.eq('status', existingAlbum.status)
			.is('deleted_at', null)
			.select('id')
			.maybeSingle();
		if (error?.code === '23505') {
			await restoreMediaMoves(supabase, mediaChanges);
			return noStore(redirect('/admin/gallery/?error=duplicate', 303));
		}
		if (error) {
			console.error('Unable to update administrator album:', error.code);
			await restoreMediaMoves(supabase, mediaChanges);
			return noStore(redirect('/admin/gallery/?error=save', 303));
		}
		if (!updatedAlbum) {
			await restoreMediaMoves(supabase, mediaChanges);
			return noStore(redirect('/admin/gallery/?error=not-editable', 303));
		}
		if (isExistingPublished) return noStore(redirect('/admin/gallery/?updated-published=1', 303));
		return noStore(redirect(intent === 'publish' ? '/admin/gallery/?published=1' : '/admin/gallery/?updated=1', 303));
	}
	if (intent === 'update' || intent === 'publish') return noStore(redirect('/admin/gallery/?error=not-editable', 303));

	const { data: createdAlbum, error } = await supabase.from('albums').insert({
		slug: createSlug(title),
		title,
		description: description || null,
		event_id: eventId,
		cover_photo_id: null,
		status: 'draft',
		published_at: null,
	}).select('id').single();
	if (error?.code === '23505') return noStore(redirect('/admin/gallery/?error=duplicate', 303));
	if (error) {
		console.error('Unable to create administrator album:', error.code);
		return noStore(redirect('/admin/gallery/?error=save', 303));
	}
	return noStore(redirect(albumUrl(createdAlbum.id, 'created'), 303));
};

function isSameOrigin(request: Request): boolean {
	const origin = request.headers.get('origin');
	return Boolean(origin && origin === new URL(request.url).origin);
}

function isUuid(value: string): boolean {
	return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function albumUrl(albumId: string, flag: string, value = '1'): string {
	return `/admin/gallery/?edit=${encodeURIComponent(albumId)}&${encodeURIComponent(flag)}=${encodeURIComponent(value)}#album-form`;
}

function createSlug(title: string): string {
	const slug = title.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 140)
		.replace(/-+$/g, '');
	return slug || 'album';
}

function noStore(response: Response): Response {
	response.headers.set('Cache-Control', 'private, no-store');
	return response;
}
