import { assertNever } from "../assertNever";

/** Drawer visibility; `minimized` can only exist while open on a phone. */
export type DrawerState =
	| { kind: "closed" }
	| { kind: "open" }
	| { kind: "minimized" };

export const CLOSED_DRAWER: DrawerState = { kind: "closed" };
export const OPEN_DRAWER: DrawerState = { kind: "open" };
export const MINIMIZED_DRAWER: DrawerState = { kind: "minimized" };

export function openDrawer(): DrawerState {
	return OPEN_DRAWER;
}

export function closeDrawer(): DrawerState {
	return CLOSED_DRAWER;
}

export function toggleDrawer(state: DrawerState): DrawerState {
	switch (state.kind) {
		case "closed":
			return OPEN_DRAWER;
		case "open":
		case "minimized":
			return CLOSED_DRAWER;
		default:
			return assertNever(state);
	}
}

export function minimizeDrawer(
	state: DrawerState,
	isPhone: boolean,
): DrawerState {
	switch (state.kind) {
		case "open":
			return isPhone ? MINIMIZED_DRAWER : state;
		case "closed":
		case "minimized":
			return state;
		default:
			return assertNever(state);
	}
}

export function expandDrawer(state: DrawerState): DrawerState {
	switch (state.kind) {
		case "minimized":
			return OPEN_DRAWER;
		case "closed":
		case "open":
			return state;
		default:
			return assertNever(state);
	}
}

export function isDrawerOpen(state: DrawerState): boolean {
	switch (state.kind) {
		case "closed":
			return false;
		case "open":
		case "minimized":
			return true;
		default:
			return assertNever(state);
	}
}

export function isDrawerMinimized(state: DrawerState): boolean {
	switch (state.kind) {
		case "minimized":
			return true;
		case "closed":
		case "open":
			return false;
		default:
			return assertNever(state);
	}
}

export function isDrawerModal(state: DrawerState, isPhone: boolean): boolean {
	switch (state.kind) {
		case "open":
			return isPhone;
		case "closed":
		case "minimized":
			return false;
		default:
			return assertNever(state);
	}
}

/** At most one automatic follow timer or in-flight page navigation at once. */
export type PageFollowState =
	| { kind: "idle" }
	| { kind: "waiting"; toolCallId: string; cancel: () => void }
	| { kind: "opening"; toolCallId: string; gen: number; cancel: () => void };

export const IDLE_PAGE_FOLLOW: PageFollowState = { kind: "idle" };

export function startWaitingFollow(
	toolCallId: string,
	cancel: () => void,
): PageFollowState {
	return { kind: "waiting", toolCallId, cancel };
}

export function startOpeningPage(
	toolCallId: string,
	gen: number,
	cancel: () => void,
): PageFollowState {
	return { kind: "opening", toolCallId, gen, cancel };
}

export function pageFollowCleanup(state: PageFollowState): (() => void) | null {
	switch (state.kind) {
		case "idle":
			return null;
		case "waiting":
		case "opening":
			return state.cancel;
		default:
			return assertNever(state);
	}
}

export function isPageCallPending(
	state: PageFollowState,
	toolCallId: string,
): boolean {
	switch (state.kind) {
		case "idle":
			return false;
		case "waiting":
		case "opening":
			return state.toolCallId === toolCallId;
		default:
			return assertNever(state);
	}
}

export function isOpeningTool(
	state: PageFollowState,
	toolCallId: string,
	gen?: number,
): boolean {
	switch (state.kind) {
		case "opening":
			return (
				state.toolCallId === toolCallId &&
				(gen === undefined || state.gen === gen)
			);
		case "idle":
		case "waiting":
			return false;
		default:
			return assertNever(state);
	}
}

export function isWaitingFollow(state: PageFollowState): boolean {
	switch (state.kind) {
		case "waiting":
			return true;
		case "idle":
		case "opening":
			return false;
		default:
			return assertNever(state);
	}
}

