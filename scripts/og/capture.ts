// Renders the link card (public/og.png and public/og.mp4) from the live banner
// code on a running dev server, so the card always matches the hero.
//
//   bun run dev            # in another terminal
//   bun run og [--place columbia-gorge] [--weather clear] [--time golden-hour]
//              [--focus 0]
//
// The card is the scene alone. Unfurlers print the title and description next
// to it, so text in the image would repeat them. Unfurlers also cache a card
// for days, so the card shows one fixed scene, not the visitor's weather.
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";
import type * as BannerSurface from "../../src/lib/weather/bannerSurface";

const { values } = parseArgs({
	options: {
		url: { type: "string", default: "http://localhost:4321/" },
		place: { type: "string", default: "columbia-gorge" },
		weather: { type: "string", default: "clear" },
		time: { type: "string", default: "golden-hour" },
		start: { type: "string", default: "0" },
		seconds: { type: "string", default: "8" },
		fade: { type: "string", default: "1" },
		// Where the card's window sits across the wider banner: 0 left, 1 right.
		focus: { type: "string", default: "0" },
		// Seconds into the scene for og.png. Pick one where the birds' wings
		// read as a V, not mid-flap.
		still: { type: "string", default: "0.25" },
	},
});

const FPS = 24;
const CARD = { width: 1200, height: 630 };
// The banner is 160:48, wider than the card, so it renders at card height and
// the card crops a window from it.
const BANNER = { width: Math.round((CARD.height * 160) / 48), height: CARD.height };
const cropX = Math.round(
	Math.min(1, Math.max(0, Number(values.focus))) * (BANNER.width - CARD.width),
);
const root = join(import.meta.dir, "../..");
const frameDir = join(root, "node_modules/.cache/og-frames");

const scene = {
	place: values.place,
	weather: values.weather,
	time: values.time,
	colorMode: "light",
};
const start = Number(values.start);
const loopFrames = Math.round(Number(values.seconds) * FPS);
const fadeFrames = Math.round(Number(values.fade) * FPS);

const browser = await chromium.launch({
	args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
	viewport: { width: BANNER.width, height: BANNER.height },
	deviceScaleFactor: 1,
	colorScheme: "light",
});
await page.goto(values.url, { waitUntil: "networkidle" });

await page.evaluate(
	async ({ scene, card, banner, cropX, modulePath }) => {
		// The dev server compiles the module; the browser imports it by URL.
		const { mountBanner }: typeof BannerSurface = await import(
			/* @vite-ignore */ modulePath
		);
		const host = document.createElement("div");
		host.style.cssText = `position:fixed;left:0;top:0;width:${banner.width}px;height:${banner.height}px;z-index:99999`;
		const glCanvas = document.createElement("canvas");
		glCanvas.style.cssText = "width:100%;height:100%;display:block";
		host.append(glCanvas);
		document.body.append(host);
		const surface = mountBanner(glCanvas);
		if (!surface) throw new Error("banner did not mount");
		surface.resize(banner.width, banner.height, 1);

		const make = (width: number, height: number) => {
			const c = document.createElement("canvas");
			c.width = width;
			c.height = height;
			const ctx = c.getContext("2d");
			if (!ctx) throw new Error("no 2d context");
			return { c, ctx };
		};
		const out = make(card.width, card.height);

		// The drawing buffer is only readable in the task that drew it.
		const sample = (t: number) => {
			surface.frame(scene, t);
			const f = make(banner.width, banner.height);
			f.ctx.drawImage(glCanvas, 0, 0, banner.width, banner.height);
			return f.c;
		};

		const compose = (
			top: CanvasImageSource,
			under?: CanvasImageSource,
			mix = 1,
		) => {
			const { ctx } = out;
			const draw = (source: CanvasImageSource) =>
				ctx.drawImage(
					source,
					cropX,
					0,
					card.width,
					card.height,
					0,
					0,
					card.width,
					card.height,
				);
			ctx.globalAlpha = 1;
			if (under) {
				draw(under);
				ctx.globalAlpha = mix;
			}
			draw(top);
			ctx.globalAlpha = 1;
			return out.c.toDataURL("image/png");
		};

		Object.assign(window, { __og: { sample, compose } });
	},
	{
		scene: scene as Parameters<BannerSurface.BannerFrame["frame"]>[0],
		card: CARD,
		banner: BANNER,
		cropX,
		modulePath: "/src/lib/weather/bannerSurface.ts",
	},
);

type OgApi = {
	sample: (t: number) => HTMLCanvasElement;
	compose: (a: CanvasImageSource, b?: CanvasImageSource, mix?: number) => string;
};

const png = (dataUrl: string) =>
	Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");

await rm(frameDir, { recursive: true, force: true });
await mkdir(frameDir, { recursive: true });

// The last second of the clip fades into its first, so a looping player has
// no visible jump.
for (let i = 0; i < loopFrames; i++) {
	const dataUrl = await page.evaluate(
		({ i, start, fps, loopFrames, fadeFrames }) => {
			const og = (window as unknown as { __og: OgApi }).__og;
			const head = og.sample(start + i / fps);
			if (i >= fadeFrames) return og.compose(head);
			const tail = og.sample(start + (i + loopFrames) / fps);
			return og.compose(tail, head, 1 - i / fadeFrames);
		},
		{ i, start, fps: FPS, loopFrames, fadeFrames },
	);
	await writeFile(join(frameDir, `${String(i).padStart(4, "0")}.png`), png(dataUrl));
}

const still = await page.evaluate(
	({ t }) => {
		const og = (window as unknown as { __og: OgApi }).__og;
		return og.compose(og.sample(t));
	},
	{ t: Number(values.still) },
);
await writeFile(join(root, "public/og.png"), png(still));
await browser.close();

const ffmpeg = Bun.spawnSync(
	[
		"ffmpeg", "-y", "-loglevel", "error",
		"-framerate", String(FPS),
		"-i", join(frameDir, "%04d.png"),
		"-c:v", "libx264", "-preset", "slow", "-crf", "22",
		"-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an",
		join(root, "public/og.mp4"),
	],
	{ stdout: "inherit", stderr: "inherit" },
);
if (ffmpeg.exitCode !== 0) process.exit(ffmpeg.exitCode ?? 1);
await rm(frameDir, { recursive: true, force: true });
console.log(`og.png and og.mp4 written (${loopFrames} frames)`);
