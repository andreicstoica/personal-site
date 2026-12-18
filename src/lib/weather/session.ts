import {
	PLACES,
	type Place,
	parsePlace,
	parseReading,
	type StoredReading,
} from "./scene";

const PLACE_KEY = "oregon-banner-place-v1";
const READING_KEY = "oregon-banner-reading-v2";
/**
 * sessionStorage outlives a long-lived tab, so a reading saved on an earlier
 * day would place "now" after its sunset and paint night at noon.
 */
export const READING_MAX_AGE_MS = 30 * 60 * 1000;

export function randomPlace(): Place {
	const index = Math.floor(Math.random() * PLACES.length);
	return PLACES[index] ?? "painted-hills";
}

export type SessionStorage = Pick<Storage, "getItem" | "setItem">;
export type StorageReader = Pick<Storage, "getItem">;

export function loadOrCreatePlace(storage: SessionStorage): Place {
	const parsed = parsePlace(storage.getItem(PLACE_KEY));
	if (parsed) return parsed;
	const place = randomPlace();
	try {
		storage.setItem(PLACE_KEY, place);
	} catch {
		// Session storage can be blocked; the place still lasts for this page.
	}
	return place;
}

export function savePlace(storage: SessionStorage, place: Place): void {
	try {
		storage.setItem(PLACE_KEY, place);
	} catch {
		// Best-effort session cache.
	}
}

export function loadReading(
	storage: StorageReader,
	nowMs: number = Date.now(),
): StoredReading | null {
	const raw = storage.getItem(READING_KEY);
	if (raw === null) return null;
	try {
		const parsed: unknown = JSON.parse(raw);
		if (
			typeof parsed !== "object" ||
			parsed === null ||
			Array.isArray(parsed)
		) {
			return null;
		}
		const record = parsed as Record<string, unknown>;
		if (
			typeof record.savedAt !== "number" ||
			!Number.isFinite(record.savedAt)
		) {
			return null;
		}
		const reading = parseReading(record);
		if (!reading) return null;
		if (nowMs - record.savedAt > READING_MAX_AGE_MS || record.savedAt > nowMs) {
			return null;
		}
		return reading;
	} catch {
		return null;
	}
}

export function saveReading(
	storage: SessionStorage,
	reading: StoredReading,
	nowMs: number = Date.now(),
): void {
	try {
		storage.setItem(
			READING_KEY,
			JSON.stringify({ ...reading, savedAt: nowMs }),
		);
	} catch {
		// Best-effort session cache.
	}
}
