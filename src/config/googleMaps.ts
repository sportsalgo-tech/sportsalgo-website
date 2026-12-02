/**
 * SportsAlgo — Shared Google Maps & Places API (New) Configuration and Lazy Loader
 *
 * Uses strictly:
 * - Maps JavaScript API (AdvancedMarkerElement, Map ID)
 * - Places API (New) (PlaceAutocompleteElement, minimal fetchFields)
 *
 * Directions & external map links use free Google Maps URLs (`api=1`), avoiding Routes/Geocoding billing.
 */

export const DELHI_NCR_CENTER = {
  lat: 28.6139,
  lng: 77.209,
} as const;

export const MINIMAL_PLACE_FIELDS = [
  'id',
  'displayName',
  'formattedAddress',
  'location',
  'viewport',
] as const;

export interface SelectedGroundPlace {
  placeId?: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  source: 'google_places' | 'map_pin' | 'geolocation';
}

const PLACEHOLDER_TOKENS = [
  'YOUR_GOOGLE_MAPS',
  'YOUR_GOOGLE_MAP_ID',
  'REPLACE_WITH',
  'EXAMPLE_KEY',
];

function cleanConfigValue(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim().replace(/^["']|["']$/g, '');
  if (!trimmed) return '';
  for (const token of PLACEHOLDER_TOKENS) {
    if (trimmed.includes(token)) {
      return '';
    }
  }
  return trimmed;
}

export function getGoogleMapsConfig(): {
  apiKey: string;
  mapId: string;
  isConfigured: boolean;
} {
  const apiKey = cleanConfigValue(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);
  const mapId = cleanConfigValue(import.meta.env.VITE_GOOGLE_MAP_ID);
  return {
    apiKey,
    mapId: mapId || 'DEMO_MAP_ID',
    isConfigured: Boolean(apiKey),
  };
}

export function buildGoogleMapsDirectionsUrl(place: {
  lat: number;
  lng: number;
  placeId?: string;
}): string {
  const lat = place.lat.toFixed(6);
  const lng = place.lng.toFixed(6);
  let url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lng}`)}`;
  if (place.placeId) {
    url += `&destination_place_id=${encodeURIComponent(place.placeId)}`;
  }
  return url;
}

export function buildGoogleMapsPlaceUrl(place: {
  lat: number;
  lng: number;
  placeId?: string;
}): string {
  const lat = place.lat.toFixed(6);
  const lng = place.lng.toFixed(6);
  let url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`;
  if (place.placeId) {
    url += `&query_place_id=${encodeURIComponent(place.placeId)}`;
  }
  return url;
}

let sharedLoadPromise: Promise<void> | null = null;

/**
 * Shared singleton lazy loader for Google Maps JS API (`v=weekly`, `loading=async`).
 * Prevents duplicate SDK script injections across React Strict Mode or repeated renders.
 */
export function loadGoogleMapsSdk(apiKey: string): Promise<void> {
  const key = cleanConfigValue(apiKey);
  if (!key) {
    return Promise.reject(new Error('Google Maps API key is not configured.'));
  }

  const gWin = window as unknown as {
    google?: { maps?: { importLibrary?: (name: string) => Promise<unknown> } };
    gm_authFailure?: () => void;
    __saGmapsInit?: () => void;
  };

  if (gWin.google?.maps?.importLibrary) {
    return Promise.resolve();
  }

  if (sharedLoadPromise) {
    return sharedLoadPromise;
  }

  sharedLoadPromise = new Promise<void>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-sa-google-maps="1"]'
    );
    if (existingScript) {
      const checkReady = () => {
        if (gWin.google?.maps?.importLibrary) {
          resolve();
        } else {
          setTimeout(checkReady, 50);
        }
      };
      checkReady();
      return;
    }

    const prevAuthFailure = gWin.gm_authFailure;
    gWin.gm_authFailure = () => {
      if (typeof prevAuthFailure === 'function') {
        prevAuthFailure();
      }
      sharedLoadPromise = null;
      reject(
        new Error(
          'Google Maps authorization failed. Verify API key restrictions and enabled APIs in Google Cloud Console.'
        )
      );
    };

    gWin.__saGmapsInit = () => {
      if (gWin.google?.maps?.importLibrary) {
        resolve();
      } else {
        sharedLoadPromise = null;
        reject(new Error('Google Maps JavaScript API initialized without importLibrary support.'));
      }
    };

    const script = document.createElement('script');
    script.setAttribute('data-sa-google-maps', '1');
    script.async = true;
    script.defer = true;
    script.src =
      `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}` +
      '&libraries=maps,marker,places&v=weekly&loading=async&callback=__saGmapsInit';

    script.onerror = () => {
      sharedLoadPromise = null;
      reject(new Error('Network error while loading Google Maps JavaScript API.'));
    };

    document.head.appendChild(script);
  });

  return sharedLoadPromise;
}
