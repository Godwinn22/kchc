import { useEffect, useRef, useState } from 'react';
import type { PhotoRecord } from '../data/types';

interface Props {
	photos: PhotoRecord[];
}

export default function GalleryLightbox({ photos }: Props) {
	const [activeIndex, setActiveIndex] = useState<number | null>(null);
	const dialogRef = useRef<HTMLDivElement>(null);
	const openerRef = useRef<HTMLButtonElement | null>(null);
	const closeButtonRef = useRef<HTMLButtonElement>(null);
	const close = () => setActiveIndex(null);
	const previous = () => setActiveIndex((index) => index === null ? null : (index - 1 + photos.length) % photos.length);
	const next = () => setActiveIndex((index) => index === null ? null : (index + 1) % photos.length);

	useEffect(() => {
		if (activeIndex === null) {
			openerRef.current?.focus();
			return;
		}
		const previousOverflow = document.body.style.overflow;
		document.body.style.overflow = 'hidden';
		closeButtonRef.current?.focus();

		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') close();
			if (event.key === 'ArrowLeft') previous();
			if (event.key === 'ArrowRight') next();
			if (event.key === 'Tab') {
				const focusable = dialogRef.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])');
				if (!focusable?.length) return;
				const first = focusable[0];
				const last = focusable[focusable.length - 1];
				if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
				if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
			}
		};
		window.addEventListener('keydown', onKeyDown);
		return () => { window.removeEventListener('keydown', onKeyDown); document.body.style.overflow = previousOverflow; };
	}, [activeIndex, photos.length]);

	return <>
		<div className="photo-masonry">
			{photos.map((photo, index) => <button className="photo-tile" type="button" onClick={(event) => { openerRef.current = event.currentTarget; setActiveIndex(index); }} key={photo.id} aria-label={`Open image ${index + 1}: ${photo.alt_text}`}>
				<img src={photo.url} alt={photo.alt_text} loading="lazy" width="960" height="640" />
				<span>{photo.caption || 'View image'} <b aria-hidden="true">↗</b></span>
			</button>)}
		</div>
		{activeIndex !== null && <div className="lightbox" ref={dialogRef} role="dialog" aria-modal="true" aria-label={`Image ${activeIndex + 1} of ${photos.length}`}>
			<button className="lightbox__backdrop" type="button" onClick={close} aria-label="Close image viewer" />
			<div className="lightbox__content">
				<img src={photos[activeIndex].url} alt={photos[activeIndex].alt_text} width="1200" height="800" />
				{photos[activeIndex].caption && <p className="lightbox__caption">{photos[activeIndex].caption}</p>}
				<div className="lightbox__controls"><button type="button" onClick={previous} aria-label="Previous image">←</button><span>{activeIndex + 1} / {photos.length}</span><button type="button" onClick={next} aria-label="Next image">→</button><button ref={closeButtonRef} type="button" onClick={close}>Close</button></div>
			</div>
		</div>}
	</>;
}
