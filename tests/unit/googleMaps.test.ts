import fs from 'fs';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsPlaceUrl,
  getGoogleMapsConfig,
  loadGoogleMapsSdk,
  MINIMAL_PLACE_FIELDS,
} from '../../src/config/googleMaps';

function executeSiteMapsJs() {
  const code = fs.readFileSync(path.resolve(process.cwd(), 'site/maps.js'), 'utf8');
  new Function(code)();
}

describe('Google Maps & Places Integration Config and URL Helpers', () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    document.head.innerHTML = '';
    const w = window as unknown as Record<string, unknown>;
    delete w.google;
    delete w.gm_authFailure;
    delete w.__saGmapsInit;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('rejects missing or placeholder VITE_GOOGLE_MAPS_API_KEY values cleanly', () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', '');
    vi.stubEnv('VITE_GOOGLE_MAP_ID', '');
    expect(getGoogleMapsConfig()).toEqual({
      apiKey: '',
      mapId: 'DEMO_MAP_ID',
      isConfigured: false,
    });

    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', 'YOUR_GOOGLE_MAPS_API_KEY');
    vi.stubEnv('VITE_GOOGLE_MAP_ID', 'YOUR_GOOGLE_MAP_ID');
    expect(getGoogleMapsConfig().isConfigured).toBe(false);
    expect(getGoogleMapsConfig().mapId).toBe('DEMO_MAP_ID');
  });

  it('reads configured VITE_GOOGLE_MAPS_API_KEY and VITE_GOOGLE_MAP_ID', () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', 'AIzaTestMockKey12345');
    vi.stubEnv('VITE_GOOGLE_MAP_ID', 'abc123def456');

    expect(getGoogleMapsConfig()).toEqual({
      apiKey: 'AIzaTestMockKey12345',
      mapId: 'abc123def456',
      isConfigured: true,
    });
  });

  it('builds free Google Maps Directions and Place URLs using api=1 without Routes API', () => {
    const dirUrl = buildGoogleMapsDirectionsUrl({
      lat: 28.6139,
      lng: 77.209,
      placeId: 'ChIJ_SportsGround_123',
    });
    expect(dirUrl).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=28.613900%2C77.209000&destination_place_id=ChIJ_SportsGround_123'
    );

    const placeUrl = buildGoogleMapsPlaceUrl({
      lat: 28.6139,
      lng: 77.209,
      placeId: 'ChIJ_SportsGround_123',
    });
    expect(placeUrl).toBe(
      'https://www.google.com/maps/search/?api=1&query=28.613900%2C77.209000&query_place_id=ChIJ_SportsGround_123'
    );
  });

  it('requests strictly minimal Places fields and prevents duplicate SDK script injection', async () => {
    expect(MINIMAL_PLACE_FIELDS).toEqual([
      'id',
      'displayName',
      'formattedAddress',
      'location',
      'viewport',
    ]);

    await expect(loadGoogleMapsSdk('')).rejects.toThrow(/not configured/i);
    await expect(loadGoogleMapsSdk('YOUR_GOOGLE_MAPS_API_KEY')).rejects.toThrow(/not configured/i);

    const p1 = loadGoogleMapsSdk('AIzaTestMockKey12345');
    const p2 = loadGoogleMapsSdk('AIzaTestMockKey12345');

    const scripts = document.querySelectorAll('script[data-sa-google-maps="1"]');
    expect(scripts).toHaveLength(1);
    expect(scripts[0].getAttribute('src')).toContain('libraries=maps,marker,places');
    expect(scripts[0].getAttribute('src')).toContain('loading=async');

    const w = window as unknown as {
      google?: { maps?: { importLibrary?: () => Promise<void> } };
      __saGmapsInit?: () => void;
    };
    w.google = { maps: { importLibrary: async () => undefined } };
    w.__saGmapsInit?.();

    await expect(Promise.all([p1, p2])).resolves.toEqual([undefined, undefined]);
  });
});

