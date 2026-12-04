export type MediaVisibility = 'private' | 'public';

export interface MediaLocation {
	visibility: MediaVisibility;
	objectPath: string;
}

/** New paths include their bucket visibility; unprefixed paths are legacy public media. */
export function parseMediaPath(path: string): MediaLocation {
	const match = /^(private|public)\/(.+)$/.exec(path);
	return match
		? { visibility: match[1] as MediaVisibility, objectPath: match[2] }
		: { visibility: 'public', objectPath: path };
}

export function withMediaVisibility(visibility: MediaVisibility, objectPath: string): string {
	return `${visibility}/${objectPath}`;
}