export function isOpeningPage(state: PageFollowState): boolean {
	switch (state.kind) {
		case "opening":
			return true;
		case "idle":
		case "waiting":
			return false;
		default:
			return assertNever(state);
	}
}

/** Lazy SDK chunk load state. */
export type ChatLoadState<TChat> =
	| { kind: "idle" }
	| { kind: "loading"; promise: Promise<TChat> }
	| { kind: "loaded"; chat: TChat }
	| { kind: "failed" };

/** Per-send startup state; `failed` and `starting` are mutually exclusive. */
export type SendPhase =
	| { kind: "idle" }
	| { kind: "starting"; gen: number }
	| { kind: "failed" };

export type SendMachine<TChat> = {
	gen: number;
	load: ChatLoadState<TChat>;
	send: SendPhase;
};

export function initialSendMachine<TChat>(): SendMachine<TChat> {
	return { gen: 0, load: { kind: "idle" }, send: { kind: "idle" } };
}

export function bumpChatGen<TChat>(
	machine: SendMachine<TChat>,
): SendMachine<TChat> {
	return { ...machine, gen: machine.gen + 1, send: { kind: "idle" } };
}

export function beginChatLoad<TChat>(
	machine: SendMachine<TChat>,
	promise: Promise<TChat>,
): SendMachine<TChat> {
	switch (machine.load.kind) {
		case "loading":
		case "loaded":
			return machine;
		case "idle":
		case "failed":
			return { ...machine, load: { kind: "loading", promise } };
		default:
			return assertNever(machine.load);
	}
}

export function finishChatLoad<TChat>(
	machine: SendMachine<TChat>,
	chat: TChat,
): SendMachine<TChat> {
	return { ...machine, load: { kind: "loaded", chat } };
}

export function failChatLoad<TChat>(
	machine: SendMachine<TChat>,
	promise: Promise<TChat>,
): SendMachine<TChat> {
	if (machine.load.kind !== "loading" || machine.load.promise !== promise) {
		return machine;
	}
	return { ...machine, load: { kind: "failed" } };
}

export function beginSend<TChat>(
	machine: SendMachine<TChat>,
): SendMachine<TChat> {
	return { ...machine, send: { kind: "starting", gen: machine.gen } };
}

export function failSend<TChat>(
	machine: SendMachine<TChat>,
	gen: number,
): SendMachine<TChat> {
	if (machine.gen !== gen || machine.send.kind !== "starting") return machine;
	return { ...machine, send: { kind: "failed" } };
}

export function finishSend<TChat>(
	machine: SendMachine<TChat>,
	gen: number,
): SendMachine<TChat> {
	if (machine.gen !== gen || machine.send.kind !== "starting") return machine;
	return { ...machine, send: { kind: "idle" } };
}

export function loadedChat<TChat>(machine: SendMachine<TChat>): TChat | null {
	switch (machine.load.kind) {
		case "loaded":
			return machine.load.chat;
		case "idle":
		case "loading":
		case "failed":
			return null;
		default:
			return assertNever(machine.load);
	}
}

export function pendingChatLoad<TChat>(
	machine: SendMachine<TChat>,
): Promise<TChat> | null {
	switch (machine.load.kind) {
		case "loading":
			return machine.load.promise;
		case "idle":
		case "loaded":
		case "failed":
			return null;
		default:
			return assertNever(machine.load);
	}
}

export function isChatStarting<TChat>(machine: SendMachine<TChat>): boolean {
	switch (machine.send.kind) {
		case "starting":
			return true;
		case "idle":
		case "failed":
			return false;
		default:
			return assertNever(machine.send);
	}
}

export function isChatLoadFailed<TChat>(machine: SendMachine<TChat>): boolean {
	switch (machine.send.kind) {
		case "failed":
			return true;
		case "idle":
		case "starting":
			return false;
		default:
			return assertNever(machine.send);
	}
}
