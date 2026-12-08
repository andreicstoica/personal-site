import { describe, expect, test } from "bun:test";
import { BANNER_WIDTH } from "./buffer";
import {
	advanceTrailhead,
	DEFAULT_TRAILHEAD_PARTS,
	isOnTrail,
	renderTrailhead,
	TRAILHEAD_HEIGHT,
	type TrailheadScene,
	trailheadHitTarget,
	trailheadSummary,
} from "./trailhead404";

describe("trailhead 404 trail connectivity", () => {
	test("connects the straight trunk and the right branch into the distance", () => {
		const startX = 59;
		const startY = 63;
		expect(isOnTrail(startX, startY)).toBe(true);

		const visited = new Set<number>();
		const queue: Array<readonly [number, number]> = [[startX, startY]];
		visited.add(startY * BANNER_WIDTH + startX);

		while (queue.length > 0) {
			const current = queue.shift();
			if (!current) continue;
			const [x, y] = current;
			const neighbors: Array<readonly [number, number]> = [
				[x + 1, y],
				[x - 1, y],
				[x, y + 1],
				[x, y - 1],
			];
			for (const [nx, ny] of neighbors) {
				if (nx < 0 || nx >= BANNER_WIDTH || ny < 0 || ny >= TRAILHEAD_HEIGHT) {
					continue;
				}
				const key = ny * BANNER_WIDTH + nx;
				if (visited.has(key) || !isOnTrail(nx, ny)) continue;
				visited.add(key);
				queue.push([nx, ny]);
			}
		}

		let reachedStraightTop = false;
		for (let x = 53; x <= 57; x++) {
			for (let y = 43; y <= 46; y++) {
				if (visited.has(y * BANNER_WIDTH + x)) {
					reachedStraightTop = true;
					break;
				}
			}
		}
		expect(reachedStraightTop).toBe(true);

		let reachedRightDistance = false;
		for (let x = 125; x <= 129; x++) {
			for (let y = 43; y <= 46; y++) {
				if (visited.has(y * BANNER_WIDTH + x)) {
					reachedRightDistance = true;
					break;
				}
			}
		}
		expect(reachedRightDistance).toBe(true);

		expect(isOnTrail(20, 58)).toBe(false);
		expect(isOnTrail(95, 57)).toBe(false);
		expect(isOnTrail(82, 46)).toBe(false);
	});
});

describe("trailhead 404 state and rendering", () => {
	test("limits visitors to deer and campfire and cycles cleanly", () => {
		const scene: TrailheadScene = {
			...DEFAULT_TRAILHEAD_PARTS,
			colorMode: "light",
		};
		expect(trailheadSummary(scene)).toMatchObject({
			weather: "foggy",
			time: "golden hour",
			visitor: "a curious deer",
		});

		const campfireParts = advanceTrailhead(DEFAULT_TRAILHEAD_PARTS, "land");
		expect(campfireParts.visitor).toBe("campfire");
		expect(
			trailheadSummary({ ...campfireParts, colorMode: "light" }).visitor,
		).toBe("a tiny campfire");
		expect(advanceTrailhead(campfireParts, "land").visitor).toBe("deer");

		const nextWeather = advanceTrailhead(DEFAULT_TRAILHEAD_PARTS, "sky");
		expect(nextWeather.weather).toBe("misty");
		const nextTime = advanceTrailhead(DEFAULT_TRAILHEAD_PARTS, "sun");
		expect(nextTime.time).toBe("night");
		expect(
			trailheadSummary({ ...nextTime, colorMode: "light" }).label,
		).toContain("night");
	});

	test("maps canvas clicks and hides the sun/moon target in fog", () => {
		const foggyScene: TrailheadScene = {
			...DEFAULT_TRAILHEAD_PARTS,
			colorMode: "light",
		};
		expect(trailheadHitTarget(foggyScene, 122, 20, 14)).toBe("sky");

		const clearScene: TrailheadScene = {
			...DEFAULT_TRAILHEAD_PARTS,
			weather: "clear",
			colorMode: "light",
		};
		const mistyScene: TrailheadScene = {
			...DEFAULT_TRAILHEAD_PARTS,
			weather: "misty",
			colorMode: "light",
		};
		expect(trailheadHitTarget(clearScene, 122, 20, 14)).toBe("sun");
		expect(trailheadHitTarget(mistyScene, 122, 20, 14)).toBe("sun");
		expect(trailheadHitTarget(foggyScene, 24, 12, 14)).toBe("sky");
		expect(trailheadHitTarget(foggyScene, 82, 50, 14)).toBe("land");
	});

	test("renders opaque dithered pixels that differ between deer and campfire", () => {
		const deerScene: TrailheadScene = {
			...DEFAULT_TRAILHEAD_PARTS,
			colorMode: "light",
		};
		const campfireScene: TrailheadScene = {
			...advanceTrailhead(DEFAULT_TRAILHEAD_PARTS, "land"),
			colorMode: "light",
		};
		const deerPixels = new Uint8ClampedArray(
			BANNER_WIDTH * TRAILHEAD_HEIGHT * 4,
		);
		const campfirePixels = new Uint8ClampedArray(
			BANNER_WIDTH * TRAILHEAD_HEIGHT * 4,
		);

		renderTrailhead(deerScene, 0, deerPixels);
		renderTrailhead(campfireScene, 0, campfirePixels);

		let nonOpaque = 0;
		let diffs = 0;
		for (let i = 0; i < deerPixels.length; i += 4) {
			if (deerPixels[i + 3] !== 255 || campfirePixels[i + 3] !== 255) {
				nonOpaque++;
			}
			if (
				deerPixels[i] !== campfirePixels[i] ||
				deerPixels[i + 1] !== campfirePixels[i + 1] ||
				deerPixels[i + 2] !== campfirePixels[i + 2]
			) {
				diffs++;
			}
		}

		expect(nonOpaque).toBe(0);
		expect(diffs).toBeGreaterThan(20);
	});
});
