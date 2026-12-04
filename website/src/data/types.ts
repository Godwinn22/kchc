export interface EventRecord {
	id: string;
	slug: string;
	title: string;
	description?: string | null;
	start_datetime?: string | null;
	location?: string | null;
	cover_image?: string | null;
	preview_only?: boolean;
}

export interface AlbumRecord {
	id: string;
	slug: string;
	title: string;
	description?: string | null;
	event_id?: string | null;
	cover_image?: string | null;
	created_at: string;
	preview_only?: boolean;
}

export interface PhotoRecord {
	id: string;
	album_id: string;
	url: string;
	alt_text: string;
	caption?: string | null;
	preview_only?: boolean;
}
