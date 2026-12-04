import type { APIRoute } from 'astro';
import { createSupabaseServerClient } from '../../../lib/supabase/server';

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
	if (!['draft', 'publish', 'update', 'unpublish', 'delete'].includes(intent)) {
		return noStore(redirect('/admin/gallery/?error=invalid', 303));
	}

	if (intent === 'delete' || intent === 'unpublish') {
		if (typeof albumIdValue !== 'string' || !isUuid(albumIdValue)) {
			return noStore(redirect('/admin/gallery/?error=not-found', 303));
		}
		const isDeleting = intent === 'delete';
		let updateQuery = supabase
			.from('albums')
			.update(isDeleting
				? { deleted_at: new Date().toISOString() }
				: { status: 'draft', published_at: null })
			.eq('id', albumIdValue);
		if (!isDeleting) updateQuery = updateQuery.eq('status', 'published');
		const { data: changedAlbum, error } = await updateQuery
			.is('deleted_at', null)
			.select('id')
			.maybeSingle();
		if (error) {
			console.error(`Unable to ${intent} administrator album:`, error.code);
			return noStore(redirect(isDeleting ? '/admin/gallery/?error=delete' : '/admin/gallery/?error=unpublish', 303));
		}
		if (!changedAlbum) return noStore(redirect('/admin/gallery/?error=not-found', 303));
		return noStore(redirect(isDeleting ? '/admin/gallery/?deleted=1' : '/admin/gallery/?unpublished=1', 303));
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
		if (error?.code === '23505') return noStore(redirect('/admin/gallery/?error=duplicate', 303));
		if (error) {
			console.error('Unable to update administrator album:', error.code);
			return noStore(redirect('/admin/gallery/?error=save', 303));
		}
		if (!updatedAlbum) return noStore(redirect('/admin/gallery/?error=not-editable', 303));
		if (isExistingPublished) return noStore(redirect('/admin/gallery/?updated-published=1', 303));
		return noStore(redirect(intent === 'publish' ? '/admin/gallery/?published=1' : '/admin/gallery/?updated=1', 303));
	}
	if (intent === 'update') return noStore(redirect('/admin/gallery/?error=not-editable', 303));

	const { error } = await supabase.from('albums').insert({
		slug: createSlug(title),
		title,
		description: description || null,
		event_id: eventId,
		cover_photo_id: null,
		status: intent === 'publish' ? 'published' : 'draft',
		published_at: intent === 'publish' ? new Date().toISOString() : null,
	});
	if (error?.code === '23505') return noStore(redirect('/admin/gallery/?error=duplicate', 303));
	if (error) {
		console.error('Unable to create administrator album:', error.code);
		return noStore(redirect('/admin/gallery/?error=save', 303));
	}
	return noStore(redirect(intent === 'publish' ? '/admin/gallery/?published=1' : '/admin/gallery/?created=1', 303));
};

function isSameOrigin(request: Request): boolean {
	const origin = request.headers.get('origin');
	return Boolean(origin && origin === new URL(request.url).origin);
}

function isUuid(value: string): boolean {
	return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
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
