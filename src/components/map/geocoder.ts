// src/components/map/geocoder.ts
// Place search for the map picker.
//
// Default provider is the public OpenStreetMap Nominatim service. Its usage
// policy (https://operations.osmfoundation.org/policies/nominatim/) matters:
//   - max 1 request/second for the whole application (all users combined)
//   - NO search-as-you-type / autocomplete — search only on explicit submit
//   - results should be cached; the app must be identifiable
// It is a free, donated service not meant for heavy production traffic. For
// production, point VITE_GEOCODER_URL at a commercial or self-hosted
// Nominatim-compatible endpoint.

import { ENV } from "@/core/config/env";

export interface PlaceResult {
    id    : string;
    label : string;
    lat   : number;
    lng   : number;
}

interface NominatimItem {
    place_id    : number | string;
    display_name: string;
    lat         : string;
    lon         : string;
}

const MIN_INTERVAL_MS = 1100;           // stay safely above 1 req/s
let lastRequestAt = 0;
const cache = new Map<string, PlaceResult[]>();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function searchPlaces(
    query : string,
    signal?: AbortSignal,
): Promise<PlaceResult[]> {
    const q = query.trim();
    if (q.length < 3) return [];

    const key = q.toLowerCase();
    const hit = cache.get(key);
    if (hit) return hit;

    // Client-side throttle shared by every picker instance.
    const wait = lastRequestAt + MIN_INTERVAL_MS - Date.now();
    if (wait > 0) await sleep(wait);
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    lastRequestAt = Date.now();

    const params = new URLSearchParams({
        q,
        format: "jsonv2",
        limit : "6",
    });
    if (ENV.GEOCODER_EMAIL)        params.set("email", ENV.GEOCODER_EMAIL);
    if (ENV.GEOCODER_COUNTRY_CODES) params.set("countrycodes", ENV.GEOCODER_COUNTRY_CODES);

    const res = await fetch(`${ENV.GEOCODER_URL}?${params}`, {
        signal,
        headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`Search failed (${res.status})`);

    const items = (await res.json()) as NominatimItem[];
    const results = items
        .map((i) => ({
            id   : String(i.place_id),
            label: i.display_name,
            lat  : Number(i.lat),
            lng  : Number(i.lon),
        }))
        .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng));

    cache.set(key, results);
    return results;
}