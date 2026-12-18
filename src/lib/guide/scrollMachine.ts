import { assertNever } from "../assertNever";

/**
 * Explicit lifecycle for thread scrolling in the floating guide.
 *
 * - `restoring`: a saved thread is waiting for its scroll position; resize and
 *   scroll events must not overwrite the saved offset or yank to the bottom.
 * - `animating`: a send or "Jump to latest" smooth scroll is running.
 * - `following`: the reader is at the live edge, so new output stays in view.
 * - `free`: the reader scrolled away or interacted with the thread.
 */
export type ScrollPhase =
	| { kind: "restoring"; seq: number; pendingOffset: number | null }
	| { kind: "animating"; seq: number }
	| { kind: "following"; seq: number }
	| { kind: "free"; seq: number };

export function initialScrollPhase(): ScrollPhase {
	return { kind: "restoring", seq: 0, pendingOffset: null };
}

export function startRestoring(
	phase: ScrollPhase,
	offset: number | null,
): ScrollPhase {
	return { kind: "restoring", seq: phase.seq + 1, pendingOffset: offset };
}

export function markFresh(phase: ScrollPhase): ScrollPhase {
	switch (phase.kind) {
		case "restoring":
			return { kind: "following", seq: phase.seq + 1 };
		case "animating":
		case "following":
		case "free":
			return { ...phase, seq: phase.seq + 1 };
		default:
			return assertNever(phase);
	}
}

export function beginScrollAnimation(phase: ScrollPhase): ScrollPhase {
	return { kind: "animating", seq: phase.seq + 1 };
}

export function jumpInstant(phase: ScrollPhase): ScrollPhase {
	return { kind: "following", seq: phase.seq + 1 };
}

export function finishScrollAnimation(phase: ScrollPhase): ScrollPhase {
	switch (phase.kind) {
		case "animating":
			return { kind: "following", seq: phase.seq };
		case "restoring":
		case "following":
		case "free":
			return phase;
		default:
			return assertNever(phase);
	}
}

export function applyReloadRestore(
	phase: ScrollPhase,
	seq: number,
	atBottom: boolean,
): ScrollPhase {
	if (phase.kind !== "restoring" || phase.seq !== seq) return phase;
	return { kind: atBottom ? "following" : "free", seq: phase.seq };
}

export function handleScroll(
	phase: ScrollPhase,
	atBottom: boolean,
): ScrollPhase {
	switch (phase.kind) {
		case "restoring":
		case "animating":
			return phase;
		case "following":
		case "free":
			return { kind: atBottom ? "following" : "free", seq: phase.seq };
		default:
			return assertNever(phase);
	}
}

export function handleIntent(phase: ScrollPhase): ScrollPhase {
	switch (phase.kind) {
		case "restoring":
		case "free":
			return phase;
		case "following":
		case "animating":
			return { kind: "free", seq: phase.seq };
		default:
			return assertNever(phase);
	}
}

export function shouldAutoFollow(phase: ScrollPhase): boolean {
	switch (phase.kind) {
		case "following":
			return true;
		case "restoring":
		case "animating":
		case "free":
			return false;
		default:
			return assertNever(phase);
	}
}

export function isHoldingScroll(phase: ScrollPhase): boolean {
	switch (phase.kind) {
		case "restoring":
			return true;
		case "animating":
		case "following":
		case "free":
			return false;
		default:
			return assertNever(phase);
	}
}

export function savedScrollOffset(
	phase: ScrollPhase,
	liveScrollTop: number | null,
): number | null {
	switch (phase.kind) {
		case "restoring":
			return phase.pendingOffset;
		case "animating":
		case "following":
		case "free":
			return liveScrollTop;
		default:
			return assertNever(phase);
	}
}
