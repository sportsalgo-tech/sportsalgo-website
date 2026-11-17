/*
 * SportsAlgo — Google Maps ground picker for the booking page.
 *
 * Mounts automatically into <div id="sa-map-picker"> when a visitor chooses "Another ground".
 * With SA_CONFIG.GOOGLE_MAPS_API_KEY set: search suggestions (Places API New), a map with a
 * draggable red pin, tap-to-pin, and "Use my location" with address lookup (Geocoding API).
 * Without a key it still works: the typed ground name and "Use my location" coordinates are
 * sent in the WhatsApp booking message as a Google Maps link.
 *
 * The chosen spot is kept in window.SA_SELECTED_PLACE = { name, address, lat, lng }.
 */
(function () {
  'use strict';
  var cfg = window.SA_CONFIG || {};
  var KEY = cfg.GOOGLE_MAPS_API_KEY || '';
  var DELHI = { lat: 28.6139, lng: 77.209 };
  var loading = null;
  window.SA_SELECTED_PLACE = window.SA_SELECTED_PLACE || null;

  function loadMaps() {
    if (!KEY) { return Promise.reject(new Error('No Google Maps key')); }
    if (window.google && window.google.maps && window.google.maps.importLibrary) { return Promise.resolve(); }
    if (loading) { return loading; }
    loading = new Promise(function (resolve, reject) {
      window.__saMapsReady = function () { resolve(); };
      var s = document.createElement('script');
      s.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(KEY) +
        '&v=weekly&loading=async&region=IN&language=en&callback=__saMapsReady';
      s.async = true;
      s.onerror = function () { loading = null; reject(new Error('Google Maps failed to load')); };
      document.head.appendChild(s);
    });
    return loading;
  }

  function el(tag, style, text) {
    var n = document.createElement(tag);
    if (style) { n.setAttribute('style', style); }
    if (text) { n.textContent = text; }
    return n;
  }

  function status(text) {
    var s = document.getElementById('sa-place-status');
    if (s) { s.textContent = text; }
  }

  function setPlace(p) {
    window.SA_SELECTED_PLACE = p;
    var link = document.getElementById('sa-open-maps');
    if (link && p && typeof p.lat === 'number') {
      link.href = 'https://www.google.com/maps?q=' + p.lat.toFixed(6) + ',' + p.lng.toFixed(6);
    }
    if (!p) { status('No pin yet.'); return; }
    var where = p.name || 'Pinned spot';
    if (p.address && p.address !== p.name) { where += ' — ' + p.address; }
    status('Pinned: ' + where);
  }

  function isDark() { return document.documentElement.getAttribute('data-theme') !== 'light'; }
  function num(v) { return typeof v === 'function' ? v() : v; }

  function attachSuggestions(input, places, api) {
    var list = el('div', 'display: none; position: absolute; left: 0; right: 0; top: 100%; margin-top: 6px; z-index: 30; border-radius: 12px; overflow: hidden; border: 1px solid rgba(var(--ink),0.14); background-color: var(--card); box-shadow: 0 16px 40px rgba(0,0,0,0.35)');
    list.setAttribute('role', 'listbox');
    input.parentNode.appendChild(list);
    var token = new places.AutocompleteSessionToken();
    var timer = null;
    var seq = 0;

    function hide() { list.style.display = 'none'; }

    input.addEventListener('input', function () {
      clearTimeout(timer);
      var q = input.value.trim();
      if (q.length < 3) { hide(); return; }
      timer = setTimeout(function () {
        var mine = ++seq;
        places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: q,
          sessionToken: token,
          includedRegionCodes: ['in'],
          locationBias: { center: DELHI, radius: 50000 }
        }).then(function (res) {
          if (mine !== seq) { return; }
          var items = (res.suggestions || []).filter(function (s) { return s.placePrediction; }).slice(0, 5);
          list.textContent = '';
          items.forEach(function (s) {
            var pp = s.placePrediction;
            var main = pp.mainText ? pp.mainText.toString() : pp.text.toString();
            var sub = pp.secondaryText ? pp.secondaryText.toString() : '';
            var b = el('button', 'display: block; width: 100%; text-align: left; padding: 12px 14px; border: 0; border-bottom: 1px solid rgba(var(--ink),0.08); background: none; color: var(--fg); font-family: Inter, sans-serif; cursor: pointer');
            b.type = 'button';
            b.setAttribute('role', 'option');
            b.appendChild(el('span', 'display: block; font-size: 14px; font-weight: 600', main));
            if (sub) { b.appendChild(el('span', 'display: block; font-size: 12px; color: var(--subtle); margin-top: 2px', sub)); }
            b.addEventListener('mousedown', function (ev) { ev.preventDefault(); });
            b.addEventListener('click', function () {
              hide();
              var place = pp.toPlace();
              place.fetchFields({ fields: ['displayName', 'formattedAddress', 'location'] }).then(function () {
                token = new places.AutocompleteSessionToken();
                var ll = { lat: num(place.location.lat), lng: num(place.location.lng) };
                input.value = place.displayName || main;
                api.moveTo(ll);
                setPlace({ name: input.value, address: place.formattedAddress || sub, lat: ll.lat, lng: ll.lng });
              }).catch(function () { status('Could not load that place — try another suggestion.'); });
            });
            list.appendChild(b);
          });
          list.style.display = items.length ? 'block' : 'none';
        }).catch(hide);
      }, 250);
    });
    input.addEventListener('blur', function () { setTimeout(hide, 150); });
    input.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { hide(); } });
  }

  function mount(box) {
    box.setAttribute('data-sa-mounted', '1');
    var input = document.getElementById('sa-ground-input');
    var locBtn = document.getElementById('sa-use-location');
    var api = null;
    if (window.SA_SELECTED_PLACE) { setPlace(window.SA_SELECTED_PLACE); }

    if (locBtn) {
      locBtn.addEventListener('click', function () {
        if (!navigator.geolocation) { status('This browser cannot share location — type the ground name instead.'); return; }
        status('Finding your location…');
        navigator.geolocation.getCurrentPosition(function (pos) {
          var ll = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          if (api) { api.moveTo(ll); api.lookup(ll); }
          else { setPlace({ name: (input && input.value) || 'My location', address: '', lat: ll.lat, lng: ll.lng }); }
        }, function () {
          status('Location access was blocked — type the ground name instead.');
        }, { enableHighAccuracy: true, timeout: 10000 });
      });
    }

    if (!KEY) {
      box.textContent = 'The live map switches on once the Google Maps key is added. You can still type the ground name or use your location.';
      return;
    }
    box.textContent = 'Loading map…';
    loadMaps().then(function () {
      return Promise.all([
        google.maps.importLibrary('maps'),
        google.maps.importLibrary('marker'),
        google.maps.importLibrary('places'),
        google.maps.importLibrary('geocoding')
      ]);
    }).then(function (libs) {
      if (!document.body.contains(box)) { return; }
      var mapsLib = libs[0], markerLib = libs[1], placesLib = libs[2], geoLib = libs[3];
      var saved = window.SA_SELECTED_PLACE;
      var start = saved && typeof saved.lat === 'number' ? { lat: saved.lat, lng: saved.lng } : DELHI;
      box.textContent = '';
      box.style.padding = '0';
      var opts = {
        center: start,
        zoom: saved && typeof saved.lat === 'number' ? 16 : 11,
        mapId: cfg.GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID',
        disableDefaultUI: true,
        zoomControl: true,
        clickableIcons: false,
        gestureHandling: 'cooperative'
      };
      if (google.maps.ColorScheme) { opts.colorScheme = isDark() ? google.maps.ColorScheme.DARK : google.maps.ColorScheme.LIGHT; }
      var map = new mapsLib.Map(box, opts);
      var pin = new markerLib.PinElement({ background: '#C41E1E', borderColor: '#8E1414', glyphColor: '#FFFFFF' });
      var marker = new markerLib.AdvancedMarkerElement({ position: start, content: pin.element, gmpDraggable: true, title: 'Drag onto the exact pitch' });
      if (saved && typeof saved.lat === 'number') { marker.map = map; }
      var geocoder = new geoLib.Geocoder();

      api = {
        moveTo: function (ll) { marker.position = ll; marker.map = map; map.panTo(ll); map.setZoom(16); },
        lookup: function (ll) {
          var keepName = input && input.value ? input.value : '';
          geocoder.geocode({ location: ll }).then(function (r) {
            var addr = r.results && r.results[0] ? r.results[0].formatted_address : '';
            var name = keepName || addr.split(',')[0] || 'Pinned spot';
            if (input && !input.value) { input.value = name; }
            setPlace({ name: name, address: addr, lat: ll.lat, lng: ll.lng });
          }).catch(function () {
            setPlace({ name: keepName || 'Pinned spot', address: '', lat: ll.lat, lng: ll.lng });
          });
        }
      };

      marker.addListener('dragend', function () {
        var p = marker.position;
        api.lookup({ lat: num(p.lat), lng: num(p.lng) });
      });
      map.addListener('click', function (ev) {
        var ll = { lat: ev.latLng.lat(), lng: ev.latLng.lng() };
        api.moveTo(ll);
        api.lookup(ll);
      });
      if (input) { attachSuggestions(input, placesLib, api); }
    }).catch(function () {
      box.textContent = 'The map could not load right now — type the ground name instead.';
    });
  }

  function scan() {
    var box = document.getElementById('sa-map-picker');
    if (box && !box.getAttribute('data-sa-mounted')) { mount(box); }
  }
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', scan);
})();
