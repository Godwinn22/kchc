import { useEffect, useState } from 'react';
import type { PhotoRecord } from '../data/types';

interface Props {
	photos: PhotoRecord[];
}

export default function GalleryLightbox({ photos }: Props) {
	const [activeIndex, setActiveIndex] = useState<number | null>(null);
	const close = () => setActiveIndex(null);
	const previous = () => setActiveIndex((index) => index === null ? null : (index - 1 + photos.length) % photos.length);
	const next = () => setActiveIndex((index) => index === null ? null : (index + 1) % photos.length);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (activeIndex === null) return;
			if (event.key === 'Escape') close();
			if (event.key === 'ArrowLeft') previous();
			if (event.key === 'ArrowRight') next();
		};
		window.addEventListener('keydown', onKeyDown);
		return () => window.removeEventListener('keydown', onKeyDown);
	}, [activeIndex, photos.length]);

	return <>
		<div className="photo-masonry">
			{photos.map((photo, index) => <button className="photo-tile" type="button" onClick={() => setActiveIndex(index)} key={photo.id} aria-label={`Open image ${index + 1}: ${photo.alt_text}`}>
				<img src={photo.url} alt={photo.alt_text} loading="lazy" width="960" height="640" />
				<span>View image <b aria-hidden="true">↗</b></span>
			</button>)}
		</div>
		{activeIndex !== null && <div className="lightbox" role="dialog" aria-modal="true" aria-label={`Image ${activeIndex + 1} of ${photos.length}`}>
			<button className="lightbox__backdrop" type="button" onClick={close} aria-label="Close image viewer" />
			<div className="lightbox__content">
				<img src={photos[activeIndex].url} alt={photos[activeIndex].alt_text} width="1200" height="800" />
				<div className="lightbox__controls"><button type="button" onClick={previous} aria-label="Previous image">←</button><span>{activeIndex + 1} / {photos.length}</span><button type="button" onClick={next} aria-label="Next image">→</button><button type="button" onClick={close}>Close</button></div>
			</div>
		</div>}
	</>;
}
