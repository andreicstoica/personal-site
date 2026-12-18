import { afterEach, describe, expect, test } from "bun:test";
import {
	CLOSED_LIGHTBOX,
	currentDragX,
	type DragState,
	endDrag,
	finishClosingLightbox,
	IDLE_DRAG,
	isDraggingX,
	isLightboxClosing,
	isLightboxFadingOut,
	type LightboxState,
	lightboxIndex,
	lightboxSlideFrom,
	moveDrag,
	openLightbox,
	setClosingFade,
	startClosingLightbox,
	startDrag,
	stepLightbox,
} from "./gallery/lightboxMachine";
import {
	beginChatLoad,
	beginSend,
	bumpChatGen,
	CLOSED_DRAWER,
	closeDrawer,
	type DrawerState,
	expandDrawer,
	failChatLoad,
	failSend,
	finishChatLoad,
	finishSend,
	IDLE_PAGE_FOLLOW,
	initialSendMachine,
	isChatLoadFailed,
	isChatStarting,
	isDrawerMinimized,
	isDrawerModal,
	isDrawerOpen,
	isOpeningPage,
	isOpeningTool,
	isPageCallPending,
	isWaitingFollow,
	loadedChat,
	minimizeDrawer,
	openDrawer,
	type PageFollowState,
	pendingChatLoad,
	type SendMachine,
	startOpeningPage,
	startWaitingFollow,
	toggleDrawer,
} from "./guide/guideMachines";
import {
	applyReloadRestore,
	beginScrollAnimation,
	finishScrollAnimation,
	handleIntent,
	handleScroll,
	initialScrollPhase,
	isHoldingScroll,
	jumpInstant,
	markFresh,
	type ScrollPhase,
	savedScrollOffset,
	shouldAutoFollow,
	startRestoring,
} from "./guide/scrollMachine";
import { modalFocus } from "./modalFocus";
import {
	currentReading,
	expireReadingIfStale,
	INITIAL_REVEAL,
	initialReadingState,
	isBannerRevealed,
	isReadingSettled,
	isReadingStale,
	markFramePainted,
	markRevealDeadline,
	type ReadingState,
	type RevealState,
	settleReading,
	startRefetch,
	tryReveal,
} from "./weather/bannerMachine";
import {
	type StoredReading,
	TIMES,
	timeFromClock,
	timeOfDay,
} from "./weather/scene";

const SEEDS = 300;
const STEPS = 60;
const SOLAR_DAY_HALF_MS = 12 * 60 * 60 * 1000;
const READING_MAX_AGE_MS = 30 * 60 * 1000;

