/*
 * SportsAlgo — booking log.
 * Saves every booking, school/venue quote request and contact message to the Google Sheet
 * (see admin/SETUP.md) before WhatsApp opens. Does nothing until SA_CONFIG.BOOKINGS_SHEET_URL is set.
 * Uses sendBeacon / no-cors POST with a text/plain body, so there is no CORS preflight and it
 * still goes through when the visitor jumps straight to WhatsApp.
 */
(function () {
  'use strict';
  window.SA_LOG = function (type, data) {
    var url = (window.SA_CONFIG || {}).BOOKINGS_SHEET_URL;
    if (!url) { return false; }
    var body = JSON.stringify({
      type: type,
      data: data || {},
      page: location.pathname,
      sentAt: new Date().toISOString()
    });
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(url, new Blob([body], { type: 'text/plain;charset=utf-8' }))) { return true; }
    } catch (e) {}
    try {
      fetch(url, { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body });
      return true;
    } catch (e2) { return false; }
  };
})();
