// src/components/map/LocationPicker.tsx
// Map-based latitude/longitude picker with place search.
//
//   - click the map            → drops/moves the pin, reports lat/lng
//   - drag the pin             → reports the new lat/lng
//   - search box (Enter/button)→ lists matches; choosing one moves the pin
//   - `value` changes from outside (e.g. typed coordinates) re-centre the map
//
// Controlled component: it holds no coordinate state of its own.

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import {
    MapContainer,
    Marker,
    TileLayer,
    useMap,
    useMapEvents,
} from "react-leaflet";
import { Loader2, MapPin, Search } from "lucide-react";

import "leaflet/dist/leaflet.css";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon   from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

import { ENV } from "@/core/config/env";
import { searchPlaces, type PlaceResult } from "./geocoder";

// Vite does not resolve Leaflet's default marker image paths — set them explicitly.
const PIN_ICON = L.icon({
    iconUrl      : markerIcon,
    iconRetinaUrl: markerIcon2x,
    shadowUrl    : markerShadow,
    iconSize     : [25, 41],
    iconAnchor   : [12, 41],
    popupAnchor  : [1, -34],
    shadowSize   : [41, 41],
});

export interface LatLng {
    lat: number;
    lng: number;
}

interface LocationPickerProps {
    /** Current pin; null/undefined when nothing is picked yet. */
    value    ?: LatLng | null;
    onChange  : (point: LatLng) => void;
    disabled ?: boolean;
    heightClassName?: string;
}

const PICKED_ZOOM = 16;
const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

// ── Map helpers (must render inside <MapContainer>) ──────────────────────────

const ClickToPin: React.FC<{ onPick: (p: LatLng) => void; disabled: boolean }> = ({
    onPick,
    disabled,
}) => {
    useMapEvents({
        click(e) {
            if (!disabled) onPick({ lat: e.latlng.lat, lng: e.latlng.lng });
        },
    });
    return null;
};

/** Moves the view when the pin changes from outside the map (search / typed). */
const FlyToValue: React.FC<{ value: LatLng | null; consumeMapPick: () => boolean }> = ({
    value,
    consumeMapPick,
}) => {
    const map = useMap();
    const lat = value?.lat;
    const lng = value?.lng;

    useEffect(() => {
        if (lat == null || lng == null) return;
        if (consumeMapPick()) return;   // change came from a click/drag on the map itself
        map.flyTo([lat, lng], Math.max(map.getZoom(), PICKED_ZOOM), { duration: 0.6 });
    }, [lat, lng, map, consumeMapPick]);

    return null;
};

/** The picker usually mounts inside an animating modal; fix Leaflet's size. */
const FixSize: React.FC = () => {
    const map = useMap();
    useEffect(() => {
        const t = setTimeout(() => map.invalidateSize(), 250);
        return () => clearTimeout(t);
    }, [map]);
    return null;
};

// ── Component ────────────────────────────────────────────────────────────────

