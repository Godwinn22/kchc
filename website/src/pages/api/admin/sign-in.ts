import type { APIRoute } from 'astro';
import { createSupabaseServerClient } from '../../../lib/supabase/server';

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
	if (!isSameOrigin(request)) return noStore(new Response('Forbidden', { status: 403 }));
	if (Number(request.headers.get('content-length') ?? 0) > 16_384) {
		return noStore(new Response('Request too large', { status: 413 }));
	}

	const form = await request.formData();
	const email = form.get('email');
	const password = form.get('password');
	if (typeof email !== 'string' || typeof password !== 'string' || email.length > 254 || password.length > 1024) {
		return noStore(redirect('/admin/sign-in?error=credentials', 303));
	}

	const supabase = createSupabaseServerClient(request, cookies);
	const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
	if (error || !data.user) return noStore(redirect('/admin/sign-in?error=credentials', 303));

	const { data: profile, error: profileError } = await supabase
		.from('profiles')
		.select('role')
		.eq('id', data.user.id)
		.maybeSingle();

	if (profileError) return noStore(new Response('Unable to verify administrator access right now.', { status: 503 }));
	const administratorProfile = profile as { role: string } | null;
	if (administratorProfile?.role !== 'admin') {
		await supabase.auth.signOut();
		return noStore(redirect('/admin/sign-in?error=credentials', 303));
	}

	return noStore(redirect('/admin/', 303));
};

function isSameOrigin(request: Request): boolean {
	const origin = request.headers.get('origin');
	return Boolean(origin && origin === new URL(request.url).origin);
}

function noStore(response: Response): Response {
	response.headers.set('Cache-Control', 'private, no-store');
	return response;
}
