const MAX_OUTPUT_BYTES = 4.5 * 1024 * 1024;
const MAX_DIMENSION = 2000;

/** Resize and encode a selected photo as WebP within the site's upload limit. */
export async function compressImage(file: File): Promise<File> {
	const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
	try {
		const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
		const canvas = document.createElement('canvas');
		canvas.width = Math.max(1, Math.round(bitmap.width * scale));
		canvas.height = Math.max(1, Math.round(bitmap.height * scale));
		const context = canvas.getContext('2d');
		if (!context) throw new Error('Your browser could not prepare this image.');
		context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
		for (const quality of [0.82, 0.68, 0.52]) {
			const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
			if (!blob) throw new Error('Your browser could not compress this image.');
			if (blob.size <= MAX_OUTPUT_BYTES) {
				const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 48) || 'photo';
				return new File([blob], `${baseName}.webp`, { type: 'image/webp' });
			}
		}
		throw new Error('This image remains larger than 4.5 MB after compression. Choose a smaller image.');
	} finally {
		bitmap.close();
	}
}
