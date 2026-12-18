type Entry = { node: HTMLElement; trap: (event: KeyboardEvent) => void };

const active: Entry[] = [];
const owned = new Set<HTMLElement>();
let observer: MutationObserver | null = null;

function isLockedByModal(node: HTMLElement): boolean {
	let current: HTMLElement | null = node;
	while (current) {
		if (owned.has(current)) return true;
		if (current === document.body) break;
		current = current.parentElement;
	}
	return false;
}

function syncIsolation(): void {
	const top = active.at(-1)?.node;
	const wanted = new Set<HTMLElement>();
	if (top?.isConnected) {
		let child: HTMLElement = top;
		while (child.parentElement) {
			for (const sibling of child.parentElement.children) {
				if (sibling instanceof HTMLElement && sibling !== child) {
					wanted.add(sibling);
				}
			}
			if (child.parentElement === document.body) break;
			child = child.parentElement;
		}
	}

	for (const element of [...owned]) {
		if (!wanted.has(element) || !element.isConnected) {
			element.inert = false;
			owned.delete(element);
		}
	}

	for (const element of wanted) {
		if (!element.inert && !owned.has(element)) {
			element.inert = true;
			owned.add(element);
		}
	}

	if (
		active.length > 0 &&
		!observer &&
		typeof MutationObserver !== "undefined"
	) {
		observer = new MutationObserver(syncIsolation);
		observer.observe(document.body, { childList: true });
	} else if (active.length === 0 && observer) {
		observer.disconnect();
		observer = null;
	}
}

/** Isolate a modal while preserving inert state owned by other overlays. */
export function modalFocus(node: HTMLElement, enabled = true) {
	const trap = (event: KeyboardEvent) => {
		if (event.key !== "Tab" || node.closest("[inert]")) return;
		const items = [
			...node.querySelectorAll<HTMLElement>(
				"a[href], button, input, textarea, select, video[controls], [tabindex]",
			),
		].filter(
			(item) =>
				item.tabIndex >= 0 &&
				!item.matches(":disabled") &&
				!item.closest("[inert]") &&
				item.getClientRects().length > 0,
		);
		const first = items[0] ?? node;
		const last = items.at(-1) ?? node;
		const current = document.activeElement;
		if (
			!node.contains(current) ||
			current === node ||
			(event.shiftKey ? current === first : current === last)
		) {
			event.preventDefault();
			(event.shiftKey ? last : first).focus();
		}
	};

	const update = (activeFlag: boolean) => {
		const existing = active.findIndex((entry) => entry.node === node);
		if (existing !== -1) {
			const [removed] = active.splice(existing, 1);
			if (removed) document.removeEventListener("keydown", removed.trap);
		}
		if (activeFlag) {
			const entry: Entry = { node, trap };
			if (isLockedByModal(node)) active.unshift(entry);
			else active.push(entry);
			document.addEventListener("keydown", trap);
		}
		syncIsolation();
	};

	update(enabled);
	return { update, destroy: () => update(false) };
}
