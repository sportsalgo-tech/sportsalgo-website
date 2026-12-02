/*
 * SportsAlgo — ground picker for the booking page (OpenStreetMap, no key, no billing).
 *
 * Mounts automatically into <div id="sa-map-picker"> when a visitor chooses "Another ground".
 *   - Map: Leaflet 1.9.4 (bundled in vendor/leaflet) + OpenStreetMap tiles (free, attribution shown on the map).
 *   - Search suggestions and address lookup: Photon (photon.komoot.io), free OpenStreetMap geocoder.
 *   - Draggable red pin, tap-to-pin, "Use my location".
 * If the map or search is ever unavailable, the form still works: the typed ground name and
 * any "Use my location" coordinates go into the booking as a Google Maps link.
 *
 * The chosen spot is kept in window.SA_SELECTED_PLACE = { name, address, lat, lng }.
 */
(function () {
  'use strict';
  var DELHI = { lat: 28.6139, lng: 77.209 };
  var LEAFLET_JS = 'vendor/leaflet/leaflet.js';
  var LEAFLET_CSS = 'vendor/leaflet/leaflet.css';
  var PHOTON = 'https://photon.komoot.io';
  var loading = null;
  window.SA_SELECTED_PLACE = window.SA_SELECTED_PLACE || null;

  function loadLeaflet() {
    if (window.L && window.L.map) { return Promise.resolve(); }
    if (loading) { return loading; }
    loading = new Promise(function (resolve, reject) {
      if (!document.querySelector('link[data-sa-leaflet]')) {
        var css = document.createElement('link');
        css.rel = 'stylesheet';
        css.href = LEAFLET_CSS;
        css.setAttribute('data-sa-leaflet', '1');
        document.head.appendChild(css);
        var fix = document.createElement('style');
        fix.textContent =
          '#sa-map-picker{position:relative;z-index:0;isolation:isolate}' +
          '#sa-map-picker .leaflet-container{font-family:Inter,sans-serif;background:var(--field)}' +
          'html:not([data-theme="light"]) #sa-map-picker .leaflet-tile-pane{filter:invert(1) hue-rotate(180deg) brightness(0.9) contrast(0.9)}' +
          '#sa-map-picker .leaflet-control-attribution{font-size:10px}' +
          '.sa-pin{background:none;border:0}';
        document.head.appendChild(fix);
      }
      var s = document.createElement('script');
      s.src = LEAFLET_JS;
      s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { loading = null; reject(new Error('Map failed to load')); };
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

  // Photon result -> { name, address, lat, lng }
  function fromFeature(f) {
    var pr = f.properties || {}, c = (f.geometry && f.geometry.coordinates) || [];
    var name = pr.name || [pr.housenumber, pr.street].filter(Boolean).join(' ') || pr.district || pr.city || 'Pinned spot';
    var bits = [pr.street && pr.name ? pr.street : '', pr.district, pr.locality, pr.city, pr.state, pr.postcode]
      .filter(function (x, i, a) { return x && x !== name && a.indexOf(x) === i; });
    return { name: name, address: bits.join(', '), lat: c[1], lng: c[0] };
  }

  function search(q) {
    var url = PHOTON + '/api/?q=' + encodeURIComponent(q) + '&limit=6&lang=en&lat=' + DELHI.lat + '&lon=' + DELHI.lng +
      '&bbox=68.1,6.5,97.4,35.7';
    return fetch(url).then(function (r) { if (!r.ok) { throw new Error('search'); } return r.json(); })
      .then(function (j) { return (j.features || []).map(fromFeature).filter(function (p) { return typeof p.lat === 'number'; }).slice(0, 5); });
  }

  function reverse(ll) {
    var url = PHOTON + '/reverse?lat=' + ll.lat + '&lon=' + ll.lng + '&lang=en';
    return fetch(url).then(function (r) { if (!r.ok) { throw new Error('reverse'); } return r.json(); })
      .then(function (j) { return j.features && j.features[0] ? fromFeature(j.features[0]) : null; });
  }

  function attachSuggestions(input, api) {
    if (input.getAttribute('data-sa-suggest')) { return; }
    input.setAttribute('data-sa-suggest', '1');
    var list = el('div', 'display: none; position: absolute; left: 0; right: 0; top: 100%; margin-top: 6px; z-index: 1000; border-radius: 12px; overflow: hidden; border: 1px solid rgba(var(--ink),0.14); background-color: var(--card); box-shadow: 0 16px 40px rgba(0,0,0,0.35)');
    list.setAttribute('role', 'listbox');
    input.parentNode.appendChild(list);
    var timer = null, seq = 0;

    function hide() { list.style.display = 'none'; }

    input.addEventListener('input', function () {
      clearTimeout(timer);
      var q = input.value.trim();
      if (q.length < 3) { hide(); return; }
      timer = setTimeout(function () {
        var mine = ++seq;
        search(q).then(function (items) {
          if (mine !== seq) { return; }
          list.textContent = '';
          items.forEach(function (p) {
            var b = el('button', 'display: block; width: 100%; text-align: left; padding: 12px 14px; border: 0; border-bottom: 1px solid rgba(var(--ink),0.08); background: none; color: var(--fg); font-family: Inter, sans-serif; cursor: pointer');
            b.type = 'button';
            b.setAttribute('role', 'option');
            b.appendChild(el('span', 'display: block; font-size: 14px; font-weight: 600', p.name));
            if (p.address) { b.appendChild(el('span', 'display: block; font-size: 12px; color: var(--subtle); margin-top: 2px', p.address)); }
            b.addEventListener('mousedown', function (ev) { ev.preventDefault(); });
            b.addEventListener('click', function () {
              hide();
              input.value = p.name;
              api.moveTo(p);
              setPlace(p);
            });
            list.appendChild(b);
          });
          list.style.display = items.length ? 'block' : 'none';
        }).catch(hide);
      }, 400);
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

    if (locBtn && !locBtn.getAttribute('data-sa-loc')) {
      locBtn.setAttribute('data-sa-loc', '1');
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

    box.textContent = 'Loading map…';
    loadLeaflet().then(function () {
      if (!document.body.contains(box)) { return; }
      var L = window.L;
      var saved = window.SA_SELECTED_PLACE;
      var has = saved && typeof saved.lat === 'number';
      var start = has ? [saved.lat, saved.lng] : [DELHI.lat, DELHI.lng];
      box.textContent = '';
      box.style.padding = '0';
      box.style.display = 'block';
      var map = L.map(box, { zoomControl: true, scrollWheelZoom: false, tap: true }).setView(start, has ? 16 : 11);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
      }).addTo(map);
      var icon = L.divIcon({
        className: 'sa-pin',
        html: '<svg width="30" height="40" viewBox="0 0 30 40" aria-hidden="true"><path d="M15 39s13-13.6 13-23.5A13 13 0 0 0 2 15.5C2 25.4 15 39 15 39z" fill="#C41E1E" stroke="#8E1414" stroke-width="1.5"/><circle cx="15" cy="15.5" r="5" fill="#FFFFFF"/></svg>',
        iconSize: [30, 40],
        iconAnchor: [15, 39]
      });
      var marker = L.marker(start, { draggable: true, icon: icon, title: 'Drag onto the exact pitch', autoPan: true });
      if (has) { marker.addTo(map); }

      api = {
        moveTo: function (ll) {
          var p = [ll.lat, ll.lng];
          marker.setLatLng(p);
          if (!map.hasLayer(marker)) { marker.addTo(map); }
          map.setView(p, 16);
        },
        lookup: function (ll) {
          var keepName = input && input.value ? input.value : '';
          reverse(ll).then(function (r) {
            var name = keepName || (r && r.name) || 'Pinned spot';
            if (input && !input.value) { input.value = name; }
            setPlace({ name: name, address: r ? r.address : '', lat: ll.lat, lng: ll.lng });
          }).catch(function () {
            setPlace({ name: keepName || 'Pinned spot', address: '', lat: ll.lat, lng: ll.lng });
          });
        }
      };

      marker.on('dragend', function () {
        var p = marker.getLatLng();
        api.lookup({ lat: p.lat, lng: p.lng });
      });
      map.on('click', function (ev) {
        var ll = { lat: ev.latlng.lat, lng: ev.latlng.lng };
        api.moveTo(ll);
        api.lookup(ll);
      });
      setTimeout(function () { map.invalidateSize(); }, 50);
      if (input) { attachSuggestions(input, api); }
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
