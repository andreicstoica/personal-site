import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import {
	fileStem,
	listField,
	parseKnowledgeFile,
	textField,
} from "./knowledge";

const library = path.resolve("src/content/knowledge");

describe("knowledge files", () => {
	test("frontmatter reads plain text, JSON strings, and JSON lists", () => {
		const file = parseKnowledgeFile(`---
type: post
title: "Small Town America & 'Fear and Loathing': a trip"
resource: https://blog.andrei.bio/p/x
tags: ["travel", "books"]
---

Body text.
`);
		expect(textField(file, "type")).toBe("post");
		expect(textField(file, "title")).toBe(
			"Small Town America & 'Fear and Loathing': a trip",
		);
		expect(textField(file, "resource")).toBe("https://blog.andrei.bio/p/x");
		expect(listField(file, "tags")).toEqual(["travel", "books"]);
		expect(file.body).toBe("Body text.\n");
		expect(fileStem("../content/knowledge/notes/canon.md")).toBe("canon");
	});

	test.each([
		{ folder: "notes", type: "note" },
		{ folder: "posts", type: "post" },
		{ folder: "posts/archive", type: "post" },
	])("$folder contains $type files with titles", ({ folder, type }) => {
		const dir = path.join(library, folder);
		const files = readdirSync(dir).filter((name) => name.endsWith(".md"));
		expect(files.length).toBeGreaterThan(0);
		for (const name of files) {
			const file = parseKnowledgeFile(
				readFileSync(path.join(dir, name), "utf8"),
			);
			expect(textField(file, "type"), name).toBe(type);
			expect(textField(file, "title"), name).toBeTruthy();
			if (folder === "posts") {
				expect(textField(file, "resource"), name).toMatch(
					/^https:\/\/blog\.andrei\.bio\/p\/[^/]+$/,
				);
				const timestamp = textField(file, "timestamp");
				if (timestamp) expect(timestamp, name).toMatch(/^\d{4}-\d{2}-\d{2}$/);
			}
			if (folder === "posts/archive") {
				expect(textField(file, "resource"), name).toBeUndefined();
			}
		}
	});
});
