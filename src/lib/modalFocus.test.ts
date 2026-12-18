import { afterEach, describe, expect, test } from "bun:test";
import { modalFocus } from "./modalFocus";

class StubElement {
	inert = false;
	isConnected = true;
	parentElement: StubElement | null = null;
	children: StubElement[] = [];

	appendChild(child: StubElement): StubElement {
		child.parentElement = this;
		child.isConnected = this.isConnected;
		this.children.push(child);
		return child;
	}

	removeChild(child: StubElement): void {
		this.children = this.children.filter((item) => item !== child);
		child.parentElement = null;
		child.isConnected = false;
	}
}

const origDocument = globalThis.document;
const origHTMLElement = globalThis.HTMLElement;
const origMutationObserver = globalThis.MutationObserver;

const cleanups: Array<() => void> = [];

afterEach(() => {
	while (cleanups.length > 0) {
		cleanups.pop()?.();
	}
	globalThis.document = origDocument;
	globalThis.HTMLElement = origHTMLElement;
	globalThis.MutationObserver = origMutationObserver;
});

describe("modalFocus", () => {
	test("stacked modals keep the active overlay interactive and hand off cleanly", () => {
		const body = new StubElement();
		const layoutGrid = body.appendChild(new StubElement());
		const guideDock = body.appendChild(new StubElement());
		const guidePanel = guideDock.appendChild(new StubElement());
		const guideLaunch = guideDock.appendChild(new StubElement());
		const lightbox = new StubElement();

		let activeObservers = 0;
		class StubObserver {
			observe(): void {
				activeObservers += 1;
			}
			disconnect(): void {
				activeObservers -= 1;
			}
		}

		globalThis.HTMLElement = StubElement as unknown as typeof HTMLElement;
		globalThis.MutationObserver =
			StubObserver as unknown as typeof MutationObserver;
		globalThis.document = {
			body,
			addEventListener: () => {},
			removeEventListener: () => {},
		} as unknown as Document;

		// 1. Desktop: guide drawer opens with launcher inert; guidePanel modalFocus disabled.
		guideLaunch.inert = true;
		const guide = modalFocus(guidePanel as unknown as HTMLElement, false);
		cleanups.push(() => guide.destroy());
		expect(layoutGrid.inert).toBe(false);
		expect(guideDock.inert).toBe(false);

		// 2. Lightbox opens and portals to body.
		body.appendChild(lightbox);
		const gallery = modalFocus(lightbox as unknown as HTMLElement, true);
		cleanups.push(() => gallery.destroy());
		expect(layoutGrid.inert).toBe(true);
		expect(guideDock.inert).toBe(true);
		expect(lightbox.inert).toBe(false);

		// 3. Viewport shrinks to phone while lightbox is on top: lightbox stays interactive.
		guide.update(true);
		expect(lightbox.inert).toBe(false);
		expect(layoutGrid.inert).toBe(true);
		expect(guideDock.inert).toBe(true);

		// 4. Lightbox closes: guidePanel takes over isolation cleanly.
		body.removeChild(lightbox);
		gallery.destroy();
		expect(guideDock.inert).toBe(false);
		expect(layoutGrid.inert).toBe(true);
		expect(guideLaunch.inert).toBe(true);
		expect(activeObservers).toBe(1);

		// 5. Guide closes: body children are restored and observer disconnects.
		guideLaunch.inert = false;
		guide.destroy();
		expect(layoutGrid.inert).toBe(false);
		expect(guideDock.inert).toBe(false);
		expect(guideLaunch.inert).toBe(false);
		expect(activeObservers).toBe(0);
	});
});
