/** `experimental` covers anaerobic, co-fermented and other special lots. */
export const PROCESSES = [
	"washed",
	"natural",
	"honey",
	"experimental",
] as const;

/** The process filter for what a label says. Special lots are often also
 *  washed or natural, so they are checked first. */
export function processFrom(
	label: string | undefined,
): (typeof PROCESSES)[number] | undefined {
	if (!label) return undefined;
	const text = label.toLowerCase();
	if (
		/anaerobic|ferment|carbonic|maceration|thermal|infused|experimental|lactic|koji|yeast/.test(
			text,
		)
	)
		return "experimental";
	if (/honey|pulped natural|semi-?\s?washed/.test(text)) return "honey";
	if (/\bunwashed\b|\bnatural\b|\bdry process/.test(text)) return "natural";
	if (/\bwashed\b|\bwet process/.test(text)) return "washed";
	return undefined;
}

const ROASTER_NAMES: Record<string, string> = {
	"valor coffee": "Valor",
	"proud mary coffee roasters": "Proud Mary",
};

/** The short name for roasters whose labels print a longer one. */
export function roasterName(name: string): string {
	const key = name.trim().toLowerCase().replace(/\s+/g, " ");
	return ROASTER_NAMES[key] ?? name.trim();
}

export const FACETS = [
	{ key: "roaster", label: "Roaster", any: "Any roaster" },
	{
		key: "roasterCountry",
		label: "Roaster country",
		any: "Roasted in",
	},
	{ key: "origin", label: "Origin", any: "Grown in" },
	{ key: "process", label: "Process", any: "Any process" },
] as const;

export type FacetKey = (typeof FACETS)[number]["key"];

/** Every value a bag has per facet. Unknown is an empty list. */
export type BagFacts = Record<FacetKey, readonly string[]>;

/** The picked value per facet. An empty string means any. */
export type Selection = Record<FacetKey, string>;

export const ANY_BAG: Selection = {
	roaster: "",
	roasterCountry: "",
	origin: "",
	process: "",
};

export function matches(facts: BagFacts, selection: Selection): boolean {
	return FACETS.every(
		({ key }) => !selection[key] || facts[key].includes(selection[key]),
	);
}

/** The values one facet can switch to under the other picks, with counts, so
 *  no option leads to an empty page. */
export function facetOptions(
	bags: readonly BagFacts[],
	selection: Selection,
	key: FacetKey,
): { value: string; count: number }[] {
	const others = { ...selection, [key]: "" };
	const counts = new Map<string, number>();
	for (const facts of bags) {
		if (!matches(facts, others)) continue;
		for (const value of facts[key])
			counts.set(value, (counts.get(value) ?? 0) + 1);
	}
	return [...counts]
		.map(([value, count]) => ({ value, count }))
		.toSorted((a, b) => a.value.localeCompare(b.value));
}
