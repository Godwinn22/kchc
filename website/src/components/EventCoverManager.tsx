import { useRef, useState, type SubmitEvent } from 'react';
import { compressImage } from '../lib/media/compress-image';

interface Props {
	eventId: string;
	title: string;
	status: 'draft' | 'published';
	coverUrl: string | null;
}

const MAX_SOURCE_BYTES = 25 * 1024 * 1024;

export default function EventCoverManager({ eventId, title, status, coverUrl }: Props) {
	const inputRef = useRef<HTMLInputElement>(null);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState('');
	const [error, setError] = useState('');

	async function uploadCover(event: SubmitEvent<HTMLFormElement>) {
		event.preventDefault();
		setError('');
		const file = inputRef.current?.files?.[0];
		if (!file) {
			setError('Choose a JPG, PNG, or WebP image first.');
			return;
		}
		if (file.size > MAX_SOURCE_BYTES) {
			setError('The original image must be 25 MB or smaller.');
			return;
		}
		if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
			setError('Choose a JPG, PNG, or WebP image.');
			return;
		}

		setBusy(true);
		setMessage('Preparing event cover…');
		try {
			const compressed = await compressImage(file);
			const form = new FormData();
			form.set('event_id', eventId);
			form.set('intent', 'upload');
			form.set('file', compressed);
			setMessage('Uploading event cover…');
			const response = await fetch('/api/admin/events/cover', { method: 'POST', body: form });
			const result = await response.json() as { error?: string; cleanupFailed?: boolean };
			if (!response.ok) throw new Error(result.error ?? 'The cover image could not be saved.');
			if (result.cleanupFailed) {
				const destination = new URL(window.location.href);
				destination.searchParams.set('cover-cleanup', 'failed');
				window.location.assign(destination.toString());
				return;
			}
			window.location.reload();
		} catch (reason) {
			setError(reason instanceof Error ? reason.message : 'The cover image could not be saved.');
			setMessage('');
		} finally {
			setBusy(false);
		}
	}

	return <section className="admin-event-cover-manager" aria-labelledby="event-cover-heading">
		<div className="admin-event-cover-heading">
			<div><p className="admin-dashboard-kicker">Event image</p><h3 id="event-cover-heading">Cover image <span>Optional</span></h3></div>
			<p>{status === 'published' ? 'A replacement cover appears publicly as soon as it uploads.' : 'Draft covers stay private until the event is published.'}</p>
		</div>
		{coverUrl
			? <img className="admin-event-cover-preview" src={coverUrl} alt={`Current cover image for ${title}`} width="1200" height="800" />
			: <div className="admin-event-cover-empty">No cover image selected</div>}
		<form className="admin-event-cover-upload" onSubmit={uploadCover}>
			<label htmlFor={`event-cover-${eventId}`}>{coverUrl ? 'Replace cover image' : 'Choose a cover image'} <span>JPG, PNG, or WebP · up to 25 MB before compression</span></label>
			<div><input ref={inputRef} id={`event-cover-${eventId}`} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} /><button className="admin-event-cover-button" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save cover image'}</button></div>
			{message && <p className="admin-photo-progress" role="status">{message}</p>}
			{error && <p className="admin-photo-error" role="alert">{error}</p>}
		</form>
		{coverUrl && <form action="/api/admin/events/cover" method="post" data-confirm-action="remove-cover" data-confirm-title="Remove this cover image?" data-confirm-description={`The cover image for "${title}" will be removed from the event.`} data-confirm-label="Remove cover">
			<input type="hidden" name="event_id" value={eventId} /><input type="hidden" name="intent" value="remove" />
			<button className="admin-event-cover-remove" type="submit">Remove cover image</button>
		</form>}
	</section>;
}
