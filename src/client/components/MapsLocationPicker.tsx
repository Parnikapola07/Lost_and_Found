/**
 * Google Maps Location Picker with Places API (New) AutocompleteSuggestion
 * and a full keyboard-accessible Campus Preset + Manual Lat/Lng fallback.
 * Strictly follows @vis.gl/react-google-maps conventions:
 * - Uses AdvancedMarker + mapId="DEMO_MAP_ID"
 * - Sets internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
 * - Never shadows global Map constructor
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
  Pin,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { MapPin, Search } from 'lucide-react';
import type { GeoLocation } from '../../models/types.js';

const CAMPUS_PRESETS: GeoLocation[] = [
  { lat: 17.4492, lng: 78.3914, label: 'Central Library, NIAT KKH' },
  { lat: 17.4483, lng: 78.3905, label: 'Student Canteen, NIAT KKH' },
  { lat: 17.4488, lng: 78.3921, label: 'Block A Academic Wing, NIAT KKH' },
  { lat: 17.4478, lng: 78.3896, label: 'Main Gate Parking, NIAT KKH' },
  { lat: 17.4499, lng: 78.3928, label: 'Sports Ground, NIAT KKH' },
];

interface MapsPickerProps {
  value: GeoLocation;
  onChange: (loc: GeoLocation) => void;
  idPrefix: string;
  errorText?: string;
}

interface PlacesPlaceLike {
  displayName?: string | null;
  formattedAddress?: string | null;
  location?: { lat: () => number; lng: () => number } | null;
  fetchFields: (opts: { fields: string[] }) => Promise<void>;
}

interface PlacesPredictionLike {
  placeId?: string;
  text: { text: string };
  toPlace: () => PlacesPlaceLike;
}

interface PlacesSuggestionLike {
  placePrediction?: PlacesPredictionLike;
}

type PlacesSessionTokenLike = object;

function PlacesAutocompleteBox({
  onSelectLocation,
  idPrefix,
}: {
  onSelectLocation: (loc: GeoLocation) => void;
  idPrefix: string;
}) {
  const placesLib = useMapsLibrary('places');
  const [queryText, setQueryText] = useState('');
  const [suggestions, setSuggestions] = useState<PlacesSuggestionLike[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const sessionTokenRef = useRef<PlacesSessionTokenLike | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!placesLib) return;
    const trimmed = queryText.trim();
    if (!trimmed) {
      setSuggestions([]);
      setSearchError(null);
      setIsLoading(false);
      lastFetchedKeyRef.current = null;
      return;
    }

    if (lastFetchedKeyRef.current === trimmed) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = trimmed;
      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib as unknown as {
        AutocompleteSessionToken: new () => PlacesSessionTokenLike;
        AutocompleteSuggestion: {
          fetchAutocompleteSuggestions: (req: {
            input: string;
            sessionToken: PlacesSessionTokenLike;
          }) => Promise<{ suggestions?: PlacesSuggestionLike[] }>;
        };
      };
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }
      setIsLoading(true);
      setSearchError(null);

      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: sessionTokenRef.current,
      })
        .then((res) => {
          if (cancelled) return;
          setSuggestions(res.suggestions ?? []);
          setIsLoading(false);
        })
        .catch(() => {
          if (cancelled) return;
          setSuggestions([]);
          setIsLoading(false);
          setSearchError('Places lookup unavailable. Use campus presets or coordinates below.');
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, queryText]);

  const handleSelect = useCallback(
    async (suggestion: PlacesSuggestionLike) => {
      if (!suggestion.placePrediction) return;
      try {
        const place = suggestion.placePrediction.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location'],
        });
        if (place.location) {
          onSelectLocation({
            lat: Number(place.location.lat().toFixed(6)),
            lng: Number(place.location.lng().toFixed(6)),
            label:
              place.displayName ||
              place.formattedAddress ||
              suggestion.placePrediction.text.text,
          });
        }
        setQueryText('');
        setSuggestions([]);
        sessionTokenRef.current = null;
      } catch {
        setSearchError('Could not load place coordinates. Try manual coordinates below.');
      }
    },
    [onSelectLocation],
  );

  return (
    <div className="space-y-2">
      <label
        htmlFor={`${idPrefix}-places-search`}
        className="block text-sm font-medium text-slate-800 dark:text-slate-200"
      >
        Search campus or street place (Google Places)
      </label>
      <div className="relative">
        <Search
          className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          id={`${idPrefix}-places-search`}
          type="text"
          value={queryText}
          onChange={(e) => setQueryText(e.target.value)}
          placeholder="Search building, landmark, or street..."
          className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        />
      </div>
      {isLoading && (
        <p className="text-xs text-slate-500 dark:text-slate-400">Searching places...</p>
      )}
      {searchError && (
        <p role="alert" className="text-xs text-amber-800 dark:text-amber-300">
          {searchError}
        </p>
      )}
      {suggestions.length > 0 && (
        <ul
          aria-label="Place suggestions"
          className="border border-slate-200 dark:border-slate-700 rounded-lg divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900 max-h-48 overflow-y-auto"
        >
          {suggestions.map((s) => {
            const pred = s.placePrediction;
            if (!pred) return null;
            return (
              <li key={pred.placeId || pred.text.text}>
                <button
                  type="button"
                  onClick={() => void handleSelect(s)}
                  className="w-full text-left px-3 py-2.5 min-h-[44px] text-sm text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  {pred.text.text}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function MapsLocationPicker({
  value,
  onChange,
  idPrefix,
  errorText,
}: MapsPickerProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const [showInteractiveMap, setShowInteractiveMap] = useState(Boolean(apiKey));

  return (
    <fieldset className="min-w-0 w-full space-y-4 border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-4 bg-slate-50/50 dark:bg-slate-900/50">
      <legend className="px-2 text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
        <MapPin className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
        <span>Location</span>
      </legend>

      {/* Keyboard-accessible campus quick-select buttons */}
      <div className="space-y-1.5">
        <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
          Campus quick-select (keyboard accessible)
        </span>
        <div className="flex flex-wrap gap-2">
          {CAMPUS_PRESETS.map((preset) => {
            const selected = value.label === preset.label;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => onChange(preset)}
                className={`px-3 py-2 min-h-[44px] max-w-full text-xs font-medium rounded-lg border transition-colors text-left whitespace-normal sm:whitespace-nowrap ${
                  selected
                    ? 'bg-blue-700 text-white border-blue-700'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {preset.label.replace(', NIAT KKH', '')}
              </button>
            );
          })}
        </div>
      </div>

      {/* Google Maps Interactive Picker (lazy-rendered when key present) */}
      {apiKey && showInteractiveMap ? (
        <APIProvider apiKey={apiKey} language="en" region="IN">
          <div className="space-y-3">
            <PlacesAutocompleteBox idPrefix={idPrefix} onSelectLocation={onChange} />
            <div className="h-56 w-full rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700">
              <GoogleMap
                center={{ lat: value.lat, lng: value.lng }}
                defaultZoom={16}
                mapId="DEMO_MAP_ID"
                gestureHandling="greedy"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                style={{ width: '100%', height: '100%' }}
                onClick={(ev) => {
                  const latLng = ev.detail.latLng;
                  if (latLng) {
                    onChange({
                      lat: Number(latLng.lat.toFixed(6)),
                      lng: Number(latLng.lng.toFixed(6)),
                      label: value.label || 'Pinned Campus Location',
                    });
                  }
                }}
              >
                <AdvancedMarker position={{ lat: value.lat, lng: value.lng }}>
                  <Pin background="#1d4ed8" glyphColor="#ffffff" borderColor="#1e3a8a" />
                </AdvancedMarker>
              </GoogleMap>
            </div>
            <button
              type="button"
              onClick={() => setShowInteractiveMap(false)}
              className="text-xs text-slate-600 dark:text-slate-400 underline hover:text-slate-900 dark:hover:text-slate-200"
            >
              Hide interactive map
            </button>
          </div>
        </APIProvider>
      ) : (
        apiKey && (
          <button
            type="button"
            onClick={() => setShowInteractiveMap(true)}
            className="px-3 py-2 min-h-[44px] text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Show interactive Google Map picker
          </button>
        )
      )}

      {/* Accessible Manual Location Label + Coordinates Fallback */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="md:col-span-1 min-w-0">
          <label
            htmlFor={`${idPrefix}-loc-label`}
            className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
          >
            Location name *
          </label>
          <input
            id={`${idPrefix}-loc-label`}
            type="text"
            required
            value={value.label}
            aria-invalid={Boolean(errorText)}
            aria-describedby={errorText ? `${idPrefix}-loc-error` : undefined}
            onChange={(e) => onChange({ ...value, label: e.target.value })}
            placeholder="e.g., Central Library"
            className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-loc-lat`}
            className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
          >
            Latitude (-90 to 90)
          </label>
          <input
            id={`${idPrefix}-loc-lat`}
            type="number"
            step="0.0001"
            min={-90}
            max={90}
            value={value.lat}
            onChange={(e) =>
              onChange({ ...value, lat: Number.parseFloat(e.target.value) || 0 })
            }
            className="w-full min-h-[44px] px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-loc-lng`}
            className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
          >
            Longitude (-180 to 180)
          </label>
          <input
            id={`${idPrefix}-loc-lng`}
            type="number"
            step="0.0001"
            min={-180}
            max={180}
            value={value.lng}
            onChange={(e) =>
              onChange({ ...value, lng: Number.parseFloat(e.target.value) || 0 })
            }
            className="w-full min-h-[44px] px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>
      </div>

      {errorText && (
        <p
          id={`${idPrefix}-loc-error`}
          role="alert"
          className="text-xs font-medium text-red-700 dark:text-red-400"
        >
          {errorText}
        </p>
      )}
    </fieldset>
  );
}
