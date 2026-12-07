// One spacing scale for the rules: Tailwind's 4px step, and the lengths it can
// compare against (`18px`, `1.5rem`, a bare step number).

/** Tailwind's spacing step, in px. */
export const SPACING_PX = 4;

/**
 * `16px` / `1.5rem` to px. Percentages, keywords and `var(...)` have no size.
 * @param {string} value
 * @returns {number | null}
 */
export function lengthToPx(value) {
	const match = /^\s*(-?\d*\.?\d+)(px|rem)\s*$/.exec(value);
	if (!match) {
		return null;
	}
	const size = Number(match[1]);
	return match[2] === 'rem' ? size * 16 : size;
}

/**
 * A spacing value to px: `4` is one step (16px), `px` is 1px, `[18px]` is 18px.
 * @param {string} value
 * @returns {number | null}
 */
export function spacingToPx(value) {
	if (value === 'px') {
		return 1;
	}
	if (value.startsWith('[')) {
		return lengthToPx(value.slice(1, -1));
	}
	if (!/^\d*\.?\d+$/.test(value)) {
		return null;
	}
	return Number(value) * SPACING_PX;
}
