import { useRef, useState, type SubmitEvent } from 'react';
import { compressImage } from '../lib/media/compress-image';

export interface ManagedAlbumPhoto {
	id: string;
	storage_path: string;
	alt_text: string | null;
	caption: string | null;
	sort_order: number;
	url: string;
	cover: boolean;
}

interface Props {
	albumId: string;
	status: 'draft' | 'published';
	photos: ManagedAlbumPhoto[];
}

const MAX_SOURCE_BYTES = 25 * 1024 * 1024;

export default function AlbumPhotoManager({ albumId, status, photos }: Props) {
	const fileInputRef = useRef<HTMLInputElement>(null);
	const [uploading, setUploading] = useState(false);
	const [progress, setProgress] = useState('');
	const [errorMessage, setErrorMessage] = useState('');

	async function uploadFiles(event: SubmitEvent<HTMLFormElement>) {
		event.preventDefault();
		setErrorMessage('');
		const files = Array.from(fileInputRef.current?.files ?? []);
		if (!files.length) {
			setErrorMessage('Choose one or more JPG, PNG, or WebP images first.');
			return;
		}
		if (files.some((file) => file.size > MAX_SOURCE_BYTES)) {
			setErrorMessage('Each original image must be 25 MB or smaller.');
			return;
		}
		if (files.some((file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
			setErrorMessage('Choose JPG, PNG, or WebP images. HEIC photos need to be converted before uploading.');
			return;
		}

		setUploading(true);
		let completed = 0;
		try {
			for (let index = 0; index < files.length; index += 1) {
				setProgress(`Preparing image ${index + 1} of ${files.length}…`);
				const compressed = await compressImage(files[index]);
				setProgress(`Uploading image ${index + 1} of ${files.length}…`);
				const formData = new FormData();
				formData.set('album_id', albumId);
				formData.set('file', compressed);
				const response = await fetch('/api/admin/albums/photos', { method: 'POST', body: formData });
				const result = await response.json() as { error?: string };
				if (!response.ok) throw new Error(result.error ?? 'The image could not be uploaded.');
				completed += 1;
			}
			setProgress(`Uploaded ${completed} ${completed === 1 ? 'image' : 'images'}.`);
			if (fileInputRef.current) fileInputRef.current.value = '';
			window.location.reload();
		} catch (error) {
			const detail = error instanceof Error ? error.message : 'Unknown upload error.';
			setErrorMessage(completed
				? `${completed} image${completed === 1 ? '' : 's'} uploaded. The remaining upload stopped: ${detail}`
				: `Upload failed: ${detail}`);
			setProgress('');
		} finally {
			setUploading(false);
		}
	}

	return <section className="admin-album-photo-manager" aria-labelledby="album-photos-heading">
		<div className="admin-album-photo-heading"><div><p className="admin-gallery-kicker">Album images</p><h3 id="album-photos-heading">Photos <span>({photos.length})</span></h3></div><p>Choose a cover from these photos. All images appear in the album collection below.</p></div>
		<form className="admin-photo-upload" onSubmit={uploadFiles}>
			<label htmlFor="album-photo-files">Add photos <span>JPG, PNG, or WebP · up to 25 MB each before compression</span></label>
			<div className="admin-photo-upload-controls"><input ref={fileInputRef} id="album-photo-files" type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={uploading} /><button type="submit" disabled={uploading}>{uploading ? 'Uploading…' : 'Upload selected photos'}</button></div>
			<p className="admin-photo-privacy">{status === 'published' ? 'These approved images will be public as soon as each upload completes.' : 'Draft images are stored in the private media bucket until the album is published.'}</p>
			{progress && <p className="admin-photo-progress" role="status">{progress}</p>}
			{errorMessage && <p className="admin-photo-error" role="alert">{errorMessage}</p>}
		</form>
		{photos.length ? <ul className="admin-photo-grid">{photos.map((photo) => <li className="admin-photo-card" key={photo.id}>
			<div className="admin-photo-preview"><img src={photo.url} alt={photo.alt_text || 'Uploaded album photo'} loading="lazy" />{photo.cover && <span className="admin-photo-cover-badge">Album cover</span>}</div>
			<div className="admin-photo-controls">
				{!photo.cover && <form action="/api/admin/albums" method="post"><input type="hidden" name="intent" value="cover" /><input type="hidden" name="album_id" value={albumId} /><input type="hidden" name="photo_id" value={photo.id} /><button className="admin-photo-cover-action" type="submit">Set as cover</button></form>}
				<form action="/api/admin/albums" method="post" className="admin-photo-metadata-form"><input type="hidden" name="intent" value="photo-update" /><input type="hidden" name="album_id" value={albumId} /><input type="hidden" name="photo_id" value={photo.id} /><label htmlFor={`alt-${photo.id}`}>Alternative text <span>Optional</span></label><input id={`alt-${photo.id}`} name="alt_text" type="text" maxLength={300} defaultValue={photo.alt_text ?? ''} /><label htmlFor={`caption-${photo.id}`}>Caption <span>Optional</span></label><textarea id={`caption-${photo.id}`} name="caption" rows={2} maxLength={500} defaultValue={photo.caption ?? ''} /><button className="admin-photo-save" type="submit">Save image details</button></form>
				<form action="/api/admin/albums" method="post" data-confirm-action="photo-delete" data-confirm-title="Remove this photo?" data-confirm-description="This photo will be removed from the album and its stored file deleted." data-confirm-label="Remove photo"><input type="hidden" name="intent" value="photo-delete" /><input type="hidden" name="album_id" value={albumId} /><input type="hidden" name="photo_id" value={photo.id} /><button className="admin-photo-remove" type="submit">Remove image</button></form>
			</div>
		</li>)}</ul> : <p className="admin-photo-empty">No images yet. Upload photos to build this album and choose its cover image.</p>}
	</section>;
}
