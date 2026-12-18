import type { APIRoute } from "astro";
import { DEFAULT_COORDS, resolveCoordinates } from "../../lib/weather/location";
import { classifyWeather, type WeatherApi } from "../../lib/weather/scene";

export const prerender = false;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseOpenMeteo(value: unknown): {
	weatherCode: number;
	sunriseSec: number;
	sunsetSec: number;
} | null {
	if (!isRecord(value) || !isRecord(value.current) || !isRecord(value.daily)) {
		return null;
	}
	const weatherCode = value.current.weather_code;
	const sunrise = value.daily.sunrise;
	const sunset = value.daily.sunset;
	if (typeof weatherCode !== "number" || !Number.isFinite(weatherCode)) {
		return null;
	}
	if (!Array.isArray(sunrise) || !Array.isArray(sunset)) return null;
	const sunriseSec = sunrise[0];
	const sunsetSec = sunset[0];
	if (
		typeof sunriseSec !== "number" ||
		!Number.isFinite(sunriseSec) ||
		typeof sunsetSec !== "number" ||
		!Number.isFinite(sunsetSec)
	) {
		return null;
	}
	return { weatherCode, sunriseSec, sunsetSec };
}

function unavailable(): Response {
	const body: WeatherApi = { ok: false };
	return Response.json(body, {
		status: 503,
		headers: { "Cache-Control": "no-store" },
	});
}

export const GET: APIRoute = async ({ request }) => {
	const coords =
		resolveCoordinates(request) ??
		// Dev has no Vercel IP headers; fall back so the banner shows real weather.
		(import.meta.env.DEV ? DEFAULT_COORDS : null);
	if (coords === null) return unavailable();
	const { latitude, longitude } = coords;

	const url = new URL("https://api.open-meteo.com/v1/forecast");
	url.searchParams.set("latitude", String(latitude));
	url.searchParams.set("longitude", String(longitude));
	url.searchParams.set("current", "weather_code");
	url.searchParams.set("daily", "sunrise,sunset");
	url.searchParams.set("forecast_days", "1");
	url.searchParams.set("timezone", "auto");
	url.searchParams.set("timeformat", "unixtime");

	try {
		const response = await fetch(url, { signal: AbortSignal.timeout(4000) });
		if (!response.ok) return unavailable();
		const payload: unknown = await response.json();
		const parsed = parseOpenMeteo(payload);
		if (!parsed) return unavailable();
		const body: WeatherApi = {
			ok: true,
			weather: classifyWeather(parsed.weatherCode),
			sunrise: parsed.sunriseSec * 1000,
			sunset: parsed.sunsetSec * 1000,
		};
		return Response.json(body, {
			status: 200,
			headers: { "Cache-Control": "no-store" },
		});
	} catch {
		return unavailable();
	}
};
