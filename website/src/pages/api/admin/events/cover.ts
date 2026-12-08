import type { APIRoute } from 'astro';
import { parseMediaPath, withMediaVisibility, type MediaVisibility } from '../../../../lib/media-path';
import { createSupabaseServerClient } from '../../../../lib/supabase/server';
import { eventCoverVisibility } from '../../../../lib/supabase/event-media';

export const prerender = false;

const MAX_IMAGE_BYTES = 4.5 * 1024 * 1024;

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
	if (!isSameOrigin(request)) return noStore(new Response('Forbidden', { status: 403 }));
	const length = Number(request.headers.get('content-length') ?? 0);
	if (length > MAX_IMAGE_BYTES + 32_768) return noStore(Response.json({ error: 'The compressed image must be 4.5 MB or smaller.' }, { status: 413 }));

	const supabase = createSupabaseServerClient(request, cookies);
	const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
	const userId = claimsData?.claims?.sub;
	if (claimsError) return noStore(Response.json({ error: 'Unable to verify administrator access.' }, { status: 503 }));
	if (!userId) return noStore(Response.json({ error: 'Please sign in again.' }, { status: 401 }));
	const { data: profile, error: profileError } = await supabase.from('profiles').select('role').eq('id', userId).maybeSingle();
	if (profileError) return noStore(Response.json({ error: 'Unable to verify administrator access.' }, { status: 503 }));
	if (profile?.role !== 'admin') return noStore(Response.json({ error: 'Administrator access required.' }, { status: 403 }));

	let form: FormData;
	try {
		form = await request.formData();
	} catch {
		return noStore(Response.json({ error: 'The image form could not be read.' }, { status: 400 }));
	}
	const eventId = form.get('event_id');
	const intent = form.get('intent');
	if (typeof eventId !== 'string' || !isUuid(eventId) || (intent !== 'upload' && intent !== 'remove')) {
		return noStore(Response.json({ error: 'Choose a valid event and cover action.' }, { status: 400 }));
	}
	const { data: event, error: eventError } = await supabase
		.from('events')
		.select('id, status, cover_image_path')
		.eq('id', eventId)
		.is('deleted_at', null)
		.maybeSingle();
	if (eventError) return intent === 'remove'
		? noStore(redirect(eventAdminUrl(eventId, 'error', 'cover-remove'), 303))
		: noStore(Response.json({ error: 'Unable to verify this event.' }, { status: 503 }));
	if (!event) return intent === 'remove'
		? noStore(redirect('/admin/events/?error=not-found', 303))
		: noStore(Response.json({ error: 'Event not found.' }, { status: 404 }));

	if (intent === 'remove') {
		if (!event.cover_image_path) return noStore(redirect(eventAdminUrl(event.id, 'cover-removed'), 303));
		const { data: updatedEvent, error } = await supabase
			.from('events')
			.update({ cover_image_path: null })
			.eq('id', event.id)
			.eq('cover_image_path', event.cover_image_path)
			.select('id')
			.maybeSingle();
		if (error || !updatedEvent) {
			console.error('Unable to remove event cover reference:', error?.code ?? 'event changed');
			return noStore(redirect(eventAdminUrl(event.id, 'error', 'cover-remove'), 303));
		}
		const previous = parseMediaPath(event.cover_image_path);
		const { error: cleanupError } = await supabase.storage
			.from(previous.visibility === 'public' ? 'kchc-public-media' : 'kchc-private-media')
			.remove([previous.objectPath]);
		if (cleanupError) console.error('Unable to clean up removed event cover:', cleanupError.message);
		return noStore(redirect(eventAdminUrl(event.id, cleanupError ? 'cover-cleanup' : 'cover-removed', cleanupError ? 'failed' : '1'), 303));
	}

	const file = form.get('file');
	if (!(file instanceof File) || file.size === 0 || file.size > MAX_IMAGE_BYTES || file.type !== 'image/webp') {
		return noStore(Response.json({ error: 'Upload a non-empty WebP image of 4.5 MB or smaller.' }, { status: 400 }));
	}
	const bytes = new Uint8Array(await file.arrayBuffer());
	if (bytes.length < 12 || new TextDecoder().decode(bytes.subarray(0, 4)) !== 'RIFF' || new TextDecoder().decode(bytes.subarray(8, 12)) !== 'WEBP') {
		return noStore(Response.json({ error: 'The selected file is not a valid WebP image.' }, { status: 400 }));
	}

	const visibility: MediaVisibility = eventCoverVisibility(event);
	const bucket = visibility === 'public' ? 'kchc-public-media' : 'kchc-private-media';
	const objectPath = `events/${event.id}/${crypto.randomUUID()}.webp`;
	const { error: uploadError } = await supabase.storage.from(bucket).upload(objectPath, bytes, {
		contentType: 'image/webp',
		cacheControl: '31536000',
		upsert: false,
	});
	if (uploadError) {
		console.error('Unable to store administrator event cover:', uploadError.message);
		return noStore(Response.json({ error: 'The cover image could not be stored. Check Storage access and try again.' }, { status: 502 }));
	}

	const coverPath = withMediaVisibility(visibility, objectPath);
	const { data: updatedEvent, error: updateError } = await supabase
		.from('events')
		.update({ cover_image_path: coverPath })
		.eq('id', event.id)
		.eq('status', event.status)
		.is('deleted_at', null)
		.select('id')
		.maybeSingle();
	if (updateError || !updatedEvent) {
		await supabase.storage.from(bucket).remove([objectPath]);
		console.error('Unable to save event cover path:', updateError?.code ?? 'event changed');
		return noStore(Response.json({ error: 'The event cover could not be attached. Please try again.' }, { status: 502 }));
	}

	let cleanupFailed = false;
	if (event.cover_image_path) {
		const previous = parseMediaPath(event.cover_image_path);
		const previousBucket = previous.visibility === 'public' ? 'kchc-public-media' : 'kchc-private-media';
		const { error } = await supabase.storage.from(previousBucket).remove([previous.objectPath]);
		cleanupFailed = Boolean(error);
		if (error) console.error('Unable to clean up replaced event cover:', error.message);
	}
	return noStore(Response.json({ ok: true, cleanupFailed }, { status: 201 }));
};

function isSameOrigin(request: Request): boolean {
	const origin = request.headers.get('origin');
	return Boolean(origin && origin === new URL(request.url).origin);
}

function isUuid(value: string): boolean {
	return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function eventAdminUrl(eventId: string, flag: string, value = '1'): string {
	return `/admin/events/?edit=${encodeURIComponent(eventId)}&${encodeURIComponent(flag)}=${encodeURIComponent(value)}#event-form`;
}

function noStore<T extends Response>(response: T): T {
	response.headers.set('Cache-Control', 'private, no-store');
	return response;
}
