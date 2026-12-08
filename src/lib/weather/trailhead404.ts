import { BANNER_HEIGHT, BANNER_WIDTH, hash } from "./buffer";
import { quantize } from "./dither";
import type { BannerTarget } from "./interact";
import { moonColor } from "./moon";
import { lighting, type Rgb } from "./palette";
import { smoothstep } from "./placeMotion";
import {
	type ColorMode,
	type Scene,
	TIME_LABEL,
	TIMES,
	type TimeOfDay,
	type Weather,
} from "./scene";

export const TRAILHEAD_HEIGHT = 64;

const TRAILHEAD_WEATHERS = ["foggy", "misty", "clear"] as const;
const TRAILHEAD_VISITORS = ["deer", "campfire"] as const;

export type TrailheadWeather = (typeof TRAILHEAD_WEATHERS)[number];
export type TrailheadVisitor = (typeof TRAILHEAD_VISITORS)[number];

export type TrailheadParts = {
	weather: TrailheadWeather;
	time: TimeOfDay;
	visitor: TrailheadVisitor;
};

export type TrailheadScene = TrailheadParts & {
	colorMode: ColorMode;
};

export const DEFAULT_TRAILHEAD_PARTS: TrailheadParts = {
	weather: "foggy",
	time: "golden-hour",
	visitor: "deer",
};

const VISITOR_LABEL: Record<TrailheadVisitor, string> = {
	deer: "a curious deer",
	campfire: "a tiny campfire",
};

const SITE_WEATHER: Record<TrailheadWeather, Weather> = {
	foggy: "fog",
	misty: "cloudy",
	clear: "clear",
};

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

function groundY(x: number): number {
	return 44.5 + Math.sin(x * 0.08) * 1.1;
}

function isOnStraightTrail(x: number, y: number): boolean {
	if (y < groundY(x)) return false;
	const t = clamp((y - 44) / 20, 0, 1);
	const center = 55 + t * 4 + Math.sin(t * Math.PI) * 1.1;
	const halfWidth = 1.9 + t * 5.0;
	return Math.abs(x - center) <= halfWidth;
}

function isOnRightBranch(x: number, y: number): boolean {
	if (y < groundY(x) || x < 56 || x > 129) return false;
	const u = clamp((x - 58.3) / (128 - 58.3), 0, 1);
	const centerY = 55.2 - 11.2 * u ** 1.25 - Math.sin(u * Math.PI) * 1.1;
	const halfHeight = 2.9 * (1 - u) + 0.85 * u;
	return Math.abs(y - centerY) <= halfHeight;
}

function firAt(
	x: number,
	y: number,
	spacing: number,
	ground: number,
	height: number,
	minX: number,
	maxX: number,
): boolean {
	const cell = Math.floor(x / spacing);
	const center = cell * spacing + spacing * (0.35 + hash(cell * 43) * 0.3);
	if (center < minX || center > maxX) return false;
	// Part pines where the straight trunk and distant right branch meet the woods.
	if (Math.abs(center - 55) < 4 || Math.abs(center - 128) < 3.2) return false;
	const dx = Math.abs(x - center);
	const treeHeight = height * (0.7 + hash(cell * 19 + ground) * 0.3);
	const top = ground - treeHeight;
	const halfWidth = (y - top) * 0.28 * (0.85 + 0.15 * Math.sin(y * 3));
	return y >= top && y <= ground && (dx < halfWidth || dx < 0.55);
}

const GROUND_Y = new Float32Array(BANNER_WIDTH);
const FAR_RIDGE = new Float32Array(BANNER_WIDTH);
const MID_RIDGE = new Float32Array(BANNER_WIDTH);

for (let x = 0; x < BANNER_WIDTH; x++) {
	GROUND_Y[x] = groundY(x);
	const bluffRise = Math.exp(-(((x - 141) / 8) ** 2)) * 3.5;
	FAR_RIDGE[x] =
		25 + Math.sin(x * 0.05) * 4 + Math.sin(x * 0.14 + 1) * 1.5 - bluffRise;
	MID_RIDGE[x] = 34 + Math.sin(x * 0.07 + 2.1) * 2.2;
}

