import { defineMiddleware } from 'astro:middleware';
import { createSupabaseServerClient } from './lib/supabase/server';

const isAdminPath = (pathname: string) => pathname === '/admin' || pathname.startsWith('/admin/');
const isSignInPath = (pathname: string) => pathname.replace(/\/+$/, '') === '/admin/sign-in';

export const onRequest = defineMiddleware(async (context, next) => {
	if (!isAdminPath(context.url.pathname)) return next();

	const supabase = createSupabaseServerClient(context.request, context.cookies);
	const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
	const claims = claimsData?.claims;

	if (claimsError) {
		return new Response('Unable to verify administrator access right now.', {
			status: 503,
			headers: { 'Cache-Control': 'private, no-store' },
		});
	}

	if (!claims?.sub) {
		if (isSignInPath(context.url.pathname)) return noStore(await next());
		return noStore(context.redirect('/admin/sign-in', 302));
	}

	const { data: profile, error: profileError } = await supabase
		.from('profiles')
		.select('role')
		.eq('id', claims.sub)
		.maybeSingle();

	if (profileError) {
		return new Response('Unable to verify administrator access right now.', {
			status: 503,
			headers: { 'Cache-Control': 'private, no-store' },
		});
	}

	const administratorProfile = profile as { role: string } | null;
	if (administratorProfile?.role !== 'admin') {
		if (isSignInPath(context.url.pathname)) return noStore(await next());
		return new Response('This account is not authorised to access the administrator area.', {
			status: 403,
			headers: { 'Cache-Control': 'private, no-store' },
		});
	}

	if (isSignInPath(context.url.pathname)) return noStore(context.redirect('/admin/', 302));
	return noStore(await next());
});

function noStore(response: Response): Response {
	response.headers.set('Cache-Control', 'private, no-store');
	response.headers.set('Vary', 'Cookie');
	return response;
}
