export type ContentStatus = 'draft' | 'published';
export type AdminRole = 'admin';

export type ProfileRow = {
	id: string;
	role: AdminRole;
	created_at: string;
	updated_at: string;
}

export type EventRow = {
	id: string;
	slug: string;
	title: string;
	description: string | null;
	location: string | null;
	start_datetime: string | null;
	end_datetime: string | null;
	registration_url: string | null;
	cover_image_path: string | null;
	status: ContentStatus;
	published_at: string | null;
	created_at: string;
	updated_at: string;
	deleted_at: string | null;
}

export type AlbumRow = {
	id: string;
	slug: string;
	title: string;
	description: string | null;
	event_id: string | null;
	cover_photo_id: string | null;
	status: ContentStatus;
	published_at: string | null;
	created_at: string;
	updated_at: string;
	deleted_at: string | null;
}

export type PhotoRow = {
	id: string;
	album_id: string;
	storage_path: string;
	alt_text: string | null;
	caption: string | null;
	sort_order: number;
	created_at: string;
	updated_at: string;
	deleted_at: string | null;
}

export interface Database {
	public: {
		Tables: {
			profiles: { Row: ProfileRow; Insert: Omit<ProfileRow, 'created_at' | 'updated_at'>; Update: Partial<Omit<ProfileRow, 'id' | 'created_at'>>; Relationships: [] };
			events: { Row: EventRow; Insert: Omit<EventRow, 'id' | 'created_at' | 'updated_at' | 'deleted_at'> & { id?: string; deleted_at?: string | null }; Update: Partial<Omit<EventRow, 'id' | 'created_at'>>; Relationships: [] };
			albums: { Row: AlbumRow; Insert: Omit<AlbumRow, 'id' | 'created_at' | 'updated_at' | 'deleted_at'> & { id?: string; deleted_at?: string | null }; Update: Partial<Omit<AlbumRow, 'id' | 'created_at'>>; Relationships: [] };
			photos: { Row: PhotoRow; Insert: Omit<PhotoRow, 'id' | 'created_at' | 'updated_at' | 'deleted_at'> & { id?: string; deleted_at?: string | null }; Update: Partial<Omit<PhotoRow, 'id' | 'created_at'>>; Relationships: [] };
		};
		Views: Record<string, never>;
		Functions: Record<string, never>;
		Enums: Record<string, never>;
		CompositeTypes: Record<string, never>;
	};
}