function mulberry32(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function nextInt(rng: () => number, maxExclusive: number): number {
	return Math.floor(rng() * maxExclusive);
}

class FakeElement {
	inert = false;
	isConnected = false;
	parentElement: FakeElement | null = null;
	children: FakeElement[] = [];

	appendChild(child: FakeElement): void {
		if (child.parentElement) {
			child.parentElement.removeChild(child);
		}
		child.parentElement = this;
		child.isConnected = this.isConnected;
		this.children.push(child);
		propagateConnection(child, this.isConnected);
	}

	removeChild(child: FakeElement): void {
		const idx = this.children.indexOf(child);
		if (idx !== -1) this.children.splice(idx, 1);
		child.parentElement = null;
		propagateConnection(child, false);
	}

	closest(selector: string): FakeElement | null {
		if (selector !== "[inert]") return null;
		let current: FakeElement | null = this;
		while (current) {
			if (current.inert) return current;
			current = current.parentElement;
		}
		return null;
	}

	querySelectorAll(): FakeElement[] {
		return [];
	}

	contains(other: FakeElement | null): boolean {
		let current = other;
		while (current) {
			if (current === this) return true;
			current = current.parentElement;
		}
		return false;
	}

	focus(): void {}
}

function propagateConnection(node: FakeElement, connected: boolean): void {
	node.isConnected = connected;
	for (const child of node.children) {
		propagateConnection(child, connected);
	}
}

const origDocument = globalThis.document;
const origHTMLElement = globalThis.HTMLElement;
const origMutationObserver = globalThis.MutationObserver;

function restoreGlobals(): void {
	if (origDocument === undefined) {
		Reflect.deleteProperty(globalThis, "document");
	} else {
		globalThis.document = origDocument;
	}
	if (origHTMLElement === undefined) {
		Reflect.deleteProperty(globalThis, "HTMLElement");
	} else {
		globalThis.HTMLElement = origHTMLElement;
	}
	if (origMutationObserver === undefined) {
		Reflect.deleteProperty(globalThis, "MutationObserver");
	} else {
		globalThis.MutationObserver = origMutationObserver;
	}
}

afterEach(restoreGlobals);

describe("deterministic simulation tests", () => {
	test("modalFocus preserves external inert, isolates top modal, and disconnects observer", () => {
		const observers: Array<{ callback: () => void; active: boolean }> = [];
		const listeners = new Map<string, Set<unknown>>();
		const body = new FakeElement();
		body.isConnected = true;

		class FakeMutationObserver {
			record: { callback: () => void; active: boolean };
			constructor(callback: () => void) {
				this.record = { callback, active: false };
				observers.push(this.record);
			}
			observe(): void {
				this.record.active = true;
			}
			disconnect(): void {
				this.record.active = false;
			}
		}

		globalThis.HTMLElement = FakeElement as unknown as typeof HTMLElement;
		globalThis.MutationObserver =
			FakeMutationObserver as unknown as typeof MutationObserver;
		globalThis.document = {
			body,
			activeElement: body,
			addEventListener(type: string, fn: unknown) {
				const set = listeners.get(type) ?? new Set();
				set.add(fn);
				listeners.set(type, set);
			},
			removeEventListener(type: string, fn: unknown) {
				listeners.get(type)?.delete(fn);
			},
		} as unknown as Document;

		for (let seed = 1; seed <= SEEDS; seed += 1) {
			const rng = mulberry32(seed);
			body.children = [];

			const external = new FakeElement();
			external.inert = true;
			const plain = new FakeElement();
			const extra = new FakeElement();
			const m1 = new FakeElement();
			const m2 = new FakeElement();
			const m3 = new FakeElement();

			body.appendChild(external);
			body.appendChild(plain);
			body.appendChild(m1);
			body.appendChild(m2);
			body.appendChild(m3);

			const handles = [m1, m2, m3].map((node) =>
				modalFocus(node as unknown as HTMLElement, false),
			);
			const enabled = [false, false, false];
			const connected = [true, true, true];
			let extraMounted = false;

			for (let step = 0; step < STEPS; step += 1) {
				const action = nextInt(rng, 5);
				if (action < 3) {
					const idx = action;
					enabled[idx] = !enabled[idx];
					handles[idx]?.update(enabled[idx]);
				} else if (action === 3) {
					if (extraMounted) body.removeChild(extra);
					else body.appendChild(extra);
					extraMounted = !extraMounted;
					for (const obs of [...observers]) {
						if (obs.active) obs.callback();
					}
				} else {
					const idx = nextInt(rng, 3);
					const node = [m1, m2, m3][idx];
					if (node) {
						if (connected[idx]) body.removeChild(node);
						else body.appendChild(node);
						connected[idx] = !connected[idx];
						for (const obs of [...observers]) {
							if (obs.active) obs.callback();
						}
					}
				}

				expect(external.inert).toBe(true);
				const anyEnabled = enabled.some(Boolean);
				const activeObservers = observers.filter((o) => o.active).length;
				if (!anyEnabled) {
					expect(plain.inert).toBe(false);
					expect(m1.inert).toBe(false);
					expect(m2.inert).toBe(false);
					expect(m3.inert).toBe(false);
					expect(extra.inert).toBe(false);
					expect(activeObservers).toBe(0);
				} else {
					expect(activeObservers).toBe(1);
				}
			}

			for (const handle of handles) {
				handle.destroy();
			}
			expect(external.inert).toBe(true);
			expect(plain.inert).toBe(false);
			expect(extra.inert).toBe(false);
			expect(m1.inert).toBe(false);
			expect(m2.inert).toBe(false);
			expect(m3.inert).toBe(false);
			expect(observers.filter((o) => o.active).length).toBe(0);
			expect(listeners.get("keydown")?.size ?? 0).toBe(0);
		}
	});

	test("scrollMachine preserves restore hold, monotonic seq, and intent priority", () => {
		for (let seed = 1; seed <= SEEDS; seed += 1) {
			const rng = mulberry32(seed);
			let phase: ScrollPhase = initialScrollPhase();

			for (let step = 0; step < STEPS; step += 1) {
				const prev = phase;
				const action = nextInt(rng, 9);
				const liveTop = nextInt(rng, 500);
				const atBottom = rng() < 0.5;

				if (action === 0) {
					phase = startRestoring(phase, rng() < 0.5 ? null : nextInt(rng, 400));
				} else if (action === 1) {
					phase = markFresh(phase);
				} else if (action === 2) {
					phase = beginScrollAnimation(phase);
				} else if (action === 3) {
					phase = jumpInstant(phase);
				} else if (action === 4) {
					phase = finishScrollAnimation(phase);
					if (prev.kind === "animating") {
						expect(phase.kind).toBe("following");
					} else {
						expect(phase).toBe(prev);
					}
				} else if (action === 5) {
					const staleSeq = Math.max(0, prev.seq - 1);
					const next = applyReloadRestore(phase, staleSeq, atBottom);
					if (staleSeq !== prev.seq) expect(next).toBe(prev);
					phase = next;
				} else if (action === 6) {
					phase = applyReloadRestore(phase, prev.seq, atBottom);
					if (prev.kind === "restoring") {
						expect(phase.kind).toBe(atBottom ? "following" : "free");
					} else {
						expect(phase).toBe(prev);
					}
				} else if (action === 7) {
					phase = handleScroll(phase, atBottom);
					if (prev.kind === "restoring" || prev.kind === "animating") {
						expect(phase).toBe(prev);
					}
				} else {
					phase = handleIntent(phase);
					if (prev.kind === "restoring") expect(phase).toBe(prev);
					else expect(phase.kind).toBe("free");
				}

				expect(phase.seq).toBeGreaterThanOrEqual(prev.seq);
				if (phase.kind === "restoring") {
					expect(isHoldingScroll(phase)).toBe(true);
					expect(shouldAutoFollow(phase)).toBe(false);
					expect(savedScrollOffset(phase, liveTop)).toBe(phase.pendingOffset);
				} else {
					expect(isHoldingScroll(phase)).toBe(false);
					expect(savedScrollOffset(phase, liveTop)).toBe(liveTop);
					expect(shouldAutoFollow(phase)).toBe(phase.kind === "following");
				}
			}
		}
	});

	test("guideMachines prevent impossible drawer, follow, and send states", () => {
		for (let seed = 1; seed <= SEEDS; seed += 1) {
			const rng = mulberry32(seed);
			let drawer: DrawerState = CLOSED_DRAWER;
			let follow: PageFollowState = IDLE_PAGE_FOLLOW;
			let send: SendMachine<string> = initialSendMachine<string>();
			const fakePromiseA = Promise.resolve("a");
			const fakePromiseB = Promise.resolve("b");

			for (let step = 0; step < STEPS; step += 1) {
				const isPhone = rng() < 0.5;
				const prevDrawer = drawer;
				const dAction = nextInt(rng, 5);
				if (dAction === 0) drawer = openDrawer();
				else if (dAction === 1) drawer = closeDrawer();
				else if (dAction === 2) drawer = toggleDrawer(drawer);
				else if (dAction === 3) {
					drawer = minimizeDrawer(drawer, isPhone);
					if (!isPhone || prevDrawer.kind !== "open") {
						expect(drawer).toBe(prevDrawer);
					}
				} else {
					drawer = expandDrawer(drawer);
				}
				if (isDrawerMinimized(drawer)) expect(isDrawerOpen(drawer)).toBe(true);
				if (isDrawerModal(drawer, isPhone)) {
					expect(isPhone).toBe(true);
					expect(isDrawerOpen(drawer)).toBe(true);
					expect(isDrawerMinimized(drawer)).toBe(false);
				}

				const fAction = nextInt(rng, 3);
				if (fAction === 0) follow = IDLE_PAGE_FOLLOW;
				else if (fAction === 1) {
					follow = startWaitingFollow(`t-${nextInt(rng, 3)}`, () => {});
				} else {
					follow = startOpeningPage(`t-${nextInt(rng, 3)}`, send.gen, () => {});
				}
				expect(isWaitingFollow(follow) && isOpeningPage(follow)).toBe(false);
				if (follow.kind !== "idle") {
					expect(isPageCallPending(follow, follow.toolCallId)).toBe(true);
					expect(isPageCallPending(follow, "other")).toBe(false);
				}
				if (follow.kind === "opening") {
					expect(isOpeningTool(follow, follow.toolCallId, follow.gen)).toBe(
						true,
					);
					expect(isOpeningTool(follow, follow.toolCallId, follow.gen + 1)).toBe(
						false,
					);
				}

				const prevSend = send;
				const sAction = nextInt(rng, 8);
				if (sAction === 0) send = bumpChatGen(send);
				else if (sAction === 1) {
					const p = rng() < 0.5 ? fakePromiseA : fakePromiseB;
					send = beginChatLoad(send, p);
					if (
						prevSend.load.kind === "loading" ||
						prevSend.load.kind === "loaded"
					) {
						expect(send).toBe(prevSend);
					}
				} else if (sAction === 2) send = finishChatLoad(send, "chat");
				else if (sAction === 3) {
					const p = rng() < 0.5 ? fakePromiseA : fakePromiseB;
					send = failChatLoad(send, p);
					if (prevSend.load.kind !== "loading" || prevSend.load.promise !== p) {
						expect(send).toBe(prevSend);
					}
				} else if (sAction === 4) send = beginSend(send);
				else if (sAction === 5) {
					const staleGen = Math.max(0, send.gen - 1);
					send = failSend(send, staleGen);
					if (staleGen !== prevSend.gen || prevSend.send.kind !== "starting") {
						expect(send).toBe(prevSend);
					}
				} else if (sAction === 6) {
					const gen = rng() < 0.5 ? send.gen : Math.max(0, send.gen - 1);
					send = finishSend(send, gen);
					if (gen !== prevSend.gen || prevSend.send.kind !== "starting") {
						expect(send).toBe(prevSend);
					}
				} else {
					send = failSend(send, send.gen);
				}

				expect(send.gen).toBeGreaterThanOrEqual(prevSend.gen);
				expect(isChatStarting(send) && isChatLoadFailed(send)).toBe(false);
				expect(loadedChat(send) !== null).toBe(send.load.kind === "loaded");
				expect(pendingChatLoad(send) !== null).toBe(
					send.load.kind === "loading",
				);
			}
		}
	});

	test("lightboxMachine keeps index, fade, slide, and drag strictly coherent", () => {
		const count = 4;
		for (let seed = 1; seed <= SEEDS; seed += 1) {
			const rng = mulberry32(seed);
			let lightbox: LightboxState = CLOSED_LIGHTBOX;
			let drag: DragState = IDLE_DRAG;

			for (let step = 0; step < STEPS; step += 1) {
				const lAction = nextInt(rng, 5);
				const prevLightbox = lightbox;
				if (lAction === 0) {
					lightbox = openLightbox(lightbox, nextInt(rng, count + 2) - 1, count);
				} else if (lAction === 1) {
					const delta: 1 | -1 = rng() < 0.5 ? -1 : 1;
					lightbox = stepLightbox(lightbox, delta, count, rng() < 0.5);
					if (prevLightbox.kind !== "open") expect(lightbox).toBe(prevLightbox);
				} else if (lAction === 2) {
					lightbox = startClosingLightbox(lightbox);
				} else if (lAction === 3) {
					lightbox = setClosingFade(lightbox, rng() < 0.5);
				} else {
					lightbox = finishClosingLightbox();
				}

				const idx = lightboxIndex(lightbox);
				if (lightbox.kind === "closed") {
					expect(idx).toBeNull();
					expect(lightboxSlideFrom(lightbox)).toBeNull();
					expect(isLightboxFadingOut(lightbox)).toBe(false);
					expect(isLightboxClosing(lightbox)).toBe(false);
				} else {
					expect(idx).not.toBeNull();
					expect(idx as number).toBeGreaterThanOrEqual(0);
					expect(idx as number).toBeLessThan(count);
					expect(isLightboxClosing(lightbox)).toBe(lightbox.kind === "closing");
					if (lightbox.kind === "open") {
						expect(isLightboxFadingOut(lightbox)).toBe(false);
					}
				}

				const dAction = nextInt(rng, 3);
				const prevDrag = drag;
				const pointerId = nextInt(rng, 2);
				const atEdge = (dx: number) =>
					idx === null ||
					(dx > 0 && idx === 0) ||
					(dx < 0 && idx === count - 1);
				if (dAction === 0) {
					drag = startDrag(
						pointerId,
						nextInt(rng, 300),
						nextInt(rng, 300),
						step * 16,
					);
				} else if (dAction === 1) {
					const moved = moveDrag(
						drag,
						pointerId,
						nextInt(rng, 300),
						nextInt(rng, 300),
						(dx) => (atEdge(dx) ? dx / 4 : dx),
					);
					if (prevDrag.kind !== "idle" && prevDrag.id !== pointerId) {
						expect(moved.state).toBe(prevDrag);
					}
					drag = moved.state;
				} else {
					const committed = rng() < 0.5;
					const endX = nextInt(rng, 300);
					const ended = endDrag(
						drag,
						pointerId,
						endX,
						step * 16 + 100,
						committed,
						atEdge,
						60,
						0.11,
					);
					if (prevDrag.kind !== "idle" && prevDrag.id !== pointerId) {
						expect(ended.state).toBe(prevDrag);
					} else {
						expect(ended.state.kind).toBe("idle");
					}
					if (ended.delta !== 0) {
						expect(committed).toBe(true);
						expect(ended.wasHorizontal).toBe(true);
						expect(prevDrag.kind).toBe("locked-x");
					}
					drag = ended.state;
				}

				if (drag.kind !== "locked-x") {
					expect(isDraggingX(drag)).toBe(false);
					expect(currentDragX(drag)).toBe(0);
				} else {
					expect(isDraggingX(drag)).toBe(true);
				}
			}
		}
	});

	test("bannerMachine and timeOfDay enforce one-way reveal and solar staleness fallback", () => {
		const fallback: StoredReading = {
			weather: "clear",
			sunrise: null,
			sunset: null,
		};
		const validTimes = new Set<string>(TIMES);

		for (let seed = 1; seed <= SEEDS; seed += 1) {
			const rng = mulberry32(seed);
			const baseNow = Date.UTC(2026, 5, 1, 12, 0, 0);
			let clock = baseNow;
			let readingState: ReadingState = initialReadingState(
				rng() < 0.3 ? fallback : null,
				fallback,
				clock,
			);
			let revealState: RevealState = INITIAL_REVEAL;

			for (let step = 0; step < STEPS; step += 1) {
				const wasRevealed = isBannerRevealed(revealState);
				clock += nextInt(rng, 45 * 60 * 1000) - 5 * 60 * 1000;

				const rAction = nextInt(rng, 4);
				if (rAction === 0) {
					const before = currentReading(readingState);
					readingState = startRefetch(readingState);
					expect(currentReading(readingState)).toBe(before);
				} else if (rAction === 1) {
					const sunrise = clock - 4 * 60 * 60 * 1000;
					const sunset = clock + 6 * 60 * 60 * 1000;
					readingState = settleReading(
						{ weather: "rainy", sunrise, sunset },
						clock,
					);
				} else if (rAction === 2) {
					const wasStale = isReadingStale(
						readingState,
						clock,
						READING_MAX_AGE_MS,
					);
					readingState = expireReadingIfStale(
						readingState,
						clock,
						READING_MAX_AGE_MS,
					);
					if (wasStale) expect(isReadingSettled(readingState)).toBe(false);
				}

				const vAction = nextInt(rng, 3);
				if (vAction === 0) revealState = markFramePainted(revealState);
				else if (vAction === 1) revealState = markRevealDeadline(revealState);
				revealState = tryReveal(revealState, isReadingSettled(readingState));

				if (wasRevealed) expect(isBannerRevealed(revealState)).toBe(true);
				if (revealState.kind === "hidden" && !revealState.framePainted) {
					expect(isBannerRevealed(revealState)).toBe(false);
				}
				if (
					revealState.kind === "hidden" &&
					revealState.framePainted &&
					(isReadingSettled(readingState) || revealState.deadlineReached)
				) {
					throw new Error("Expected banner to reveal once painted and ready");
				}

				const reading = currentReading(readingState);
				const resolved = timeOfDay(clock, reading.sunrise, reading.sunset);
				expect(validTimes.has(resolved)).toBe(true);

				const staleShift = (nextInt(rng, 3) + 1) * (SOLAR_DAY_HALF_MS + 60_000);
				const staleSunrise = clock - staleShift - 3_600_000;
				const staleSunset = clock - staleShift;
				expect(timeOfDay(clock, staleSunrise, staleSunset)).toBe(
					timeFromClock(new Date(clock)),
				);
			}
		}
	});
});
