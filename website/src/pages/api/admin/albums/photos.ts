import type { APIRoute } from 'astro';
import { createSupabaseServerClient } from '../../../../lib/supabase/server';

export const prerender = false;

const MAX_IMAGE_BYTES = 4.5 * 1024 * 1024;

export const POST: APIRoute = async ({ request, cookies }) => {
	if (!isSameOrigin(request)) return noStore(new Response('Forbidden', { status: 403 }));
	const length = Number(request.headers.get('content-length') ?? 0);
	if (length > MAX_IMAGE_BYTES + 32_768) return noStore(Response.json({ error: 'Image exceeds the 4.5 MB upload limit.' }, { status: 413 }));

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
		return noStore(Response.json({ error: 'The upload form could not be read.' }, { status: 400 }));
	}
	const albumId = form.get('album_id');
	const file = form.get('file');
	if (typeof albumId !== 'string' || !isUuid(albumId) || !(file instanceof File)) {
		return noStore(Response.json({ error: 'Choose a valid album and image.' }, { status: 400 }));
	}
	if (file.size === 0 || file.size > MAX_IMAGE_BYTES || file.type !== 'image/webp') {
		return noStore(Response.json({ error: 'Upload a non-empty WebP image of 4.5 MB or smaller.' }, { status: 400 }));
	}
	const bytes = new Uint8Array(await file.arrayBuffer());
	if (bytes.length < 12 || new TextDecoder().decode(bytes.subarray(0, 4)) !== 'RIFF' || new TextDecoder().decode(bytes.subarray(8, 12)) !== 'WEBP') {
		return noStore(Response.json({ error: 'The uploaded file is not a valid WebP image.' }, { status: 400 }));
	}
	const { data: album, error: albumError } = await supabase.from('albums').select('id, status').eq('id', albumId).is('deleted_at', null).maybeSingle();
	if (albumError) return noStore(Response.json({ error: 'Unable to verify this album.' }, { status: 503 }));
	if (!album) return noStore(Response.json({ error: 'Album not found.' }, { status: 404 }));

	const visibility = album.status === 'published' ? 'public' : 'private';
	const bucket = visibility === 'public' ? 'kchc-public-media' : 'kchc-private-media';
	const objectPath = `albums/${album.id}/${crypto.randomUUID()}.webp`;
	const { error: uploadError } = await supabase.storage.from(bucket).upload(objectPath, bytes, {
		contentType: 'image/webp',
		cacheControl: '31536000',
		upsert: false,
	});
	if (uploadError) {
		console.error('Unable to store administrator album photo:', uploadError.message);
		return noStore(Response.json({ error: 'The image could not be stored. Check Storage access and try again.' }, { status: 502 }));
	}

	const { data: existingPhotos, error: photosError } = await supabase.from('photos').select('sort_order').eq('album_id', album.id).is('deleted_at', null).order('sort_order', { ascending: false }).limit(1);
	if (photosError) {
		await supabase.storage.from(bucket).remove([objectPath]);
		return noStore(Response.json({ error: 'Unable to prepare the album image record.' }, { status: 502 }));
	}
	const storagePath = `${visibility}/${objectPath}`;
	const { data: photo, error: insertError } = await supabase.from('photos').insert({
		album_id: album.id,
		storage_path: storagePath,
		alt_text: null,
		caption: null,
		sort_order: (existingPhotos?.[0]?.sort_order ?? -1) + 1,
	}).select('id').single();
	if (insertError) {
		await supabase.storage.from(bucket).remove([objectPath]);
		console.error('Unable to save administrator album photo record:', insertError.code);
		return noStore(Response.json({ error: 'The image record could not be saved.' }, { status: 502 }));
	}
	return noStore(Response.json({ id: photo.id }, { status: 201 }));
};

function isSameOrigin(request: Request): boolean {
	const origin = request.headers.get('origin');
	return Boolean(origin && origin === new URL(request.url).origin);
}

function isUuid(value: string): boolean {
	return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function noStore<T extends Response>(response: T): T {
	response.headers.set('Cache-Control', 'private, no-store');
	return response;
}
