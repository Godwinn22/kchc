import type { APIRoute } from 'astro';
import { createSupabaseServerClient } from '../../../lib/supabase/server';
import { moveEventCover, restoreEventCoverMove } from '../../../lib/supabase/event-media';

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
	if ((profile as { role: string } | null)?.role !== 'admin') {
		return noStore(new Response('Forbidden', { status: 403 }));
	}

	const form = await request.formData();
	const eventIdValue = form.get('event_id');
	const intentValue = form.get('intent');
	if (
		(eventIdValue !== null && typeof eventIdValue !== 'string') ||
		(intentValue !== null && typeof intentValue !== 'string')
	) return noStore(redirect('/admin/events/?error=invalid', 303));
	const intent = intentValue ?? 'draft';
	if (intent !== 'draft' && intent !== 'publish' && intent !== 'update' && intent !== 'delete' && intent !== 'unpublish') {
		return noStore(redirect('/admin/events/?error=invalid', 303));
	}

	if (intent === 'delete') {
		if (typeof eventIdValue !== 'string' || !isUuid(eventIdValue)) {
			return noStore(redirect('/admin/events/?error=not-found', 303));
		}
		const { data: existingEvent, error: lookupError } = await supabase.from('events')
			.select('id, status, cover_image_path').eq('id', eventIdValue).is('deleted_at', null).maybeSingle();
		if (lookupError || !existingEvent) return noStore(redirect('/admin/events/?error=not-found', 303));
		const coverMove = await moveEventCover(supabase, existingEvent.id, existingEvent.cover_image_path, 'private');
		if (!coverMove.ok) return noStore(redirect('/admin/events/?error=media', 303));
		const { data: deletedEvent, error } = await supabase
			.from('events')
			.update({ deleted_at: new Date().toISOString() })
			.eq('id', eventIdValue)
			.eq('status', existingEvent.status)
			.is('deleted_at', null)
			.select('id')
			.maybeSingle();
		if (error) {
			console.error('Unable to delete administrator event:', error.code);
			if (coverMove.change) await restoreEventCoverMove(supabase, coverMove.change);
			return noStore(redirect('/admin/events/?error=delete', 303));
		}
		if (!deletedEvent) {
			if (coverMove.change) await restoreEventCoverMove(supabase, coverMove.change);
			return noStore(redirect('/admin/events/?error=not-found', 303));
		}
		return noStore(redirect('/admin/events/?deleted=1', 303));
	}

	if (intent === 'unpublish') {
		if (typeof eventIdValue !== 'string' || !isUuid(eventIdValue)) {
			return noStore(redirect('/admin/events/?error=not-found', 303));
		}
		const { data: existingEvent, error: lookupError } = await supabase.from('events')
			.select('id, cover_image_path').eq('id', eventIdValue).eq('status', 'published').is('deleted_at', null).maybeSingle();
		if (lookupError || !existingEvent) return noStore(redirect('/admin/events/?error=not-found', 303));
		const coverMove = await moveEventCover(supabase, existingEvent.id, existingEvent.cover_image_path, 'private');
		if (!coverMove.ok) return noStore(redirect('/admin/events/?error=media', 303));
		const { data: unpublishedEvent, error } = await supabase
			.from('events')
			.update({ status: 'draft', published_at: null })
			.eq('id', eventIdValue)
			.eq('status', 'published')
			.is('deleted_at', null)
			.select('id')
			.maybeSingle();
		if (error) {
			console.error('Unable to unpublish administrator event:', error.code);
			if (coverMove.change) await restoreEventCoverMove(supabase, coverMove.change);
			return noStore(redirect('/admin/events/?error=unpublish', 303));
		}
		if (!unpublishedEvent) {
			if (coverMove.change) await restoreEventCoverMove(supabase, coverMove.change);
			return noStore(redirect('/admin/events/?error=not-found', 303));
		}
		return noStore(redirect('/admin/events/?unpublished=1', 303));
	}

	const titleValue = form.get('title');
	const descriptionValue = form.get('description');
	const locationValue = form.get('location');
	const startValue = form.get('start_datetime');
	const endValue = form.get('end_datetime');
	const registrationValue = form.get('registration_url');

	if (
		typeof titleValue !== 'string' || typeof descriptionValue !== 'string' ||
		typeof locationValue !== 'string' || typeof startValue !== 'string' ||
		typeof endValue !== 'string' || typeof registrationValue !== 'string'
	) return noStore(redirect('/admin/events/?error=invalid', 303));
	const isPublishing = intent === 'publish';

	const title = titleValue.trim();
	const description = descriptionValue.trim();
	const location = locationValue.trim();
	const registrationUrl = registrationValue.trim();
	if (!title || title.length > 160) return noStore(redirect('/admin/events/?error=title', 303));
	if (description.length > 10_000) return noStore(redirect('/admin/events/?error=description', 303));
	if (location.length > 240) return noStore(redirect('/admin/events/?error=location', 303));
	if (registrationUrl.length > 2_048 || (registrationUrl && !isHttpUrl(registrationUrl))) return noStore(redirect('/admin/events/?error=url', 303));

	const startDate = parseLagosDate(startValue);
	const endDate = parseLagosDate(endValue);
	if ((startValue && !startDate) || (endValue && !endDate) || (startDate && endDate && endDate < startDate)) {
		return noStore(redirect('/admin/events/?error=date', 303));
	}

	const eventValues = {
		slug: createSlug(title),
		title,
		description: description || null,
		location: location || null,
		start_datetime: startDate ?? null,
		end_datetime: endDate ?? null,
		registration_url: registrationUrl || null,
	};
	if (intent === 'update' && (typeof eventIdValue !== 'string' || !eventIdValue)) {
		return noStore(redirect('/admin/events/?error=not-editable', 303));
	}

	if (typeof eventIdValue === 'string' && eventIdValue) {
		if (!isUuid(eventIdValue)) {
			return noStore(redirect('/admin/events/?error=not-editable', 303));
		}

		const { data: existingEvent, error: eventLookupError } = await supabase
			.from('events')
			.select('id, status, published_at, cover_image_path')
			.eq('id', eventIdValue)
			.in('status', ['draft', 'published'])
			.is('deleted_at', null)
			.maybeSingle();
		if (eventLookupError) {
			console.error('Unable to verify event before update:', eventLookupError.code);
			return noStore(redirect('/admin/events/?error=save', 303));
		}
		if (!existingEvent) return noStore(redirect('/admin/events/?error=not-editable', 303));
		const isExistingPublished = existingEvent.status === 'published';
		if ((isExistingPublished && intent !== 'update') || (!isExistingPublished && intent === 'update')) {
			return noStore(redirect('/admin/events/?error=not-editable', 303));
		}
		const nextStatus = isExistingPublished || isPublishing ? 'published' : 'draft';
		const nextPublishedAt = isExistingPublished
			? existingEvent.published_at
			: isPublishing ? new Date().toISOString() : null;
		const coverMove = await moveEventCover(supabase, existingEvent.id, existingEvent.cover_image_path, nextStatus === 'published' ? 'public' : 'private');
		if (!coverMove.ok) return noStore(redirect('/admin/events/?error=media', 303));

		const { data: updatedEvent, error } = await supabase
			.from('events')
			.update({
				...eventValues,
				status: nextStatus,
				published_at: nextPublishedAt,
			})
			.eq('id', eventIdValue)
			.eq('status', existingEvent.status)
			.is('deleted_at', null)
			.select('id')
			.maybeSingle();
		if (error?.code === '23505') {
			if (coverMove.change) await restoreEventCoverMove(supabase, coverMove.change);
			return noStore(redirect('/admin/events/?error=duplicate', 303));
		}
		if (error) {
			console.error('Unable to update administrator event:', error.code);
			if (coverMove.change) await restoreEventCoverMove(supabase, coverMove.change);
			return noStore(redirect('/admin/events/?error=save', 303));
		}
		if (!updatedEvent) {
			if (coverMove.change) await restoreEventCoverMove(supabase, coverMove.change);
			return noStore(redirect('/admin/events/?error=not-editable', 303));
		}
		if (isExistingPublished) return noStore(redirect('/admin/events/?updated-published=1', 303));
		return noStore(redirect(isPublishing ? '/admin/events/?published=1' : '/admin/events/?updated=1', 303));
	}
	if (intent === 'update') return noStore(redirect('/admin/events/?error=not-editable', 303));

	const { data: createdEvent, error } = await supabase.from('events').insert({
		...eventValues,
		cover_image_path: null,
		status: isPublishing ? 'published' : 'draft',
		published_at: isPublishing ? new Date().toISOString() : null,
	}).select('id').single();

	if (error?.code === '23505') return noStore(redirect('/admin/events/?error=duplicate', 303));
	if (error) {
		console.error('Unable to create administrator event draft:', error.code);
		return noStore(redirect('/admin/events/?error=save', 303));
	}
	return noStore(redirect(eventUrl(createdEvent.id, isPublishing ? 'published' : 'created'), 303));
};

function isSameOrigin(request: Request): boolean {
	const origin = request.headers.get('origin');
	return Boolean(origin && origin === new URL(request.url).origin);
}

function isUuid(value: string): boolean {
	return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function eventUrl(eventId: string, flag: string): string {
	return `/admin/events/?edit=${encodeURIComponent(eventId)}&${encodeURIComponent(flag)}=1#event-form`;
}

function isHttpUrl(value: string): boolean {
	try {
		const url = new URL(value);
		return url.protocol === 'http:' || url.protocol === 'https:';
	} catch {
		return false;
	}
}

function parseLagosDate(value: string): string | null | undefined {
	if (!value) return null;
	if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return undefined;
	const calendarDate = new Date(`${value}:00Z`);
	if (Number.isNaN(calendarDate.getTime()) || calendarDate.toISOString().slice(0, 16) !== value) return undefined;
	const timestamp = new Date(`${value}:00+01:00`);
	return Number.isNaN(timestamp.getTime()) ? undefined : timestamp.toISOString();
}

function createSlug(title: string): string {
	const slug = title.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 140)
		.replace(/-+$/g, '');
	return slug || 'event';
}

function noStore(response: Response): Response {
	response.headers.set('Cache-Control', 'private, no-store');
	return response;
}