function computeTrailPixel(x: number, y: number): boolean {
	if (y < groundY(x)) return false;
	if (isOnStraightTrail(x, y) || isOnRightBranch(x, y)) return true;
	return Math.hypot((x - 61) * 0.7, y - 54.5) < 3.6;
}

const TRAIL_CELL = new Uint8Array(BANNER_WIDTH * TRAILHEAD_HEIGHT);
const MID_PINE = new Uint8Array(BANNER_WIDTH * TRAILHEAD_HEIGHT);

for (let y = 0; y < TRAILHEAD_HEIGHT; y++) {
	const rowOffset = y * BANNER_WIDTH;
	for (let x = 0; x < BANNER_WIDTH; x++) {
		const idx = rowOffset + x;
		if (computeTrailPixel(x, y)) {
			TRAIL_CELL[idx] = 2;
		}
		if (
			y >= (MID_RIDGE[x] ?? 34) ||
			firAt(x, y, 7, 37, 13, 0, BANNER_WIDTH) ||
			firAt(x + 3, y, 9, 44, 11, 2, BANNER_WIDTH - 2)
		) {
			MID_PINE[idx] = 1;
		}
	}
}

for (let y = 0; y < TRAILHEAD_HEIGHT; y++) {
	const rowOffset = y * BANNER_WIDTH;
	for (let x = 0; x < BANNER_WIDTH; x++) {
		const idx = rowOffset + x;
		if (TRAIL_CELL[idx] !== 0 || y < (GROUND_Y[x] ?? 44.5)) continue;
		const touchesTrail =
			(x > 0 && TRAIL_CELL[idx - 1] === 2) ||
			(x + 1 < BANNER_WIDTH && TRAIL_CELL[idx + 1] === 2) ||
			(y > 0 && TRAIL_CELL[idx - BANNER_WIDTH] === 2) ||
			(y + 1 < TRAILHEAD_HEIGHT && TRAIL_CELL[idx + BANNER_WIDTH] === 2);
		if (touchesTrail) {
			TRAIL_CELL[idx] = 1;
		}
	}
}

export function isOnTrail(x: number, y: number): boolean {
	if (x < 0 || x >= BANNER_WIDTH || y < 0 || y >= TRAILHEAD_HEIGHT) {
		return false;
	}
	return TRAIL_CELL[Math.floor(y) * BANNER_WIDTH + Math.floor(x)] === 2;
}

function toSiteScene(scene: TrailheadScene): Scene {
	return {
		place: "columbia-gorge",
		weather: SITE_WEATHER[scene.weather],
		time: scene.time,
		colorMode: scene.colorMode,
	};
}

function sunCoords(scene: TrailheadScene): readonly [number, number] {
	const [sunX, sunY] = lighting(toSiteScene(scene)).sun;
	// Clamp y below 20 so the low golden-hour sun stays clear of the bluff ridge.
	return [sunX * BANNER_WIDTH, Math.min(sunY * BANNER_HEIGHT, 20)];
}

export function trailheadSummary(scene: TrailheadScene): {
	weather: string;
	time: string;
	visitor: string;
	label: string;
} {
	const weather = scene.weather;
	const time = TIME_LABEL[scene.time];
	const visitor = VISITOR_LABEL[scene.visitor];
	return {
		weather,
		time,
		visitor,
		label: `Dithered Oregon trailhead at ${time}, ${weather} weather, with ${visitor} beside a forked dirt path.`,
	};
}

function cycleNext<T>(items: readonly [T, ...T[]], current: T): T {
	const index = items.indexOf(current);
	return items[(index + 1) % items.length] ?? current;
}

