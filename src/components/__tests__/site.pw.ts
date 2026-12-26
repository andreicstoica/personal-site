import { expect, test } from "@playwright/test";
import sharp from "sharp";

test.beforeEach(async ({ page }) => {
	await page.route("**/api/weather", (route) => route.fulfill({ status: 503 }));
});

test("link preview metadata matches the served image", async ({
	page,
	request,
}) => {
	await page.goto("/about");
	const og = (property: string) =>
		page.locator(`meta[property="og:${property}"]`);
	await expect(og("image")).toHaveAttribute("content", /^https:\/\//);
	await expect(og("image:alt")).not.toHaveAttribute("content", "");
	const url = await og("image").getAttribute("content");
	const response = await request.get(new URL(url ?? "").pathname);
	expect(response.ok()).toBe(true);
	const { width, height } = await sharp(await response.body()).metadata();
	await expect(og("image:width")).toHaveAttribute("content", String(width));
	await expect(og("image:height")).toHaveAttribute("content", String(height));
	await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
		"content",
		url ?? "",
	);
});

// Measures the real components: chips on the home page and the shared Button
// on the colophon, which renders every variant in production builds.
const contrastTargets = [
	["/", ".row-chip"],
	["/colophon", ".ui-btn-primary"],
] as const;

for (const colorScheme of ["light", "dark"] as const) {
	test(`experience chips and primary buttons preserve text contrast in ${colorScheme} mode`, async ({
		page,
	}) => {
		await page.emulateMedia({ colorScheme });
		for (const [path, selector] of contrastTargets) {
			await page.goto(path);
			const pairs = await page.locator(selector).evaluateAll((nodes) => {
				const canvas = document.createElement("canvas");
				canvas.width = canvas.height = 1;
				const context = canvas.getContext("2d");
				if (!context) throw new Error("Cannot measure rendered colors");

				function luminance(context: CanvasRenderingContext2D, color: string) {
					context.clearRect(0, 0, 1, 1);
					context.fillStyle = color;
					context.fillRect(0, 0, 1, 1);
					const [red = 0, green = 0, blue = 0, alpha] = context.getImageData(
						0,
						0,
						1,
						1,
					).data;
					if (alpha !== 255)
						throw new Error(`Expected an opaque color: ${color}`);
					const linear = (channel: number) => {
						const srgb = channel / 255;
						return srgb <= 0.04045
							? srgb / 12.92
							: ((srgb + 0.055) / 1.055) ** 2.4;
					};
					return (
						0.2126 * linear(red) +
						0.7152 * linear(green) +
						0.0722 * linear(blue)
					);
				}

				return nodes.map((node) => {
					const { color, backgroundColor } = getComputedStyle(node);
					const ink = luminance(context, color);
					const fill = luminance(context, backgroundColor);
					return {
						label: node.textContent?.trim(),
						ratio: (Math.max(ink, fill) + 0.05) / (Math.min(ink, fill) + 0.05),
					};
				});
			});
			expect(pairs.length, selector).toBeGreaterThan(0);
			for (const { label, ratio } of pairs) {
				expect(ratio, label).toBeGreaterThanOrEqual(4.5);
			}
		}
	});
}

test("internal navigation keeps the guide open and preserves its draft", async ({
	page,
}) => {
	await page.goto("/about");
	const launcher = page.getByRole("button", { name: "Ask Andrei" });
	await expect(
		launcher.locator("xpath=ancestor::astro-island[1]"),
	).not.toHaveAttribute("ssr");
	await launcher.click();
	const guide = page.getByRole("dialog", { name: "Ask Andrei" });
	const message = guide.getByRole("textbox", { name: "Message" });
	const draft = "What are you working on?";
	await message.fill(draft);

	await page
		.getByRole("navigation", { name: "Breadcrumb" })
		.getByRole("link", { name: "Andrei Stoica" })
		.click();

	await expect(page).toHaveURL("/");
	await expect(guide).toBeVisible();
	await expect(message).toHaveValue(draft);
	await expect(guide.getByRole("log").locator("[aria-live]")).toHaveCount(0);
	await message.focus();
	await page.keyboard.press("Escape");
	await expect(guide).toBeHidden();
	await expect(launcher).toBeFocused();
});

test("Escape closes the gallery and returns focus to its thumbnail", async ({
	page,
}) => {
	await page.goto("/");
	const gallery = page.getByRole("group", { name: "Liftoff media gallery" });
	const thumbnail = gallery.getByRole("button", { name: "Open Liftoff image" });
	await thumbnail.scrollIntoViewIfNeeded();
	await expect(
		gallery.locator("xpath=ancestor::astro-island[1]"),
	).not.toHaveAttribute("ssr");
	await thumbnail.press("Enter");

	const dialog = page.getByRole("dialog", { name: "Liftoff image" });
	await expect(dialog).toBeVisible();
	await page.keyboard.press("Escape");

	await expect(dialog).toBeHidden();
	await expect(thumbnail).toBeFocused();
});

