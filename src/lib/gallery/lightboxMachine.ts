import { assertNever } from "../assertNever";

export type SlideDirection = "next" | "prev";

/** Lightbox modal state; `index`, `slideFrom`, and `fadingOut` only exist when open or closing. */
export type LightboxState =
	| { kind: "closed" }
	| { kind: "open"; index: number; slideFrom: SlideDirection | null }
	| {
			kind: "closing";
			index: number;
			slideFrom: SlideDirection | null;
			fadingOut: boolean;
	  };

export const CLOSED_LIGHTBOX: LightboxState = { kind: "closed" };

export function openLightbox(
	state: LightboxState,
	index: number,
	count: number,
): LightboxState {
	if (state.kind !== "closed" || index < 0 || index >= count) return state;
	return { kind: "open", index, slideFrom: null };
}

export function stepLightbox(
	state: LightboxState,
	delta: 1 | -1,
	count: number,
	instant: boolean,
): LightboxState {
	switch (state.kind) {
		case "open": {
			const next = state.index + delta;
			if (next < 0 || next >= count) return state;
			return {
				kind: "open",
				index: next,
				slideFrom: instant ? null : delta > 0 ? "next" : "prev",
			};
		}
		case "closed":
		case "closing":
			return state;
		default:
			return assertNever(state);
	}
}

export function startClosingLightbox(state: LightboxState): LightboxState {
	switch (state.kind) {
		case "open":
			return {
				kind: "closing",
				index: state.index,
				slideFrom: state.slideFrom,
				fadingOut: false,
			};
		case "closed":
		case "closing":
			return state;
		default:
			return assertNever(state);
	}
}

export function setClosingFade(
	state: LightboxState,
	fadingOut: boolean,
): LightboxState {
	switch (state.kind) {
		case "closing":
			return { ...state, fadingOut };
		case "closed":
		case "open":
			return state;
		default:
			return assertNever(state);
	}
}

export function finishClosingLightbox(): LightboxState {
	return CLOSED_LIGHTBOX;
}

export function lightboxIndex(state: LightboxState): number | null {
	switch (state.kind) {
		case "closed":
			return null;
		case "open":
		case "closing":
			return state.index;
		default:
			return assertNever(state);
	}
}

export function lightboxSlideFrom(state: LightboxState): SlideDirection | null {
	switch (state.kind) {
		case "closed":
			return null;
		case "open":
		case "closing":
			return state.slideFrom;
		default:
			return assertNever(state);
	}
}

export function isLightboxFadingOut(state: LightboxState): boolean {
	switch (state.kind) {
		case "closing":
			return state.fadingOut;
		case "closed":
		case "open":
			return false;
		default:
			return assertNever(state);
	}
}

export function isLightboxClosing(state: LightboxState): boolean {
	switch (state.kind) {
		case "closing":
			return true;
		case "closed":
		case "open":
			return false;
		default:
			return assertNever(state);
	}
}

/** Carousel pointer drag state; `dragX` only exists while locked horizontally. */
export type DragState =
	| { kind: "idle" }
	| {
			kind: "pending";
			id: number;
			startX: number;
			startY: number;
			startTime: number;
	  }
	| {
			kind: "locked-x";
			id: number;
			startX: number;
			startTime: number;
			dragX: number;
	  }
	| { kind: "locked-y"; id: number };

export const IDLE_DRAG: DragState = { kind: "idle" };

const AXIS_LOCK_PX = 8;
const VELOCITY_MIN_PX = 20;

export function startDrag(
	id: number,
	startX: number,
	startY: number,
	startTime: number,
): DragState {
	return { kind: "pending", id, startX, startY, startTime };
}

export function moveDrag(
	state: DragState,
	id: number,
	x: number,
	y: number,
	resist: (dx: number) => number,
): { state: DragState; lockedXNow: boolean } {
	switch (state.kind) {
		case "idle":
		case "locked-y":
			return { state, lockedXNow: false };
		case "pending": {
			if (state.id !== id) return { state, lockedXNow: false };
			const dx = x - state.startX;
			const dy = y - state.startY;
			if (Math.abs(dx) > AXIS_LOCK_PX && Math.abs(dx) > Math.abs(dy)) {
				return {
					state: {
						kind: "locked-x",
						id,
						startX: state.startX,
						startTime: state.startTime,
						dragX: resist(dx),
					},
					lockedXNow: true,
				};
			}
			if (Math.abs(dy) > AXIS_LOCK_PX) {
				return { state: { kind: "locked-y", id }, lockedXNow: false };
			}
			return { state, lockedXNow: false };
		}
		case "locked-x": {
			if (state.id !== id) return { state, lockedXNow: false };
			const dx = x - state.startX;
			return { state: { ...state, dragX: resist(dx) }, lockedXNow: false };
		}
		default:
			return assertNever(state);
	}
}

export function endDrag(
	state: DragState,
	id: number,
	x: number,
	now: number,
	committedPointerUp: boolean,
	atEdge: (dx: number) => boolean,
	commitPx: number,
	commitVelocity: number,
): { state: DragState; wasHorizontal: boolean; delta: -1 | 0 | 1 } {
	switch (state.kind) {
		case "idle":
			return { state, wasHorizontal: false, delta: 0 };
		case "pending":
		case "locked-y":
			if (state.id !== id) return { state, wasHorizontal: false, delta: 0 };
			return { state: IDLE_DRAG, wasHorizontal: false, delta: 0 };
		case "locked-x": {
			if (state.id !== id) return { state, wasHorizontal: false, delta: 0 };
			const dx = x - state.startX;
			const velocity = Math.abs(dx) / Math.max(1, now - state.startTime);
			const shouldCommit =
				committedPointerUp &&
				!atEdge(dx) &&
				(Math.abs(dx) > commitPx ||
					(Math.abs(dx) > VELOCITY_MIN_PX && velocity > commitVelocity));
			return {
				state: IDLE_DRAG,
				wasHorizontal: true,
				delta: shouldCommit ? (dx < 0 ? 1 : -1) : 0,
			};
		}
		default:
			return assertNever(state);
	}
}

export function isDraggingX(state: DragState): boolean {
	switch (state.kind) {
		case "locked-x":
			return true;
		case "idle":
		case "pending":
		case "locked-y":
			return false;
		default:
			return assertNever(state);
	}
}

export function currentDragX(state: DragState): number {
	switch (state.kind) {
		case "locked-x":
			return state.dragX;
		case "idle":
		case "pending":
		case "locked-y":
			return 0;
		default:
			return assertNever(state);
	}
}
