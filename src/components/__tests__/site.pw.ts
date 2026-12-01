import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
	await page.route("**/api/weather", (route) => route.fulfill({ status: 503 }));
});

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