test("the gallery keeps its controls in place and returns focus to the selected thumbnail", async ({
	page,
}) => {
	await page.goto("/projects/blob-game");
	const gallery = page.getByRole("group", { name: "Blob Game media gallery" });
	const thumbnails = gallery.getByRole("button", {
		name: "Open Blob Game image",
	});
	await thumbnails.first().scrollIntoViewIfNeeded();
	await expect(
		gallery.locator("xpath=ancestor::astro-island[1]"),
	).not.toHaveAttribute("ssr");
	await thumbnails.first().press("Enter");

	const dialog = page.getByRole("dialog", { name: "Blob Game image" });
	const previous = dialog.getByRole("button", { name: "Previous image" });
	const next = dialog.getByRole("button", { name: "Next image" });
	await expect(next).toBeVisible();
	const placement = await next.boundingBox();
	await expect(previous).toHaveAttribute("aria-disabled", "true");
	await page.keyboard.press("ArrowLeft");
	await expect(dialog.getByText(/^Image 1 of /)).toHaveCount(1);
	await page.keyboard.press("ArrowRight");
	await expect(dialog.getByText(/^Image 2 of /)).toHaveCount(1);
	expect(await next.boundingBox()).toEqual(placement);

	await page.keyboard.press("Escape");
	await expect(dialog).toBeHidden();
	await expect(thumbnails.nth(1)).toBeFocused();
});

test("the landscape slides down once and the caption reads as a sentence", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	let slides = 0;
	await page.exposeFunction("recordBannerSlide", () => {
		slides += 1;
	});
	await page.addInitScript(() => {
		document.addEventListener("transitionrun", (event) => {
			if (
				event.target instanceof HTMLElement &&
				event.target.matches("[data-banner-frame]") &&
				event.propertyName === "height"
			) {
				void (
					window as Window & { recordBannerSlide?: () => Promise<void> }
				).recordBannerSlide?.();
			}
		});
	});

	let releaseIsland = () => {};
	const waitForRelease = new Promise<void>((resolve) => {
		releaseIsland = resolve;
	});
	await page.route("**/_astro/WeatherBanner.*.js", async (route) => {
		await waitForRelease;
		await route.continue();
	});

	try {
		await page.goto("/about", { waitUntil: "domcontentloaded" });
		const frame = page.getByRole("region", { name: "Interactive landscape" });
		const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
		const before = await breadcrumb.evaluate(
			(el) => el.getBoundingClientRect().y,
		);
		expect((await frame.boundingBox())?.height).toBe(0);
		releaseIsland();

		const time = frame.getByRole("button", { name: /next time of day/ });
		await expect.poll(() => slides).toBe(1);
		await expect(frame).not.toHaveClass(/is-opening/);
		await expect(time).toBeVisible();
		const revealed = await breadcrumb.evaluate(
			(el) => el.getBoundingClientRect().y,
		);
		expect(revealed).toBeGreaterThan(before);

		const caption = frame.locator(".banner-caption");
		const buttons = frame.getByRole("button");
		const [weather, hour, place] = await buttons.allTextContents();
		await expect(caption).toHaveText(`A ${weather} ${hour} at ${place}.`);

		const timeBefore = await time.getAttribute("aria-label");
		await time.press("Enter");
		await expect(time).not.toHaveAttribute("aria-label", timeBefore ?? "");
		const nextHour = await time.textContent();
		await expect(caption).toHaveText(`A ${weather} ${nextHour} at ${place}.`);

		await breadcrumb.getByRole("link", { name: "Andrei Stoica" }).click();
		await expect(page).toHaveURL("/");
		await expect(time).toBeVisible();
		await expect(frame).not.toHaveClass(/is-opening/);
		expect(slides).toBe(1);
	} finally {
		releaseIsland();
	}
});

test("the lightbox sizes an image before its full-size source arrives", async ({
	page,
}) => {
	let releaseImage = () => {};
	const waitForRelease = new Promise<void>((resolve) => {
		releaseImage = resolve;
	});
	await page.route("**/images/fractal-1.webp", async (route) => {
		await waitForRelease;
		await route.continue();
	});

	try {
		await page.goto("/projects/blob-game");
		const thumbnail = page
			.getByRole("button", { name: "Open Blob Game image" })
			.first();
		await thumbnail.scrollIntoViewIfNeeded();
		await expect(
			thumbnail.locator("xpath=ancestor::astro-island[1]"),
		).not.toHaveAttribute("ssr");
		await thumbnail.click();

		const image = page.getByRole("dialog").getByRole("img");
		const before = await image.boundingBox();
		expect(before?.width).toBeGreaterThan(0);
		releaseImage();
		await expect(image).toHaveJSProperty("complete", true);
		expect(await image.boundingBox()).toEqual(before);
	} finally {
		releaseImage();
	}
});

