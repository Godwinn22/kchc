import { createClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

/**
 * Browser client for public reads and authenticated admin actions.
 * It accepts only the publishable key; RLS remains the authorization boundary.
 */
export function createSupabaseBrowserClient() {
	const url = import.meta.env.PUBLIC_SUPABASE_URL;
	const publishableKey = import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY;

	if (!url || !publishableKey) {
		throw new Error('Missing PUBLIC_SUPABASE_URL or PUBLIC_SUPABASE_PUBLISHABLE_KEY.');
	}

	return createClient<Database>(url, publishableKey);
}
