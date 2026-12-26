export type StitchCorner =
	| "top-left"
	| "top-right"
	| "bottom-left"
	| "bottom-right";

export const EXPERIENCE_TYPES = [
	"personal",
	"work",
	"school",
	"other",
] as const;

export type ExperienceType = (typeof EXPERIENCE_TYPES)[number];

export function isExperienceType(value: string): value is ExperienceType {
	return (EXPERIENCE_TYPES as readonly string[]).includes(value);
}

export interface Project {
	id: string;
	title: string;
	description: string;
	technologies: string[];
	technicalDetails?: {
		keyFeatures: string[];
		challenges: string[];
		implementation: string[];
	};
	links: {
		demo?: string;
		github?: string;
	};
	images?: string[];
	video?: string;
}

export interface ProjectReference {
	projectId: string;
	displayText: string;
}

export type Experience = {
	type: ExperienceType;
	name: string;
	tags: string[];
	role: string;
	startDate: string;
	endDate?: string;
	description?: string;
	images?: string[];
	projects?: ProjectReference[];
};

export type GalleryVariant = "desktop" | "experience" | "grid";

export type GalleryCaption = {
	maker: string;
	name: string;
	note?: string;
	added?: { iso: string; label: string };
	/** Facts shown beside the photo in the lightbox. */
	details?: { label: string; value: string }[];
};

export type GalleryMedia =
	| {
			kind: "image";
			src: string;
			thumbnailSrc?: string;
			thumbnailSrcset?: string;
			alt: string;
			width?: number;
			height?: number;
			/** The corner that carries a cross-stitched colțar, if any. */
			stitch?: StitchCorner;
			caption?: GalleryCaption;
	  }
	| {
			kind: "video";
			src: string;
			/** A still of an early frame, so the tile is never blank while the
			 *  video loads or when the browser holds autoplay back. */
			poster: string;
			thumbnailPoster?: string;
			alt: string;
			/** Poster pixel size. Gives the tile its box before the video file loads. */
			width?: number;
			height?: number;
	  };