test("guide SSE chat streams answers, persists across reload, navigates pages, resets, and fitness renders", async ({
	page,
}) => {
	const pageErrors: string[] = [];
	const consoleErrors: string[] = [];
	page.on("pageerror", (error) => pageErrors.push(String(error)));
	page.on("console", (message) => {
		if (message.type() === "error") consoleErrors.push(message.text());
	});

	// Stub Vercel-only edge routes and external weather so the test stays deterministic.
	await page.route("**/api/weather", (route) => {
		const now = Date.now();
		return route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({
				ok: true,
				weather: "clear",
				sunrise: now - 4 * 60 * 60 * 1000,
				sunset: now + 6 * 60 * 60 * 1000,
			}),
		});
	});
	await page.route("**/_vercel/insights/**", (route) =>
		route.fulfill({
			status: 200,
			contentType: "application/javascript",
			body: "",
		}),
	);
	await page.route("**/_astro/core.*.js", async (route) => {
		const response = await route.fetch();
		const body = await response.text();
		if (body.includes("initBotId")) {
			await route.fulfill({
				status: 200,
				contentType: "application/javascript",
				body: "export function initBotId() {}",
			});
			return;
		}
		await route.fulfill({ response, body });
	});

	await page.goto("/");
	const launcher = page.getByRole("button", { name: "Ask Andrei" });
	await expect(
		launcher.locator("xpath=ancestor::astro-island[1]"),
	).not.toHaveAttribute("ssr");
	await launcher.click();

	const guide = page.getByRole("dialog", { name: "Ask Andrei" });
	const log = guide.getByRole("log");
	const input = guide.getByRole("textbox", { name: "Message" });

	await input.fill("what is refract");
	await input.press("Enter");
	await expect(guide.locator(".guide-reply .guide-md").first()).toContainText(
		/journal that collaborates/i,
	);
	await expect(log).toHaveAttribute("aria-busy", "false");

	await page.reload();
	await expect(guide).toBeVisible();
	await expect(guide.locator(".guide-reply .guide-md").first()).toContainText(
		/journal that collaborates/i,
	);

	await input.fill("show me the canon");
	await input.press("Enter");
	await expect(page).toHaveURL(/\/canon$/);

	await guide.getByRole("button", { name: "New chat" }).click();
	await expect(guide.locator(".guide-turn")).toHaveCount(0);

	await page.goto("/fitness");
	await expect(
		page.getByRole("heading", { name: "Races", level: 2 }),
	).toBeVisible();
	await expect(
		page.getByRole("heading", { name: "Outdoors", level: 2 }),
	).toBeVisible();
	await expect(page.locator("#outdoors")).toBeVisible();
	await expect(page.locator(".markdown-body")).not.toBeEmpty();

	expect(pageErrors).toEqual([]);
	expect(consoleErrors).toEqual([]);
});

test("packaging filters combine, and the lightbox pages through the result", async ({
	page,
}) => {
	await page.goto("/packaging");
	const filters = page.getByRole("group", { name: "Filter coffee" });
	await filters.scrollIntoViewIfNeeded();
	await expect(
		filters.locator("xpath=ancestor::astro-island[1]"),
	).not.toHaveAttribute("ssr");
	const gallery = page.getByRole("group", { name: "Coffee media gallery" });
	const bags = gallery.getByRole("button");
	const all = await bags.count();

	await filters.getByLabel("Origin", { exact: true }).selectOption("Colombia");
	const colombian = await bags.count();
	expect(colombian).toBeLessThan(all);
	await filters
		.getByLabel("Roaster country", { exact: true })
		.selectOption("Canada");
	const both = await bags.count();
	expect(both).toBeGreaterThan(1);
	expect(both).toBeLessThan(colombian);
	await expect(page.getByRole("status").first()).toHaveText(`${both} bags`);

	await bags.first().click();
	const dialog = page.getByRole("dialog");
	await expect(dialog).toContainText(`1 / ${both}`);
	await expect(dialog.getByRole("definition").first()).toHaveText("Canada");
	await page.keyboard.press("Escape");
	await expect(dialog).toHaveCount(0);

	await filters.getByRole("button", { name: "Clear roaster country" }).click();
	await expect(bags).toHaveCount(colombian);
	await page.getByRole("button", { name: "Clear", exact: true }).click();
	await expect(bags).toHaveCount(all);
});

test("packaging thumbnails load as you scroll, not all at once", async ({
	page,
}) => {
	const thumbnails = new Set<string>();
	page.on("request", (request) => {
		if (/\/_astro\/.*\.webp/.test(request.url())) thumbnails.add(request.url());
	});
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/packaging", { waitUntil: "networkidle" });
	const total = await page.locator(".gallery-grid img").count();
	expect(thumbnails.size).toBeGreaterThan(0);
	expect(thumbnails.size).toBeLessThan(total);
});