export function advanceTrailhead(
	parts: TrailheadParts,
	target: BannerTarget,
): TrailheadParts {
	if (target === "sky") {
		return { ...parts, weather: cycleNext(TRAILHEAD_WEATHERS, parts.weather) };
	}
	if (target === "sun") {
		return { ...parts, time: cycleNext(TIMES, parts.time) };
	}
	return { ...parts, visitor: cycleNext(TRAILHEAD_VISITORS, parts.visitor) };
}

export function trailheadHitTarget(
	scene: TrailheadScene,
	x: number,
	y: number,
	orbRadius: number,
): BannerTarget {
	const [sunX, sunY] = sunCoords(scene);
	if (
		scene.weather !== "foggy" &&
		Math.hypot(x - sunX, y - sunY) <= orbRadius
	) {
		return "sun";
	}
	if (y < 29) {
		return "sky";
	}
	return "land";
}

function mixChannel(a: number, b: number, t: number): number {
	const amount = t < 0 ? 0 : t > 1 ? 1 : t;
	return a + (b - a) * amount;
}

function deerAt(x: number, y: number, seconds: number): boolean {
	const earBob = seconds > 0 && Math.sin(seconds * 2.1) > 0.45 ? 1 : 0;
	const torso = x >= 79 && x <= 86 && y >= 42 && y <= 44;
	const neck = x >= 78 && x <= 80 && y >= 39 && y <= 43;
	const head = x >= 76 && x <= 79 && y >= 39 && y <= 40;
	const nose = x === 75 && y === 40;
	const ear = x === 79 && y === 38 - earBob;
	const tail = x === 87 && y === 42;
	const legs =
		(x === 79 || x === 81 || x === 84 || x === 86) && y >= 45 && y <= 47;
	return torso || neck || head || nose || ear || tail || legs;
}

const pixel: [number, number, number] = [0, 0, 0];

