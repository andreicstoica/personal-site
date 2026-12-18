import { assertNever } from "../assertNever";
import type { StoredReading } from "./scene";

/** Live weather fetch state; `fetchedAt` only exists once a reading settled. */
export type ReadingState =
	| { kind: "fetching"; reading: StoredReading }
	| { kind: "settled"; reading: StoredReading; fetchedAt: number };

export function initialReadingState(
	cached: StoredReading | null,
	fallback: StoredReading,
	now: number,
): ReadingState {
	if (cached) return { kind: "settled", reading: cached, fetchedAt: now };
	return { kind: "fetching", reading: fallback };
}

export function startRefetch(state: ReadingState): ReadingState {
	switch (state.kind) {
		case "fetching":
			return state;
		case "settled":
			return { kind: "fetching", reading: state.reading };
		default:
			return assertNever(state);
	}
}

export function settleReading(
	reading: StoredReading,
	fetchedAt: number,
): ReadingState {
	return { kind: "settled", reading, fetchedAt };
}

export function isReadingStale(
	state: ReadingState,
	now: number,
	maxAgeMs: number,
): boolean {
	switch (state.kind) {
		case "fetching":
			return false;
		case "settled":
			return now - state.fetchedAt > maxAgeMs || state.fetchedAt > now;
		default:
			return assertNever(state);
	}
}

export function expireReadingIfStale(
	state: ReadingState,
	now: number,
	maxAgeMs: number,
): ReadingState {
	return isReadingStale(state, now, maxAgeMs) ? startRefetch(state) : state;
}

export function currentReading(state: ReadingState): StoredReading {
	switch (state.kind) {
		case "fetching":
		case "settled":
			return state.reading;
		default:
			return assertNever(state);
	}
}

export function isReadingSettled(state: ReadingState): boolean {
	switch (state.kind) {
		case "settled":
			return true;
		case "fetching":
			return false;
		default:
			return assertNever(state);
	}
}

/** One-way reveal latch: once revealed, the banner never hides again. */
export type RevealState =
	| { kind: "hidden"; framePainted: boolean; deadlineReached: boolean }
	| { kind: "revealed" };

export const INITIAL_REVEAL: RevealState = {
	kind: "hidden",
	framePainted: false,
	deadlineReached: false,
};

export function markFramePainted(state: RevealState): RevealState {
	switch (state.kind) {
		case "revealed":
			return state;
		case "hidden":
			return state.framePainted ? state : { ...state, framePainted: true };
		default:
			return assertNever(state);
	}
}

export function markRevealDeadline(state: RevealState): RevealState {
	switch (state.kind) {
		case "revealed":
			return state;
		case "hidden":
			return state.deadlineReached
				? state
				: { ...state, deadlineReached: true };
		default:
			return assertNever(state);
	}
}

export function tryReveal(
	state: RevealState,
	readingSettled: boolean,
): RevealState {
	switch (state.kind) {
		case "revealed":
			return state;
		case "hidden":
			return state.framePainted && (readingSettled || state.deadlineReached)
				? { kind: "revealed" }
				: state;
		default:
			return assertNever(state);
	}
}

export function isBannerRevealed(state: RevealState): boolean {
	switch (state.kind) {
		case "revealed":
			return true;
		case "hidden":
			return false;
		default:
			return assertNever(state);
	}
}
