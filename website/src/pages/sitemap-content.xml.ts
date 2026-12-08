import type { APIRoute } from 'astro';
import { createSupabaseBrowserClient } from '../lib/supabase/client';

export const prerender = false;

export const GET: APIRoute = async ({ site }) => {
	const siteUrl = (site ?? new URL('https://kchcnigeria.org')).toString().replace(/\/$/, '');
	const hasPublicConfig = Boolean(import.meta.env.PUBLIC_SUPABASE_URL && import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY);
	if (!hasPublicConfig) return sitemapResponse([]);

	try {
		const supabase = createSupabaseBrowserClient();
		const [{ data: events, error: eventError }, { data: albums, error: albumError }] = await Promise.all([
			supabase.from('events').select('slug').eq('status', 'published').is('deleted_at', null),
			supabase.from('albums').select('slug').eq('status', 'published').is('deleted_at', null),
		]);
		if (eventError || albumError) {
			console.error('Unable to load public sitemap content:', eventError?.code ?? albumError?.code);
			return sitemapUnavailable();
		}

		const urls = [
			...(events?.length ? [`${siteUrl}/events/`, ...events.map((event) => `${siteUrl}/events/${encodeURIComponent(event.slug)}/`)] : []),
			...(albums?.length ? [`${siteUrl}/gallery/`, ...albums.map((album) => `${siteUrl}/gallery/${encodeURIComponent(album.slug)}/`)] : []),
		];
		return sitemapResponse(urls);
	} catch {
		return sitemapUnavailable();
	}
};

function sitemapResponse(urls: string[]): Response {
	const entries = urls.map((url) => `<url><loc>${escapeXml(url)}</loc></url>`).join('');
	const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries}</urlset>`;
	return new Response(xml, {
		headers: {
			'Content-Type': 'application/xml; charset=utf-8',
			'Cache-Control': 'public, max-age=300, s-maxage=300, stale-while-revalidate=60',
		},
	});
}

function sitemapUnavailable(): Response {
	return new Response('Sitemap temporarily unavailable.', {
		status: 503,
		headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'private, no-store' },
	});
}

function escapeXml(value: string): string {
	return value.replace(/[<>&"']/g, (character) => ({
		'<': '&lt;',
		'>': '&gt;',
		'&': '&amp;',
		'"': '&quot;',
		"'": '&apos;',
	}[character] ?? character));
}
