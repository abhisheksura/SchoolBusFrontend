// core/config/env.ts
// Typed access to Vite env variables and app-wide constants.
// Import from here rather than reading import.meta.env directly in modules.

export const ENV = {
    API_BASE_URL: import.meta.env.VITE_API_BASE_URL as string ?? "http://127.0.0.1:8000/api/v1",
    APP_NAME: import.meta.env.VITE_APP_NAME as string ?? "BusTracker",
    IS_PROD: import.meta.env.PROD as boolean,

    // ── Map / location picker ────────────────────────────────────────────────
    // Defaults use public OpenStreetMap services, which are fine for development
    // and light use only. For production set your own tile + geocoder providers.
    MAP_TILE_URL: (import.meta.env.VITE_MAP_TILE_URL as string | undefined)
        ?? "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    MAP_TILE_ATTRIBUTION: (import.meta.env.VITE_MAP_TILE_ATTRIBUTION as string | undefined)
        ?? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    GEOCODER_URL: (import.meta.env.VITE_GEOCODER_URL as string | undefined)
        ?? "https://nominatim.openstreetmap.org/search",
    /** Contact email sent to Nominatim so OSM can reach you instead of blocking you. */
    GEOCODER_EMAIL: import.meta.env.VITE_GEOCODER_EMAIL as string | undefined,
    /** Comma-separated ISO codes to restrict search, e.g. "in". */
    GEOCODER_COUNTRY_CODES: (import.meta.env.VITE_GEOCODER_COUNTRY_CODES as string | undefined) ?? "in",
    MAP_DEFAULT_CENTER: [17.385, 78.4867] as [number, number],   // Hyderabad
    MAP_DEFAULT_ZOOM: 12,
} as const;

export const PAGE_SIZE = 20;

export const QUERY_STALE_TIME = 2 * 60 * 1000;     // 2 min
export const QUERY_GC_TIME    = 10 * 60 * 1000;    // 10 min