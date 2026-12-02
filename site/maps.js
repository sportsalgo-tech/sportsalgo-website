/*
 * SportsAlgo — Google Maps JavaScript API & Places API (New) Ground Picker
 *
 * Mounts lazily into <div id="sa-map-picker"> when a visitor selects "Another ground" on /book.
 * Uses strictly:
 *   - Maps JavaScript API (`google.maps.importLibrary('maps')`, `importLibrary('marker')`)
 *   - Places API (New) (`PlaceAutocompleteElement`, minimal `fetchFields`)
 *   - Free Google Maps URLs (`api=1`) for "Get Directions" and "Open in Google Maps"
 *
 * Chosen ground state is stored in:
 *   window.SA_SELECTED_PLACE = { placeId, name, address, lat, lng, source }
 */
(function () {
  'use strict';

  var DELHI_NCR = { lat: 28.6139, lng: 77.209 };
  var AUTH_TIMEOUT_MS = 12000;
  var MINIMAL_FIELDS = ['id', 'displayName', 'formattedAddress', 'location', 'viewport'];
  var PLACEHOLDER_MARKERS = ['YOUR_GOOGLE_MAPS', 'YOUR_GOOGLE_MAP_ID', 'REPLACE_WITH', 'EXAMPLE_KEY'];

  var sdkLoadPromise = null;
  var authFailed = false;
  var lastFetchedPlaceId = null;
  var cachedPlaceData = null;

  window.SA_SELECTED_PLACE = window.SA_SELECTED_PLACE || null;

  function cleanConfigString(val) {
    if (!val || typeof val !== 'string') { return ''; }
    var trimmed = val.trim().replace(/^["']|["']$/g, '');
    if (!trimmed) { return ''; }
    for (var i = 0; i < PLACEHOLDER_MARKERS.length; i++) {
      if (trimmed.indexOf(PLACEHOLDER_MARKERS[i]) !== -1) { return ''; }
    }
    return trimmed;
  }

  function getConfig() {
    var cfg = (typeof window !== 'undefined' && window.SA_CONFIG) || {};
    return {
      apiKey: cleanConfigString(cfg.GOOGLE_MAPS_API_KEY),
      mapId: cleanConfigString(cfg.GOOGLE_MAP_ID) || 'DEMO_MAP_ID'
    };
  }

  function buildDirectionsUrl(p) {
    var coords = p.lat.toFixed(6) + ',' + p.lng.toFixed(6);
    var url = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(coords);
    if (p.placeId) {
      url += '&destination_place_id=' + encodeURIComponent(p.placeId);
    }
    return url;
  }

  function buildOpenMapsUrl(p) {
    var coords = p.lat.toFixed(6) + ',' + p.lng.toFixed(6);
    var url = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(coords);
    if (p.placeId) {
      url += '&query_place_id=' + encodeURIComponent(p.placeId);
    }
    return url;
  }

  function injectStyles() {
    if (document.getElementById('sa-gmaps-styles')) { return; }
    var style = document.createElement('style');
    style.id = 'sa-gmaps-styles';
    style.textContent =
      '#sa-map-picker{position:relative;z-index:0;isolation:isolate}' +
      '#sa-places-search-box gmp-place-autocomplete{' +
        'display:block;width:100%;max-width:100%;box-sizing:border-box;' +
        'border:1px solid rgba(var(--ink),0.14);border-radius:12px;' +
        'background-color:var(--field);color-scheme:dark;--gmpx-color-surface:var(--field);' +
        '--gmpx-color-on-surface:var(--fg);--gmpx-color-primary:#C41E1E;' +
        '--gmpx-font-family-base:Inter,sans-serif;--gmpx-font-size-base:15px;' +
      '}' +
      'html[data-theme="light"] #sa-places-search-box gmp-place-autocomplete{' +
        'color-scheme:light;--gmpx-color-surface:#FAFAFB;--gmpx-color-on-surface:#111111;' +
      '}' +
      '#sa-places-search-box gmp-place-autocomplete:focus-within{border-color:#C41E1E}' +
      '#sa-selected-place-card{' +
        'display:none;flex-direction:column;gap:10px;padding:14px 16px;border-radius:14px;' +
        'border:1px solid rgba(var(--ink),0.12);background-color:var(--card);max-width:100%;box-sizing:border-box;' +
      '}' +
      '#sa-selected-place-card[data-active="1"]{display:flex}';
    document.head.appendChild(style);
  }

  function setStatus(text, isError) {
    var statusEl = document.getElementById('sa-place-status');
    if (!statusEl) { return; }
    statusEl.textContent = text;
    statusEl.style.color = isError ? '#E05252' : 'var(--subtle)';
  }

  function renderSelectedCard(p) {
    window.SA_SELECTED_PLACE = p || null;

    var openBtn = document.getElementById('sa-open-maps');
    var card = document.getElementById('sa-selected-place-card');
    var nameEl = document.getElementById('sa-selected-name');
    var addrEl = document.getElementById('sa-selected-address');
    var badgeEl = document.getElementById('sa-selected-badge');
    var dirBtn = document.getElementById('sa-get-directions');
    var cardOpenBtn = document.getElementById('sa-card-open-maps');

    if (!p || typeof p.lat !== 'number' || typeof p.lng !== 'number') {
      if (openBtn) { openBtn.href = 'https://www.google.com/maps'; }
      if (card) { card.removeAttribute('data-active'); }
      setStatus('No pin yet. Search above, tap on the map, or type the ground name — our coordinator confirms slot availability.');
      return;
    }

    var placeUrl = buildOpenMapsUrl(p);
    var dirUrl = buildDirectionsUrl(p);

    if (openBtn) { openBtn.href = placeUrl; }
    if (dirBtn) { dirBtn.href = dirUrl; }
    if (cardOpenBtn) { cardOpenBtn.href = placeUrl; }

    if (nameEl) { nameEl.textContent = p.name || 'Selected sports ground'; }
    if (addrEl) {
      addrEl.textContent = p.address
        ? p.address
        : 'Coordinates: ' + p.lat.toFixed(5) + ', ' + p.lng.toFixed(5);
    }
    if (badgeEl) {
      badgeEl.textContent =
        p.source === 'google_places'
          ? 'GOOGLE MAPS LOCATION · COORDINATOR CONFIRMS AVAILABILITY'
          : p.source === 'geolocation'
            ? 'DEVICE GPS LOCATION PIN'
            : 'CUSTOM MAP PIN';
    }
    if (card) { card.setAttribute('data-active', '1'); }

    var summary = p.name || 'Pinned ground';
    if (p.address && p.address !== p.name) {
      summary += ' — ' + p.address;
    }
    setStatus('Pinned: ' + summary);
  }

  function loadGoogleMapsApi(apiKey) {
    if (authFailed) {
      return Promise.reject(new Error('auth_failed'));
    }
    if (window.google && window.google.maps && window.google.maps.importLibrary) {
      return Promise.resolve();
    }
    if (sdkLoadPromise) {
      return sdkLoadPromise;
    }

    sdkLoadPromise = new Promise(function (resolve, reject) {
      var settled = false;
      var timeoutId = setTimeout(function () {
        if (settled) { return; }
        settled = true;
        sdkLoadPromise = null;
        reject(new Error('timeout'));
      }, AUTH_TIMEOUT_MS);

      window.gm_authFailure = function () {
        authFailed = true;
        sdkLoadPromise = null;
        if (!settled) {
          settled = true;
          clearTimeout(timeoutId);
          reject(new Error('auth_failed'));
        } else {
          showFallbackError(
            document.getElementById('sa-map-picker'),
            'Google Maps could not verify this domain or API key. You can still type the ground name or use GPS location.'
          );
        }
      };

      window.__saGoogleMapsReady = function () {
        if (settled) { return; }
        settled = true;
        clearTimeout(timeoutId);
        if (window.google && window.google.maps && window.google.maps.importLibrary) {
          resolve();
        } else {
          sdkLoadPromise = null;
          reject(new Error('init_failed'));
        }
      };

      if (document.querySelector('script[data-sa-google-maps="1"]')) {
        return;
      }

      var s = document.createElement('script');
      s.setAttribute('data-sa-google-maps', '1');
      s.async = true;
      s.defer = true;
      s.src =
        'https://maps.googleapis.com/maps/api/js?key=' +
        encodeURIComponent(apiKey) +
        '&libraries=maps,marker,places&v=weekly&loading=async&callback=__saGoogleMapsReady';
      s.onerror = function () {
        if (settled) { return; }
        settled = true;
        clearTimeout(timeoutId);
        sdkLoadPromise = null;
        reject(new Error('network_error'));
      };
      document.head.appendChild(s);
    });

    return sdkLoadPromise;
  }

  function ensureMapLayers(box) {
    if (!box) { return { canvas: null, fallback: null }; }
    var canvas = box.querySelector('[data-sa-map-canvas="1"]');
    var fallback = box.querySelector('[data-sa-map-fallback="1"]');
    if (!canvas || !fallback) {
      box.textContent = '';
      box.style.padding = '0';
      box.style.display = 'block';

      canvas = document.createElement('div');
      canvas.setAttribute('data-sa-map-canvas', '1');
      canvas.setAttribute('style', 'width:100%;height:100%;display:none;');

      fallback = document.createElement('div');
      fallback.setAttribute('data-sa-map-fallback', '1');
      fallback.setAttribute(
        'style',
        'width:100%;height:100%;display:flex;align-items:center;justify-content:center;text-align:center;padding:0 24px;box-sizing:border-box;font-size:13px;line-height:1.6;color:var(--subtle);'
      );

      box.appendChild(canvas);
      box.appendChild(fallback);
    }
    return { canvas: canvas, fallback: fallback };
  }

  function showFallbackError(box, message) {
    if (box) {
      var layers = ensureMapLayers(box);
      if (layers.canvas) { layers.canvas.style.display = 'none'; }
      if (layers.fallback) {
        layers.fallback.textContent = message;
        layers.fallback.style.display = 'flex';
      }
    }
    var searchWrap = document.getElementById('sa-places-search-wrap');
    if (searchWrap) {
      searchWrap.style.display = 'none';
    }
  }

  function extractCoords(loc) {
    if (!loc) { return null; }
    var lat = typeof loc.lat === 'function' ? loc.lat() : loc.lat;
    var lng = typeof loc.lng === 'function' ? loc.lng() : loc.lng;
    if (typeof lat !== 'number' || typeof lng !== 'number' || !isFinite(lat) || !isFinite(lng)) {
      return null;
    }
    return { lat: lat, lng: lng };
  }

  function mount(box) {
    box.setAttribute('data-sa-mounted', '1');
    injectStyles();

    var input = document.getElementById('sa-ground-input');
    var locBtn = document.getElementById('sa-use-location');
    var clearBtn = document.getElementById('sa-clear-pin');
    var searchBox = document.getElementById('sa-places-search-box');
    var searchWrap = document.getElementById('sa-places-search-wrap');

    var activeMap = null;
    var activeMarker = null;

    if (window.SA_SELECTED_PLACE) {
      renderSelectedCard(window.SA_SELECTED_PLACE);
    }

    function updateMarkerAndViewport(coords, viewport) {
      if (!activeMap || !activeMarker) { return; }
      activeMarker.position = coords;
      activeMarker.map = activeMap;
      if (viewport && typeof activeMap.fitBounds === 'function') {
        activeMap.fitBounds(viewport);
        if (window.google && window.google.maps && window.google.maps.event) {
          window.google.maps.event.addListenerOnce(activeMap, 'idle', function () {
            if (activeMap.getZoom() > 17) { activeMap.setZoom(17); }
          });
        }
      } else {
        activeMap.setCenter(coords);
        activeMap.setZoom(16);
      }
    }

    if (clearBtn && !clearBtn.getAttribute('data-sa-clear')) {
      clearBtn.setAttribute('data-sa-clear', '1');
      clearBtn.addEventListener('click', function () {
        if (activeMarker) { activeMarker.map = null; }
        lastFetchedPlaceId = null;
        cachedPlaceData = null;
        renderSelectedCard(null);
      });
    }

    if (locBtn && !locBtn.getAttribute('data-sa-loc')) {
      locBtn.setAttribute('data-sa-loc', '1');
      locBtn.addEventListener('click', function () {
        if (!navigator.geolocation) {
          setStatus('This browser cannot share location — search or type the ground name instead.', true);
          return;
        }
        setStatus('Finding your device location…');
        navigator.geolocation.getCurrentPosition(
          function (pos) {
            var coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
            var typedName = (input && input.value && input.value.trim()) || 'My device location';
            if (input && !input.value.trim()) {
              input.value = typedName;
            }
            updateMarkerAndViewport(coords, null);
            renderSelectedCard({
              name: typedName,
              address: 'Device GPS location (' + coords.lat.toFixed(5) + ', ' + coords.lng.toFixed(5) + ')',
              lat: coords.lat,
              lng: coords.lng,
              source: 'geolocation'
            });
          },
          function () {
            setStatus('Location access was denied — search or type the ground name instead.', true);
          },
          { enableHighAccuracy: true, timeout: 10000 }
        );
      });
    }

    var cfg = getConfig();
    if (!cfg.apiKey) {
      showFallbackError(
        box,
        'Google Maps switches on once the browser API key is configured. You can still type the ground name above or share your device location.'
      );
      return;
    }

    var initLayers = ensureMapLayers(box);
    if (initLayers.fallback) {
      initLayers.fallback.textContent = 'Loading Google Maps…';
      initLayers.fallback.style.display = 'flex';
    }

    loadGoogleMapsApi(cfg.apiKey)
      .then(function () {
        if (!document.body.contains(box) || authFailed) { return null; }
        return Promise.all([
          window.google.maps.importLibrary('maps'),
          window.google.maps.importLibrary('marker'),
          window.google.maps.importLibrary('places')
        ]);
      })
      .then(function (libs) {
        if (!libs || !document.body.contains(box) || authFailed) { return; }

        var mapsLib = libs[0];
        var markerLib = libs[1];
        var placesLib = libs[2];

        var saved = window.SA_SELECTED_PLACE;
        var hasSaved = saved && typeof saved.lat === 'number' && typeof saved.lng === 'number';
        var initialCenter = hasSaved ? { lat: saved.lat, lng: saved.lng } : DELHI_NCR;
        var isLight = document.documentElement.getAttribute('data-theme') === 'light';
        var colorSchemeEnum = mapsLib.ColorScheme || window.google.maps.ColorScheme;

        var layers = ensureMapLayers(box);
        if (layers.fallback) { layers.fallback.style.display = 'none'; }
        if (layers.canvas) { layers.canvas.style.display = 'block'; }

        var mapOptions = {
          center: initialCenter,
          zoom: hasSaved ? 16 : 11,
          mapId: cfg.mapId,
          zoomControl: true,
          fullscreenControl: true,
          mapTypeControl: false,
          streetViewControl: false,
          gestureHandling: 'cooperative'
        };
        if (colorSchemeEnum) {
          mapOptions.colorScheme = isLight ? colorSchemeEnum.LIGHT : colorSchemeEnum.DARK;
        }

        activeMap = new mapsLib.Map(layers.canvas, mapOptions);

        var pinEl = markerLib && markerLib.PinElement
          ? new markerLib.PinElement({
              background: '#C41E1E',
              borderColor: '#8E1414',
              glyphColor: '#FFFFFF'
            })
          : null;

        activeMarker = new markerLib.AdvancedMarkerElement({
          map: hasSaved ? activeMap : null,
          position: initialCenter,
          content: pinEl ? pinEl.element : undefined,
          gmpDraggable: true,
          title: 'Drag pin onto the exact pitch'
        });

        activeMarker.addListener('dragend', function () {
          var coords = extractCoords(activeMarker.position);
          if (!coords) { return; }
          var currentName = (input && input.value && input.value.trim()) || 'Pinned sports ground';
          renderSelectedCard({
            name: currentName,
            address: 'Custom map pin (' + coords.lat.toFixed(5) + ', ' + coords.lng.toFixed(5) + ')',
            lat: coords.lat,
            lng: coords.lng,
            source: 'map_pin'
          });
        });

        activeMap.addListener('click', function (ev) {
          var coords = extractCoords(ev && ev.latLng);
          if (!coords) { return; }
          updateMarkerAndViewport(coords, null);
          var currentName = (input && input.value && input.value.trim()) || 'Pinned sports ground';
          renderSelectedCard({
            name: currentName,
            address: 'Custom map pin (' + coords.lat.toFixed(5) + ', ' + coords.lng.toFixed(5) + ')',
            lat: coords.lat,
            lng: coords.lng,
            source: 'map_pin'
          });
        });

        if (searchBox && placesLib && placesLib.PlaceAutocompleteElement) {
          if (searchWrap) { searchWrap.style.display = 'flex'; }
          searchBox.textContent = '';

          var autocompleteEl = new placesLib.PlaceAutocompleteElement({
            includedRegionCodes: ['in'],
            locationBias: {
              center: DELHI_NCR,
              radius: 50000
            }
          });
          autocompleteEl.setAttribute(
            'placeholder',
            'Search sports grounds, turfs, stadiums or locality…'
          );
          autocompleteEl.setAttribute('aria-label', 'Search Google Maps for a sports ground');

          var handlingSelection = false;
          var handlePlaceSelect = function (ev) {
            if (handlingSelection) { return; }
            var prediction = ev && ev.placePrediction;
            if (!prediction || typeof prediction.toPlace !== 'function') {
              setStatus('Please choose one of the suggested ground locations.', true);
              return;
            }

            var place = prediction.toPlace();
            if (!place) { return; }

            // Avoid repeated Place Details billing if the same place is re-selected
            if (place.id && place.id === lastFetchedPlaceId && cachedPlaceData) {
              if (input) { input.value = cachedPlaceData.name; }
              updateMarkerAndViewport(
                { lat: cachedPlaceData.lat, lng: cachedPlaceData.lng },
                cachedPlaceData.viewport || null
              );
              renderSelectedCard(cachedPlaceData);
              return;
            }

            handlingSelection = true;
            setStatus('Loading selected ground details…');

            place
              .fetchFields({ fields: MINIMAL_FIELDS })
              .then(function () {
                var coords = extractCoords(place.location);
                if (!coords) {
                  setStatus('The selected result has no coordinates — try another ground or click the map.', true);
                  return;
                }

                var label = place.displayName || place.formattedAddress || 'Selected sports ground';
                var selected = {
                  placeId: place.id || undefined,
                  name: label,
                  address: place.formattedAddress || '',
                  lat: coords.lat,
                  lng: coords.lng,
                  source: 'google_places'
                };

                lastFetchedPlaceId = place.id || null;
                cachedPlaceData = Object.assign({}, selected, { viewport: place.viewport || null });

                if (input) {
                  input.value = label;
                }
                updateMarkerAndViewport(coords, place.viewport || null);
                renderSelectedCard(selected);
              })
              .catch(function () {
                setStatus('Could not fetch details for this place right now — please try again.', true);
              })
              .finally(function () {
                handlingSelection = false;
              });
          };

          autocompleteEl.addEventListener('gmp-select', handlePlaceSelect);
          autocompleteEl.addEventListener('gmp-placeselect', handlePlaceSelect);
          autocompleteEl.addEventListener('gmp-error', function () {
            setStatus('Google Places search hit an error or quota limit — type the ground name manually below.', true);
          });

          searchBox.appendChild(autocompleteEl);
        }
      })
      .catch(function (err) {
        var msg =
          err && err.message === 'auth_failed'
            ? 'Google Maps could not verify this domain or API key. You can still type the ground name above or use device location.'
            : 'Google Maps could not load right now — you can still type the ground name above or use device location.';
        showFallbackError(box, msg);
      });
  }

  function scan() {
    var box = document.getElementById('sa-map-picker');
    if (box && !box.getAttribute('data-sa-mounted')) {
      mount(box);
    }
  }

  if (typeof MutationObserver !== 'undefined') {
    new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
  }
  document.addEventListener('DOMContentLoaded', scan);
})();
