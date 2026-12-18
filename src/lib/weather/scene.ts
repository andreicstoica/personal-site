export const PLACES = [
	"painted-hills",
	"bend-plateau",
	"cascade-forest",
	"columbia-gorge",
	"oregon-coast",
] as const;

export const WEATHERS = ["clear", "cloudy", "rainy", "fog"] as const;

export const TIMES = ["day", "golden-hour", "night"] as const;

export const COLOR_MODES = ["light", "dark"] as const;

export type Place = (typeof PLACES)[number];
export type Weather = (typeof WEATHERS)[number];
export type TimeOfDay = (typeof TIMES)[number];
export type ColorMode = (typeof COLOR_MODES)[number];

export type Scene = {
	place: Place;
	weather: Weather;
	time: TimeOfDay;
	colorMode: ColorMode;
};

export const PLACE_LABEL: Record<Place, string> = {
	"painted-hills": "Painted Hills, OR",
	"bend-plateau": "Smith Rock, OR",
	"cascade-forest": "Mt. Hood, OR",
	"columbia-gorge": "The Gorge, OR",
	"oregon-coast": "Cannon Beach, OR",
};

export type StoredReading = {
	weather: Weather;
	sunrise: number | null;
	sunset: number | null;
};

export type WeatherApi = (StoredReading & { ok: true }) | { ok: false };

const PLACE_SET: ReadonlySet<string> = new Set(PLACES);
const WEATHER_SET: ReadonlySet<string> = new Set(WEATHERS);

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNullableFiniteNumber(value: unknown): value is number | null {
	return (
		value === null || (typeof value === "number" && Number.isFinite(value))
	);
}

export function parsePlace(value: unknown): Place | null {
	return typeof value === "string" && PLACE_SET.has(value)
		? (value as Place)
		: null;
}

export function isWeather(value: unknown): value is Weather {
	return typeof value === "string" && WEATHER_SET.has(value);
}

export function parseReading(value: unknown): StoredReading | null {
	if (!isPlainObject(value)) return null;
	if (!isWeather(value.weather)) return null;
	if (
		!isNullableFiniteNumber(value.sunrise) ||
		!isNullableFiniteNumber(value.sunset)
	) {
		return null;
	}
	return {
		weather: value.weather,
		sunrise: value.sunrise,
		sunset: value.sunset,
	};
}

export function parseWeatherApi(value: unknown): WeatherApi | null {
	if (!isPlainObject(value) || typeof value.ok !== "boolean") return null;
	if (!value.ok) return { ok: false };
	const reading = parseReading(value);
	return reading ? { ok: true, ...reading } : null;
}

const DAWN_LEAD_MS = 45 * 60 * 1000;
const DAWN_TAIL_MS = 50 * 60 * 1000;
const DUSK_LEAD_MS = 50 * 60 * 1000;
const DUSK_TAIL_MS = 45 * 60 * 1000;
const SOLAR_DAY_HALF_MS = 12 * 60 * 60 * 1000;

export function fallbackReading(): StoredReading {
	return { weather: "clear", sunrise: null, sunset: null };
}

export function sceneLabel(scene: Scene): string {
	const place = PLACE_LABEL[scene.place];
	return `${place}, ${TIME_LABEL[scene.time]}, ${scene.weather}`;
}

const WEATHER_ADJECTIVE: Record<Weather, string> = {
	clear: "clear",
	cloudy: "cloudy",
	rainy: "rainy",
	fog: "foggy",
};

const TIME_LABEL: Record<TimeOfDay, string> = {
	day: "day",
	"golden-hour": "golden hour",
	night: "night",
};
export { TIME_LABEL };

export const CAPTION_LABELS = {
	weather: Object.values(WEATHER_ADJECTIVE),
	time: Object.values(TIME_LABEL),
	place: Object.values(PLACE_LABEL),
};

/** The parts of a scene a visitor can change. */
export type SceneParts = Pick<Scene, "place" | "weather" | "time">;

/** The caption's words, as in "A rainy night at Smith Rock, OR." */
export function captionWords(scene: SceneParts): {
	weather: string;
	time: string;
	place: string;
} {
	return {
		weather: WEATHER_ADJECTIVE[scene.weather],
		time: TIME_LABEL[scene.time],
		place: PLACE_LABEL[scene.place],
	};
}

export function classifyWeather(code: number): Weather {
	if (code === 45 || code === 48) return "fog";
	if (isPrecipitation(code)) return "rainy";
	if (code === 2 || code === 3) return "cloudy";
	if (code === 0 || code === 1) return "clear";
	return "cloudy";
}

function isPrecipitation(code: number): boolean {
	if (code >= 51 && code <= 67) return true;
	if (code >= 71 && code <= 77) return true;
	if (code >= 80 && code <= 86) return true;
	return code >= 95 && code <= 99;
}

export function timeOfDay(
	nowMs: number,
	sunriseMs: number | null,
	sunsetMs: number | null,
): TimeOfDay {
	if (
		sunriseMs === null ||
		sunsetMs === null ||
		sunsetMs <= sunriseMs ||
		!Number.isFinite(nowMs) ||
		!Number.isFinite(sunriseMs) ||
		!Number.isFinite(sunsetMs) ||
		Math.abs(nowMs - (sunriseMs + sunsetMs) / 2) > SOLAR_DAY_HALF_MS
	) {
		return timeFromClock(new Date(nowMs));
	}
	if (nowMs >= sunriseMs - DAWN_LEAD_MS && nowMs < sunriseMs + DAWN_TAIL_MS) {
		return "golden-hour";
	}
	if (nowMs >= sunsetMs - DUSK_LEAD_MS && nowMs < sunsetMs + DUSK_TAIL_MS) {
		return "golden-hour";
	}
	if (nowMs >= sunriseMs + DAWN_TAIL_MS && nowMs < sunsetMs - DUSK_LEAD_MS) {
		return "day";
	}
	return "night";
}

export function timeFromClock(date: Date): TimeOfDay {
	const minutes = date.getHours() * 60 + date.getMinutes();
	if (minutes >= 5 * 60 && minutes < 7 * 60 + 30) return "golden-hour";
	if (minutes >= 7 * 60 + 30 && minutes < 17 * 60 + 30) return "day";
	if (minutes >= 17 * 60 + 30 && minutes < 20 * 60) return "golden-hour";
	return "night";
}
