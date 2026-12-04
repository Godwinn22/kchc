import { useRef, useState, type SubmitEvent } from 'react';
import { compressImage } from '../lib/media/compress-image';

interface EventOption {
	id: string;
	title: string;
	status: string;
}

interface Props {
	events: EventOption[];
}

const MAX_SOURCE_BYTES = 25 * 1024 * 1024;

export default function AlbumDraftCreator({ events }: Props) {
	const fileInputRef = useRef<HTMLInputElement>(null);
	const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
	const [saving, setSaving] = useState(false);
	const [message, setMessage] = useState('');
	const [error, setError] = useState('');

	async function createDraft(event: SubmitEvent<HTMLFormElement>) {
		event.preventDefault();
		setError('');
		const files = selectedFiles;
		if (files.some((file) => file.size > MAX_SOURCE_BYTES)) {
			setError('Each selected original image must be 25 MB or smaller.');
			return;
		}
		if (files.some((file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
			setError('Choose JPG, PNG, or WebP images. HEIC photos need to be converted before uploading.');
			return;
		}

		setSaving(true);
		setMessage('Saving album draft…');
		try {
			const form = event.currentTarget;
			const formData = new FormData(form);
			formData.set('intent', 'draft');
			const createResponse = await fetch('/api/admin/albums', { method: 'POST', body: formData });
			const destination = new URL(createResponse.url);
			const albumId = destination.searchParams.get('edit');
			if (!createResponse.ok || !albumId) {
				const issue = destination.searchParams.get('error');
				throw new Error(issue === 'duplicate'
					? 'An album with a similar title already exists. Change the title and try again.'
					: issue === 'title'
						? 'Enter an album title of 1 to 160 characters.'
						: issue === 'event'
							? 'The selected related event is unavailable. Refresh and choose again.'
							: 'The album draft could not be saved. Please try again.');
			}

			let failedUploads = 0;
			for (let index = 0; index < files.length; index += 1) {
				setMessage(`Preparing photo ${index + 1} of ${files.length}…`);
				try {
					const compressed = await compressImage(files[index]);
					setMessage(`Adding photo ${index + 1} of ${files.length}…`);
					const photoForm = new FormData();
					photoForm.set('album_id', albumId);
					photoForm.set('file', compressed);
					const uploadResponse = await fetch('/api/admin/albums/photos', { method: 'POST', body: photoForm });
					if (!uploadResponse.ok) failedUploads += 1;
				} catch {
					failedUploads += 1;
				}
			}

			if (failedUploads) destination.searchParams.set('upload', 'partial');
			window.location.assign(destination.toString());
		} catch (reason) {
			setError(reason instanceof Error ? reason.message : 'The album draft could not be saved. Please try again.');
			setMessage('');
			setSaving(false);
		}
	}

	return <form className="admin-create-album-form" action="/api/admin/albums" method="post" onSubmit={createDraft}>
		<label htmlFor="album-title">Album title <span aria-hidden="true">*</span></label>
		<input id="album-title" name="title" type="text" maxLength={160} required autoComplete="off" />
		<label htmlFor="album-description">Description <span>Optional</span></label>
		<textarea id="album-description" name="description" rows={4} maxLength={10000} />
		<label htmlFor="album-event">Related event <span>Optional</span></label>
		<select id="album-event" name="event_id">
			<option value="">No event linked</option>
			{events.map((item) => <option key={item.id} value={item.id}>{item.title}{item.status === 'draft' ? ' (draft)' : ''}</option>)}
		</select>
		<div className="admin-create-photo-field">
			<label htmlFor="new-album-photos">Photos <span>Optional · select images now or add them after saving</span></label>
			<input ref={fileInputRef} id="new-album-photos" type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={saving} onChange={(event) => setSelectedFiles(Array.from(event.currentTarget.files ?? []))} />
			<p className="admin-create-photo-count">Selected images are compressed and saved privately with the draft. You can choose the album cover in the next step.</p>
			{selectedFiles.length > 0 && <p className="admin-create-photo-count">{selectedFiles.length} {selectedFiles.length === 1 ? 'photo' : 'photos'} selected. They will be compressed and uploaded privately with this draft.</p>}
		</div>
		<div className="admin-album-form-actions">
			<button className="admin-album-button admin-album-button--secondary" type="submit" disabled={saving}>{saving ? 'Saving draft…' : selectedFiles.length ? 'Save draft and add photos' : 'Save as draft'}</button>
		</div>
		{message && <p className="admin-photo-progress" role="status" aria-live="polite">{message}</p>}
		{error && <p className="admin-photo-error" role="alert">{error}</p>}
	</form>;
}