export const LocationPicker: React.FC<LocationPickerProps> = ({
    value,
    onChange,
    disabled = false,
    heightClassName = "h-72",
}) => {
    const [query,     setQuery]     = useState("");
    const [results,   setResults]   = useState<PlaceResult[] | null>(null);
    const [searching, setSearching] = useState(false);
    const [error,     setError]     = useState<string | null>(null);

    const abortRef   = useRef<AbortController | null>(null);
    const fromMapRef = useRef(false);   // pin moved by click/drag → don't re-fly

    const hasPin = !!value && Number.isFinite(value.lat) && Number.isFinite(value.lng);
    const pin    = hasPin ? value! : null;

    const initialCenter = useMemo<[number, number]>(
        () => (pin ? [pin.lat, pin.lng] : ENV.MAP_DEFAULT_CENTER),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [],                              // only the first render decides the initial view
    );

    useEffect(() => () => abortRef.current?.abort(), []);

    const consumeMapPick = useCallback(() => {
        const was = fromMapRef.current;
        fromMapRef.current = false;
        return was;
    }, []);

    const pickFromMap = useCallback(
        (p: LatLng) => {
            fromMapRef.current = true;
            onChange({ lat: round6(p.lat), lng: round6(p.lng) });
        },
        [onChange],
    );

    const runSearch = async () => {
        const q = query.trim();
        if (q.length < 3) {
            setError("Type at least 3 characters to search.");
            return;
        }
        abortRef.current?.abort();
        const ctrl = new AbortController();
        abortRef.current = ctrl;

        setSearching(true);
        setError(null);
        try {
            const found = await searchPlaces(q, ctrl.signal);
            setResults(found);
            if (found.length === 0) setError("No places found. Try a more specific name.");
        } catch (e) {
            if ((e as Error).name === "AbortError") return;
            setResults(null);
            setError("Search is unavailable right now. You can still click the map.");
        } finally {
            if (abortRef.current === ctrl) setSearching(false);
        }
    };

    const choose = (r: PlaceResult) => {
        fromMapRef.current = false;      // let the map fly to it
        onChange({ lat: round6(r.lat), lng: round6(r.lng) });
        setResults(null);
    };

    return (
        <div className="space-y-2">
            {/* ── Search ─────────────────────────────────────────────── */}
            <div className="relative">
                <div className="flex gap-2">
                    <div className="relative flex-1">
                        <Search
                            size={15}
                            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                            type="text"
                            value={query}
                            disabled={disabled}
                            placeholder="Search a place or address…"
                            onChange={(e) => setQuery(e.target.value)}
                            onKeyDown={(e) => {
                                // Enter must search, not submit the surrounding stop form.
                                if (e.key === "Enter") {
                                    e.preventDefault();
                                    void runSearch();
                                }
                            }}
                            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-800 outline-none transition-all placeholder:text-slate-400 focus:border-yellow-400 focus:ring-2 focus:ring-yellow-500/20 disabled:cursor-not-allowed disabled:bg-slate-50"
                        />
                    </div>
                    <button
                        type="button"
                        onClick={() => void runSearch()}
                        disabled={disabled || searching}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-4 text-sm font-semibold text-white transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {searching ? <Loader2 size={14} className="animate-spin" /> : "Search"}
                    </button>
                </div>

                {results && results.length > 0 && (
                    <ul className="absolute inset-x-0 top-full z-[1100] mt-1 max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                        {results.map((r) => (
                            <li key={r.id}>
                                <button
                                    type="button"
                                    onClick={() => choose(r)}
                                    className="flex w-full items-start gap-2 px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50"
                                >
                                    <MapPin size={13} className="mt-0.5 shrink-0 text-blue-500" />
                                    <span>{r.label}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
            {error && <p className="text-xs text-amber-600">{error}</p>}

            {/* ── Map ────────────────────────────────────────────────── */}
            <div
                className={`relative isolate z-0 overflow-hidden rounded-xl border border-slate-200 ${heightClassName} ${
                    disabled ? "opacity-60" : ""
                }`}
            >
                <MapContainer
                    center={initialCenter}
                    zoom={pin ? PICKED_ZOOM : ENV.MAP_DEFAULT_ZOOM}
                    scrollWheelZoom
                    className="h-full w-full"
                >
                    <TileLayer
                        url={ENV.MAP_TILE_URL}
                        attribution={ENV.MAP_TILE_ATTRIBUTION}
                        maxZoom={19}
                    />
                    <FixSize />
                    <ClickToPin onPick={pickFromMap} disabled={disabled} />
                    <FlyToValue value={pin} consumeMapPick={consumeMapPick} />
                    {pin && (
                        <Marker
                            position={[pin.lat, pin.lng]}
                            icon={PIN_ICON}
                            draggable={!disabled}
                            eventHandlers={{
                                dragend(e) {
                                    const ll = (e.target as L.Marker).getLatLng();
                                    pickFromMap({ lat: ll.lat, lng: ll.lng });
                                },
                            }}
                        />
                    )}
                </MapContainer>
            </div>

            <p className="text-xs text-slate-400">
                {pin
                    ? `Pinned at ${pin.lat.toFixed(6)}, ${pin.lng.toFixed(6)} — click the map or drag the pin to adjust.`
                    : "Click the map to drop a pin, or search for a place."}
            </p>
        </div>
    );
};

export default LocationPicker;