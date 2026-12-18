import { tick } from "svelte";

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

	/** The reader is at the live edge, so a streaming reply keeps its end in
	 *  view. Not reactive: only the scroll and resize handlers read it. */
	#following = true;
	/** False while a send's own scroll to the new question runs, so following
	 *  does not fight it. */
	#settled = true;
	/** True until a reloaded thread has its scroll place back. */
	#holdScroll = true;
	/** Scroll offset from the last session, applied once the thread is laid out. */
	#pending: number | null = null;
	#reloadSeq = 0;
	#cancelAfterScroll: (() => void) | undefined;
	#persistTimer: ReturnType<typeof setTimeout> | undefined;
	#host: Host;

	constructor(host: Host) {
		this.#host = host;
	}

	#cancelReload(): void {
		this.#reloadSeq += 1;
		this.#pending = null;
		this.#holdScroll = false;
	}

	/** A saved thread is coming back: do not follow until its place is. Following
	 *  from the top would scroll the thread before the restore and then fight it. */
	restoring(offset: number | null): void {
		this.#reloadSeq += 1;
		this.#pending = offset;
		this.#following = false;
		this.#holdScroll = true;
	}

	/** No saved thread, so there is no place to wait for. */
	fresh(): void {
		this.#cancelReload();
	}

	/** The offset to save. While the reload restore is in flight, the saved one
	 *  stands; the still-zero scrollTop would forget where the reader was. */
	offset(): number | null {
		return this.#holdScroll
			? this.#pending
			: (this.#host.thread()?.scrollTop ?? null);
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
		this.#cancelReload();
		if (!this.#host.thread()) return;
		this.#settled = false;
		this.#following = true;
		this.#anchorLastTurn("smooth");
		this.#afterScroll(() => {
			this.#settled = true;
			this.#measureLatest();
		});
	}

	/** At the bottom, keep following; scrolled away, stop. */
	onScroll = (): void => {
		if (this.#settled) this.#following = this.#endOverflow() <= EDGE;
		this.#measureLatest();
		if (this.#holdScroll) return;
		clearTimeout(this.#persistTimer);
		this.#persistTimer = setTimeout(() => this.#host.persist(), 200);
	};

	/** A click or key in the thread (opening the trace, say) is the reader
	 *  taking over: what they opened stays put, and the arrow offers the way
	 *  back down. */
	#onIntent = (): void => {
		this.#following = false;
	};

	/** A selection in the thread is reading in progress: stop moving. */
	#onSelectionChange = (): void => {
		const selection = document.getSelection();
		if (
			selection?.isCollapsed === false &&
			selection.anchorNode &&
			this.#host.thread()?.contains(selection.anchorNode)
		) {
			this.#following = false;
		}
	};

	/** The latest turn grows: a streaming reply, then cards and follow-ups. While
	 *  the reader follows, keep its bottom in view; tokens move instantly, the
	 *  later arrivals glide. Held through the reload restore, so that scroll
	 *  does not yank the thread to the end before the saved place is back. */
	#onLatestResize = (): void => {
		const thread = this.#host.thread();
		if (this.#holdScroll) return;
		if (this.#settled && this.#following && thread) {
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
		this.#cancelReload();
		const thread = this.#host.thread();
		const body = this.#latestBody();
		const turn = body?.parentElement;
		if (!thread || !body || !turn) return;
		// The pill unmounts on click; keep focus in the panel.
		this.#host.focusComposer();
		this.#following = true;
		const fits =
			body.offsetHeight + PEEK <= thread.clientHeight - THREAD_PAD * 2;
		const instant = reducedMotion();
		if (!instant) this.#settled = false;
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
			this.#settled = true;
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
		const seq = this.#reloadSeq;
		await tick();
		if (seq !== this.#reloadSeq) return;
		requestAnimationFrame(() => {
			if (seq !== this.#reloadSeq) return;
			const thread = this.#host.thread();
			if (!thread) {
				this.#holdScroll = false;
				return;
			}
			if (this.#pending !== null) thread.scrollTop = this.#pending;
			else {
				const overflow = this.#endOverflow();
				if (overflow > 0) thread.scrollTop += overflow;
			}
			this.#following = this.#endOverflow() <= EDGE;
			this.#holdScroll = false;
			this.#measureLatest();
		});
	}
}
