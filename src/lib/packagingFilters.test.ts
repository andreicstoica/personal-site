import { describe, expect, test } from "bun:test";
import {
	ANY_BAG,
	type BagFacts,
	facetOptions,
	matches,
} from "./packagingFilters";

const washedColombian: BagFacts = {
	roaster: ["Pilot"],
	roasterCountry: ["Canada"],
	origin: ["Colombia"],
	process: ["washed"],
};
const blend: BagFacts = {
	roaster: ["Square Mile"],
	roasterCountry: ["United Kingdom"],
	origin: ["Brazil", "Colombia"],
	process: [],
};
const bags = [washedColombian, blend];

describe("packaging filters", () => {
	test("a blend matches each of its origins", () => {
		expect(matches(blend, { ...ANY_BAG, origin: "Brazil" })).toBe(true);
		expect(matches(blend, { ...ANY_BAG, origin: "Colombia" })).toBe(true);
	});

	test("picks combine, and an unknown fact never matches a pick", () => {
		const washed = { ...ANY_BAG, origin: "Colombia", process: "washed" };
		expect(matches(washedColombian, washed)).toBe(true);
		expect(matches(blend, washed)).toBe(false);
	});

	test("options follow the other picks but not their own", () => {
		const picked = { ...ANY_BAG, roaster: "Pilot" };
		expect(facetOptions(bags, picked, "origin")).toEqual([
			{ value: "Colombia", count: 1 },
		]);
		expect(
			facetOptions(bags, picked, "roaster").map(({ value }) => value),
		).toEqual(["Pilot", "Square Mile"]);
	});
});
