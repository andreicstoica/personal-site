import { defineCollection, type SchemaContext } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { PROCESSES } from "./lib/packagingFilters";
import { packagingUploads } from "./lib/packagingLoader";
import { blobStore } from "./lib/packagingStore";

const pages = defineCollection({
	loader: glob({ base: "./src/content/pages", pattern: "**/*.{md,mdx}" }),
	schema: z.object({
		title: z.string(),
		description: z.string().optional(),
	}),
});

const bagSchema = ({ image }: SchemaContext) =>
	z
		.object({
			kind: z.enum(["coffee", "snack"]),
			/** The roaster, or the brand for a snack. */
			maker: z.string().min(1),
			name: z.string().min(1),
			/** Where the roaster is based. Unknown facts are left out. */
			roasterCountry: z.string().min(1).optional(),
			/** Where the beans grew. A blend can list several. */
			origins: z.array(z.string().min(1)).default([]),
			process: z.enum(PROCESSES).optional(),
			/** Only as printed on the label. */
			varietals: z.array(z.string().min(1)).default([]),
			note: z.string().optional(),
			photo: image(),
			/** Day it was added. Newest first, above the undated bags. */
			added: z.iso.date().optional(),
			/** Position in the original Notion archive, which has no dates. */
			archiveOrder: z.number().int().positive().optional(),
		})
		.refine((bag) => bag.added || bag.archiveOrder, {
			message: "Set `added` to the day this bag was added",
		});

/** One JSON file and one photo per bag, so adding one never edits another. */
const packaging = defineCollection({
	loader: glob({ base: "./src/content/packaging", pattern: "*.json" }),
	schema: bagSchema,
});

/** The same, sent from Cubby to /api/packaging. */
const uploadedPackaging = defineCollection({
	loader: packagingUploads(blobStore),
	schema: bagSchema,
});

export const collections = { pages, packaging, uploadedPackaging };