describe('Public site/maps.js Google Maps & Places API (New) picker', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    document.head.innerHTML = '';
    const w = window as unknown as Record<string, unknown>;
    delete w.SA_CONFIG;
    delete w.SA_SELECTED_PLACE;
    delete w.google;
    delete w.gm_authFailure;
    delete w.__saGoogleMapsReady;
  });

  it('shows graceful fallback message when API key is missing and never injects Google script', () => {
    const w = window as unknown as Record<string, unknown>;
    w.SA_CONFIG = { GOOGLE_MAPS_API_KEY: '' };

    document.body.innerHTML = `
      <div id="sa-places-search-wrap" style="display:flex"><div id="sa-places-search-box"></div></div>
      <div id="sa-fallback-ground-wrap" style="display:none"><input id="sa-ground-input" value="" /></div>
      <div id="sa-map-picker"></div>
      <p id="sa-place-status"></p>
    `;

    executeSiteMapsJs();
    document.dispatchEvent(new Event('DOMContentLoaded'));

    expect(document.querySelectorAll('script[data-sa-google-maps="1"]')).toHaveLength(0);
    expect(document.getElementById('sa-map-picker')?.textContent).toMatch(/browser API key is configured/i);
    expect(document.getElementById('sa-places-search-wrap')?.style.display).toBe('none');
    expect(document.getElementById('sa-fallback-ground-wrap')?.style.display).toBe('flex');
  });

  it('mounts PlaceAutocompleteElement, fetches minimal fields once per selection, switches markers, and clears cleanly', async () => {
    const w = window as unknown as Record<string, unknown>;
    w.SA_CONFIG = {
      GOOGLE_MAPS_API_KEY: 'AIzaTestLiveKeyMock',
      GOOGLE_MAP_ID: 'prod_map_id_1',
    };

    const setCenterSpy = vi.fn();
    const setZoomSpy = vi.fn();
    const fitBoundsSpy = vi.fn();
    const fetchFieldsSpy1 = vi.fn().mockResolvedValue(undefined);
    const fetchFieldsSpy2 = vi.fn().mockResolvedValue(undefined);
    const createdMarkers: Array<{ position: unknown; map: unknown }> = [];

    class MockMap {
      setCenter = setCenterSpy;
      setZoom = setZoomSpy;
      fitBounds = fitBoundsSpy;
      getZoom = () => 15;
      addListener = vi.fn();
    }

    class MockPinElement {
      element = document.createElement('div');
    }

    class MockAdvancedMarkerElement {
      position: unknown;
      map: unknown;
      constructor(opts: { position?: unknown; map?: unknown }) {
        this.position = opts.position;
        this.map = opts.map;
        createdMarkers.push(this);
      }
      addListener = vi.fn();
    }

    class MockPlaceAutocompleteElement extends HTMLElement {
      locationBias: unknown;
    }
    if (!customElements.get('gmp-place-autocomplete')) {
      customElements.define('gmp-place-autocomplete', MockPlaceAutocompleteElement);
    }

    w.google = {
      maps: {
        ColorScheme: { DARK: 'DARK', LIGHT: 'LIGHT' },
        event: { addListenerOnce: (_m: unknown, _ev: string, fn: () => void) => fn() },
        importLibrary: vi.fn(async (name: string) => {
          if (name === 'maps') return { Map: MockMap, ColorScheme: { DARK: 'DARK', LIGHT: 'LIGHT' } };
          if (name === 'marker')
            return {
              AdvancedMarkerElement: MockAdvancedMarkerElement,
              PinElement: MockPinElement,
            };
          if (name === 'places') return { PlaceAutocompleteElement: MockPlaceAutocompleteElement };
          return {};
        }),
      },
    };

    document.body.innerHTML = `
      <div id="sa-places-search-wrap" style="display:flex"><div id="sa-places-search-box"></div></div>
      <div id="sa-fallback-ground-wrap" style="display:none"><input id="sa-ground-input" value="" /></div>
      <div id="sa-map-picker"></div>
      <div id="sa-selected-place-card">
        <span id="sa-selected-badge"></span>
        <div id="sa-selected-name"></div>
        <div id="sa-selected-address"></div>
        <a id="sa-get-directions" href="#">DIR</a>
        <button id="sa-clear-pin" type="button">CLEAR</button>
      </div>
      <p id="sa-place-status"></p>
    `;

    executeSiteMapsJs();
    document.dispatchEvent(new Event('DOMContentLoaded'));

    await vi.waitFor(() => {
      expect(document.querySelector('#sa-places-search-box gmp-place-autocomplete')).not.toBeNull();
    });

    const ac = document.querySelector('#sa-places-search-box gmp-place-autocomplete')!;
    const mockPlace1 = {
      id: 'place_rohini_01',
      displayName: 'Rohini Sports Complex',
      formattedAddress: 'Sector 9, Rohini, New Delhi, Delhi 110085',
      location: { lat: () => 28.7158, lng: () => 77.1142 },
      viewport: { north: 28.72, south: 28.71, east: 77.12, west: 77.11 },
      fetchFields: fetchFieldsSpy1,
    };

    const ev1 = new Event('gmp-select') as Event & { placePrediction?: unknown };
    ev1.placePrediction = { toPlace: () => mockPlace1 };
    ac.dispatchEvent(ev1);

    await vi.waitFor(() => {
      expect(document.getElementById('sa-selected-name')?.textContent).toBe('Rohini Sports Complex');
    });

    expect(fetchFieldsSpy1).toHaveBeenCalledTimes(1);
    expect(fetchFieldsSpy1).toHaveBeenCalledWith({
      fields: ['id', 'displayName', 'formattedAddress', 'location', 'viewport'],
    });
    expect((document.getElementById('sa-ground-input') as HTMLInputElement).value).toBe(
      'Rohini Sports Complex'
    );
    expect(document.getElementById('sa-selected-badge')?.textContent).toContain(
      'COORDINATOR CONFIRMS AVAILABILITY'
    );
    expect((document.getElementById('sa-get-directions') as HTMLAnchorElement).href).toContain(
      'https://www.google.com/maps/dir/?api=1&destination=28.715800%2C77.114200'
    );
    expect(fitBoundsSpy).toHaveBeenCalledTimes(1);
    expect(createdMarkers[0].position).toEqual({ lat: 28.7158, lng: 77.1142 });

    // Re-selecting the exact same place must NOT trigger duplicate fetchFields
    ac.dispatchEvent(ev1);
    expect(fetchFieldsSpy1).toHaveBeenCalledTimes(1);

    // Selecting a different ground updates marker & card cleanly
    const mockPlace2 = {
      id: 'place_jln_02',
      displayName: 'Jawaharlal Nehru Stadium',
      formattedAddress: 'Pragati Vihar, New Delhi, Delhi 110003',
      location: { lat: () => 28.5828, lng: () => 77.2344 },
      viewport: undefined,
      fetchFields: fetchFieldsSpy2,
    };
    const ev2 = new Event('gmp-select') as Event & { placePrediction?: unknown };
    ev2.placePrediction = { toPlace: () => mockPlace2 };
    ac.dispatchEvent(ev2);

    await vi.waitFor(() => {
      expect(document.getElementById('sa-selected-name')?.textContent).toBe(
        'Jawaharlal Nehru Stadium'
      );
    });
    expect(createdMarkers[0].position).toEqual({ lat: 28.5828, lng: 77.2344 });
    expect(setCenterSpy).toHaveBeenCalledWith({ lat: 28.5828, lng: 77.2344 });

    // Clearing pin removes marker and resets selected card state
    document.getElementById('sa-clear-pin')?.click();
    expect(createdMarkers[0].map).toBeNull();
    expect(w.SA_SELECTED_PLACE).toBeNull();
  });
});
