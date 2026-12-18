import { tick } from "svelte";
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
} from "./scrollMachine";

/** How much of the previous turn stays visible above a new question. */
export const PEEK = 40;
/** The thread's vertical padding (py-3), and how near the end of a reply
 *  counts as "at the live edge". */
const THREAD_PAD = 12;
const EDGE = 8;

type Host = {
	thread: () => HTMLElement | null;
	hasMessages: () => boolean;
	sending: () => boolean;
	/** Saves the thread; called after the reader's own scrolling settles. */
	persist: () => void;
	focusComposer: () => void;
};

function reducedMotion(): boolean {
	return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Where the guide's thread is scrolled, and whether it follows a streaming
 *  reply. The reader's own scroll decides, never the content. */
export class ThreadScroll {
	/** The end of the latest reply is out of view: show "Jump to latest". */
	latestHidden = $state(false);

	#phase: ScrollPhase = initialScrollPhase();
	#cancelAfterScroll: (() => void) | undefined;
	#persistTimer: ReturnType<typeof setTimeout> | undefined;
	#host: Host;

	constructor(host: Host) {
		this.#host = host;
	}

	/** A saved thread is coming back: do not follow until its place is. Following
	 *  from the top would scroll the thread before the restore and then fight it. */
	restoring(offset: number | null): void {
		this.#phase = startRestoring(this.#phase, offset);
	}

	/** No saved thread, so there is no place to wait for. */
	fresh(): void {
		this.#phase = markFresh(this.#phase);
	}

	/** The offset to save. While the reload restore is in flight, the saved one
	 *  stands; the still-zero scrollTop would forget where the reader was. */
	offset(): number | null {
		return savedScrollOffset(
			this.#phase,
			this.#host.thread()?.scrollTop ?? null,
		);
	}

	#latestBody(): HTMLElement | null {
		return (
			this.#host
				.thread()
				?.querySelector<HTMLElement>(
					"[data-turn]:last-of-type [data-turn-body]",
				) ?? null
		);
	}

	/** How far the bottom of the latest turn (reply, cards, follow-ups) sits
	 *  below what the thread shows; zero or less when it is in view. */
	#endOverflow(): number {
		const thread = this.#host.thread();
		const body = this.#latestBody();
		if (!thread || !body) return 0;
		const view = thread.getBoundingClientRect();
		return body.getBoundingClientRect().bottom - (view.bottom - THREAD_PAD);
	}

	#measureLatest(): void {
		this.latestHidden = this.#host.hasMessages() && this.#endOverflow() > EDGE;
	}

	/** Puts the last question near the top of the thread, with a little of
	 *  the turn before it still in view. */
	#anchorLastTurn(behavior: ScrollBehavior): void {
		const thread = this.#host.thread();
		const last = thread?.querySelector<HTMLElement>("[data-turn]:last-of-type");
		if (!thread || !last) return;
		thread.scrollTo({
			top: Math.max(0, last.offsetTop - PEEK),
			behavior: reducedMotion() ? "auto" : behavior,
		});
	}

	/** Runs once the thread's current scroll settles. */
	#afterScroll(run: () => void): void {
		this.#cancelAfterScroll?.();
		this.#cancelAfterScroll = undefined;
		const thread = this.#host.thread();
		if (!thread) {
			run();
			return;
		}
		let done = false;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const cleanup = () => {
			if (timer !== undefined) clearTimeout(timer);
			timer = undefined;
			thread.removeEventListener("scrollend", finish);
			if (this.#cancelAfterScroll === cancel) {
				this.#cancelAfterScroll = undefined;
			}
		};
		const finish = () => {
			if (done) return;
			done = true;
			cleanup();
			run();
		};
		const cancel = () => {
			if (done) return;
			done = true;
			cleanup();
		};
		this.#cancelAfterScroll = cancel;
		thread.addEventListener("scrollend", finish);
		timer = setTimeout(finish, 600);
	}

	/** A question was just sent: scroll it to the top, and follow its reply
	 *  once that scroll lands. */
	followNewQuestion(): void {
		this.#phase = markFresh(this.#phase);
		if (!this.#host.thread()) return;
		this.#phase = beginScrollAnimation(this.#phase);
		this.#anchorLastTurn("smooth");
		this.#afterScroll(() => {
			this.#phase = finishScrollAnimation(this.#phase);
			this.#measureLatest();
		});
	}

	/** At the bottom, keep following; scrolled away, stop. */
	onScroll = (): void => {
		this.#phase = handleScroll(this.#phase, this.#endOverflow() <= EDGE);
		this.#measureLatest();
		if (isHoldingScroll(this.#phase)) return;
		clearTimeout(this.#persistTimer);
		this.#persistTimer = setTimeout(() => this.#host.persist(), 200);
	};

	/** A click or key in the thread (opening the trace, say) is the reader
	 *  taking over: what they opened stays put, and the arrow offers the way
	 *  back down. */
	#onIntent = (): void => {
		this.#phase = handleIntent(this.#phase);
	};

	/** A selection in the thread is reading in progress: stop moving. */
	#onSelectionChange = (): void => {
		const selection = document.getSelection();
		if (
			selection?.isCollapsed === false &&
			selection.anchorNode &&
			this.#host.thread()?.contains(selection.anchorNode)
		) {
			this.#phase = handleIntent(this.#phase);
		}
	};

	/** The latest turn grows: a streaming reply, then cards and follow-ups. While
	 *  the reader follows, keep its bottom in view; tokens move instantly, the
	 *  later arrivals glide. Held through the reload restore, so that scroll
	 *  does not yank the thread to the end before the saved place is back. */
	#onLatestResize = (): void => {
		const thread = this.#host.thread();
		if (isHoldingScroll(this.#phase)) return;
		if (shouldAutoFollow(this.#phase) && thread) {
			const overflow = this.#endOverflow();
			if (overflow > 0) {
				thread.scrollTo({
					top: thread.scrollTop + overflow,
					behavior: this.#host.sending() || reducedMotion() ? "auto" : "smooth",
				});
			}
		}
		this.#measureLatest();
	};

	/** Back to the latest reply: the whole turn from its question when it fits,
	 *  else the bottom of the turn, follow-ups included. Following resumes. */
	jumpToLatest = (): void => {
		this.#phase = markFresh(this.#phase);
		const thread = this.#host.thread();
		const body = this.#latestBody();
		const turn = body?.parentElement;
		if (!thread || !body || !turn) return;
		// The pill unmounts on click; keep focus in the panel.
		this.#host.focusComposer();
		const fits =
			body.offsetHeight + PEEK <= thread.clientHeight - THREAD_PAD * 2;
		const instant = reducedMotion();
		this.#phase = instant
			? jumpInstant(this.#phase)
			: beginScrollAnimation(this.#phase);
		thread.scrollTo({
			top: fits
				? Math.max(0, turn.offsetTop - PEEK)
				: thread.scrollTop + this.#endOverflow(),
			behavior: instant ? "auto" : "smooth",
		});
		if (instant) {
			this.#measureLatest();
			return;
		}
		this.#afterScroll(() => {
			this.#phase = finishScrollAnimation(this.#phase);
			this.#measureLatest();
		});
	};

	/** Watches the latest turn's content and the thread's own size. Call it
	 *  from an effect that re-runs when a turn is added. */
	observe(): (() => void) | undefined {
		const thread = this.#host.thread();
		const body = this.#latestBody();
		if (!thread || !body) {
			this.latestHidden = false;
			return;
		}
		const observer = new ResizeObserver(this.#onLatestResize);
		observer.observe(body);
		observer.observe(thread);
		document.addEventListener("selectionchange", this.#onSelectionChange);
		return () => {
			observer.disconnect();
			document.removeEventListener("selectionchange", this.#onSelectionChange);
		};
	}

	/** Clicks and keys inside the thread hand control to the reader. */
	listen(): (() => void) | undefined {
		const thread = this.#host.thread();
		if (!thread) return;
		thread.addEventListener("pointerdown", this.#onIntent);
		thread.addEventListener("keydown", this.#onIntent);
		return () => {
			thread.removeEventListener("pointerdown", this.#onIntent);
			thread.removeEventListener("keydown", this.#onIntent);
		};
	}

	/** A reload puts the thread back where the reader left it. A thread saved
	 *  before scroll was stored shows the end of the latest reply, not the
	 *  question pinned to the top. */
	async placeAfterReload(): Promise<void> {
		const seq = this.#phase.seq;
		await tick();
		if (this.#phase.kind !== "restoring" || this.#phase.seq !== seq) return;
		requestAnimationFrame(() => {
			if (this.#phase.kind !== "restoring" || this.#phase.seq !== seq) return;
			const thread = this.#host.thread();
			if (!thread) {
				this.#phase = applyReloadRestore(this.#phase, seq, false);
				return;
			}
			if (this.#phase.pendingOffset !== null) {
				thread.scrollTop = this.#phase.pendingOffset;
			} else {
				const overflow = this.#endOverflow();
				if (overflow > 0) thread.scrollTop += overflow;
			}
			this.#phase = applyReloadRestore(
				this.#phase,
				seq,
				this.#endOverflow() <= EDGE,
			);
			this.#measureLatest();
		});
	}
}
