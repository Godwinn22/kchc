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
	if ((profile as { role: string } | null)?.role !== 'admin') {
		return noStore(new Response('Forbidden', { status: 403 }));
	}

	const form = await request.formData();
	const eventIdValue = form.get('event_id');
	const titleValue = form.get('title');
	const descriptionValue = form.get('description');
	const locationValue = form.get('location');
	const startValue = form.get('start_datetime');
	const endValue = form.get('end_datetime');
	const registrationValue = form.get('registration_url');

	if (
		(eventIdValue !== null && typeof eventIdValue !== 'string') ||
		typeof titleValue !== 'string' || typeof descriptionValue !== 'string' ||
		typeof locationValue !== 'string' || typeof startValue !== 'string' ||
		typeof endValue !== 'string' || typeof registrationValue !== 'string'
	) return noStore(redirect('/admin/events/?error=invalid', 303));

	const title = titleValue.trim();
	const description = descriptionValue.trim();
	const location = locationValue.trim();
	const registrationUrl = registrationValue.trim();
	if (!title || title.length > 160 || description.length > 10_000 || location.length > 240 || registrationUrl.length > 2_048) {
		return noStore(redirect('/admin/events/?error=invalid', 303));
	}

	const startDate = parseLagosDate(startValue);
	const endDate = parseLagosDate(endValue);
	if ((startValue && !startDate) || (endValue && !endDate) || (startDate && endDate && endDate < startDate)) {
		return noStore(redirect('/admin/events/?error=invalid', 303));
	}
	if (registrationUrl && !isHttpUrl(registrationUrl)) {
		return noStore(redirect('/admin/events/?error=invalid', 303));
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

	if (typeof eventIdValue === 'string' && eventIdValue) {
		if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(eventIdValue)) {
			return noStore(redirect('/admin/events/?error=not-editable', 303));
		}

		const { data: existingDraft, error: draftLookupError } = await supabase
			.from('events')
			.select('id')
			.eq('id', eventIdValue)
			.eq('status', 'draft')
			.is('deleted_at', null)
			.maybeSingle();
		if (draftLookupError) {
			console.error('Unable to verify event draft before update:', draftLookupError.code);
			return noStore(redirect('/admin/events/?error=save', 303));
		}
		if (!existingDraft) return noStore(redirect('/admin/events/?error=not-editable', 303));

		const { data: updatedDraft, error } = await supabase
			.from('events')
			.update(eventValues)
			.eq('id', eventIdValue)
			.eq('status', 'draft')
			.is('deleted_at', null)
			.select('id')
			.maybeSingle();
		if (error?.code === '23505') return noStore(redirect('/admin/events/?error=duplicate', 303));
		if (error) {
			console.error('Unable to update administrator event draft:', error.code);
			return noStore(redirect('/admin/events/?error=save', 303));
		}
		if (!updatedDraft) return noStore(redirect('/admin/events/?error=not-editable', 303));
		return noStore(redirect('/admin/events/?updated=1', 303));
	}

	const { error } = await supabase.from('events').insert({
		...eventValues,
		cover_image_path: null,
		status: 'draft',
		published_at: null,
	});

	if (error?.code === '23505') return noStore(redirect('/admin/events/?error=duplicate', 303));
	if (error) {
		console.error('Unable to create administrator event draft:', error.code);
		return noStore(redirect('/admin/events/?error=save', 303));
	}
	return noStore(redirect('/admin/events/?created=1', 303));
};

function isSameOrigin(request: Request): boolean {
	const origin = request.headers.get('origin');
	return Boolean(origin && origin === new URL(request.url).origin);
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