export function renderTrailhead(
	scene: TrailheadScene,
	seconds: number,
	out: Uint8ClampedArray,
): void {
	const light = lighting(toSiteScene(scene));
	const [sunX, sunY] = sunCoords(scene);
	const zenithR = light.zenith[0] * 255;
	const zenithG = light.zenith[1] * 255;
	const zenithB = light.zenith[2] * 255;
	const horizonR = light.horizon[0] * 255;
	const horizonG = light.horizon[1] * 255;
	const horizonB = light.horizon[2] * 255;
	const gradeR = light.ambient[0] + light.direct[0] * 0.5;
	const gradeG = light.ambient[1] + light.direct[1] * 0.5;
	const gradeB = light.ambient[2] + light.direct[2] * 0.5;
	const orbVisible = scene.weather !== "foggy";
	const glowR =
		scene.time === "golden-hour" ? 255 : scene.time === "night" ? 150 : 255;
	const glowG =
		scene.time === "golden-hour" ? 168 : scene.time === "night" ? 175 : 250;
	const glowB =
		scene.time === "golden-hour" ? 92 : scene.time === "night" ? 210 : 232;
	const fogR =
		scene.time === "night" ? 92 : scene.time === "golden-hour" ? 225 : 214;
	const fogG =
		scene.time === "night" ? 108 : scene.time === "golden-hour" ? 182 : 224;
	const fogB =
		scene.time === "night" ? 128 : scene.time === "golden-hour" ? 152 : 230;
	const fogOpacity =
		scene.weather === "foggy" ? 0.56 : scene.weather === "misty" ? 0.28 : 0;
	const fireGlowBoost =
		scene.time === "night" ? 0.45 : scene.time === "golden-hour" ? 0.28 : 0.16;

	for (let y = 0; y < TRAILHEAD_HEIGHT; y++) {
		const rowOffset = y * BANNER_WIDTH;
		const skyT = clamp(y / 38, 0, 1) ** 0.85;
		const rowSkyR = mixChannel(zenithR, horizonR, skyT);
		const rowSkyG = mixChannel(zenithG, horizonG, skyT);
		const rowSkyB = mixChannel(zenithB, horizonB, skyT);
		const bandStrength = Math.exp(-((y - 31) ** 2) / 52) * fogOpacity;

		for (let x = 0; x < BANNER_WIDTH; x++) {
			const idx = rowOffset + x;
			let r = rowSkyR;
			let g = rowSkyG;
			let b = rowSkyB;

			if (scene.time === "night" && orbVisible && y < 28) {
				if (hash(x * 73 + y * 911) > 0.992) {
					const twinkle = 0.65 + 0.35 * Math.sin(seconds * 1.8 + x);
					r = mixChannel(r, 235, twinkle);
					g = mixChannel(g, 240, twinkle);
					b = mixChannel(b, 255, twinkle);
				}
			}

			if (orbVisible) {
				const dxOrb = x - sunX;
				const dyOrb = y - sunY;
				const distOrb = Math.hypot(dxOrb, dyOrb);
				if (distOrb < 4.3) {
					if (scene.time === "night") {
						const moon = moonColor(dxOrb, dyOrb);
						if (moon) {
							r = moon[0];
							g = moon[1];
							b = moon[2];
						}
					} else if (scene.time === "golden-hour") {
						r = 255;
						g = 205;
						b = 118;
					} else {
						r = 255;
						g = 247;
						b = 214;
					}
				} else if (distOrb < 10) {
					const glowT = (1 - distOrb / 10) * 0.26;
					r = mixChannel(r, glowR, glowT);
					g = mixChannel(g, glowG, glowT);
					b = mixChannel(b, glowB, glowT);
				}
			}

			const farRidge = FAR_RIDGE[x] ?? 25;
			if (y >= farRidge) {
				r = 68 * gradeR;
				g = 94 * gradeG;
				b = 108 * gradeB;
			}
			const houseDx = Math.abs(x - 141);
			if (
				y >= 18.5 &&
				y < 21.5 &&
				(houseDx / 3.4) ** 2 + ((y - 21.5) / 2.6) ** 2 < 1
			) {
				r = 66 * gradeR;
				g = 85 * gradeG;
				b = 78 * gradeB;
			} else if (y >= 21.5 && y <= farRidge + 1 && houseDx <= 3.1) {
				const stoneL = houseDx > 1.8 ? 116 : 164;
				const stoneG = houseDx > 1.8 ? 116 : 158;
				const stoneB = houseDx > 1.8 ? 102 : 136;
				r = stoneL * gradeR;
				g = stoneG * gradeG;
				b = stoneB * gradeB;
				if ((x === 140 || x === 142) && (y === 23 || y === 24)) {
					if (scene.time === "day") {
						r = 98;
						g = 124;
						b = 134;
					} else if (scene.time === "golden-hour") {
						r = 245;
						g = 192;
						b = 92;
					} else {
						r = 80 * gradeR + light.windowLight[0] * 255;
						g = 88 * gradeG + light.windowLight[1] * 255;
						b = 70 * gradeB + light.windowLight[2] * 255;
					}
				}
			}

			if (MID_PINE[idx] === 1) {
				const grain = hash(x * 3 + y * 5);
				r = (28 + grain * 12) * gradeR;
				g = (62 + grain * 14) * gradeG;
				b = (56 + grain * 10) * gradeB;
			}

			if (fogOpacity > 0) {
				const drift = Math.sin(x * 0.06 + seconds * 0.55 + y * 0.22);
				const fogMix = clamp(bandStrength * (0.75 + 0.25 * drift), 0, 0.72);
				r = mixChannel(r, fogR, fogMix);
				g = mixChannel(g, fogG, fogMix);
				b = mixChannel(b, fogB, fogMix);
			}

			const ground = GROUND_Y[x] ?? 44.5;
			if (y >= ground) {
				const cell = TRAIL_CELL[idx];
				const depthTint = smoothstep(ground, 63, y) * 10;
				if (cell === 2) {
					const speck =
						hash(x * 29 + y * 53) > 0.86
							? -18
							: (hash(x * 13 + y * 37) - 0.5) * 14;
					r = (168 + speck + depthTint * 0.4) * gradeR;
					g = (139 + speck + depthTint * 0.3) * gradeG;
					b = (96 + speck * 0.8) * gradeB;
				} else if (cell === 1) {
					r = 60 * gradeR;
					g = 78 * gradeG;
					b = 42 * gradeB;
				} else {
					const speck = (hash(x * 17 + y * 101) - 0.5) * 10;
					r = (74 + speck - depthTint * 0.4) * gradeR;
					g = (108 + speck - depthTint * 0.2) * gradeG;
					b = (52 + speck * 0.5) * gradeB;
				}
			}

			if (x >= 44 && x <= 45 && y >= 33 && y <= 52) {
				r = 98 * gradeR;
				g = 68 * gradeG;
				b = 44 * gradeB;
			}
			if (
				(x >= 33 && x <= 44 && y >= 35 && y <= 38) ||
				(x === 32 && y >= 36 && y <= 37)
			) {
				if (y === 36 && x >= 35 && x <= 42 && x % 2 === 1) {
					r = 54 * gradeR;
					g = 40 * gradeG;
					b = 28 * gradeB;
				} else {
					r = 196 * gradeR;
					g = 162 * gradeG;
					b = 108 * gradeB;
				}
			}
			if (
				(x >= 45 && x <= 54 && y >= 40 && y <= 43) ||
				(x === 55 && y >= 41 && y <= 42)
			) {
				if (y === 41 && (x === 48 || x === 50 || x === 52)) {
					r = 163;
					g = 48;
					b = 42;
				} else {
					r = 212 * gradeR;
					g = 178 * gradeG;
					b = 120 * gradeB;
				}
			}

			if (scene.visitor === "deer") {
				if (deerAt(x, y, seconds)) {
					if ((x === 77 && y === 39) || (x === 75 && y === 40) || y === 47) {
						r = 44 * gradeR;
						g = 30 * gradeG;
						b = 22 * gradeB;
					} else if (
						(y === 44 && x >= 81 && x <= 84) ||
						(x === 87 && y === 42)
					) {
						r = 188 * gradeR;
						g = 148 * gradeG;
						b = 108 * gradeB;
					} else {
						r = 148 * gradeR;
						g = 96 * gradeG;
						b = 58 * gradeB;
					}
				}
			} else {
				const fireDist = Math.hypot(x - 95, y - 57);
				if (fireDist < 12) {
					const glow = (1 - fireDist / 12) * fireGlowBoost;
					r = mixChannel(r, 255, glow);
					g = mixChannel(g, 148, glow);
					b = mixChannel(b, 62, glow);
				}
				if (
					(y === 58 && x >= 92 && x <= 98) ||
					(y === 57 && (x === 92 || x === 98))
				) {
					if (x === 92 || x === 98) {
						r = 116 * gradeR;
						g = 118 * gradeG;
						b = 122 * gradeB;
					} else {
						r = 78 * gradeR;
						g = 50 * gradeG;
						b = 32 * gradeB;
					}
				}
				const sway = Math.sin(seconds * 5.2 + y * 0.7) * 0.45;
				const flameDist = Math.hypot((x - (95 + sway)) * 0.95, y - 55.2);
				if (flameDist < 2.8 && y <= 57) {
					if (flameDist < 1.3) {
						r = 255;
						g = 228;
						b = 118;
					} else {
						r = 238;
						g = 108;
						b = 42;
					}
				}
				if (y === 53 && x === (Math.sin(seconds * 3.1) > 0 ? 95 : 96)) {
					r = 255;
					g = 214;
					b = 108;
				}
			}

			pixel[0] = r;
			pixel[1] = g;
			pixel[2] = b;
			const quantized: Rgb = quantize(pixel, x, y);
			const offset = idx * 4;
			out[offset] = Math.round(quantized[0]);
			out[offset + 1] = Math.round(quantized[1]);
			out[offset + 2] = Math.round(quantized[2]);
			out[offset + 3] = 255;
		}
	}
}
