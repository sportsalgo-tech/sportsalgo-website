/**
 * SportsAlgo — website booking log & secure Admin PWA backend (Google Apps Script).
 *
 * Dual-purpose entry point (doPost):
 *   1. Public submissions from sportsalgo.in (`booking`, `event`, `enquiry`):
 *      Appends a new row (Status = "New", newest at row 2) and sends email alert.
 *   2. Authenticated Admin PWA operations (`adminAction` = `admin_getSnapshot`, etc.):
 *      Requires valid HMAC-SHA256 signature (`ADMIN_HMAC_SECRET` in Script Properties),
 *      timestamp window check, persistent nonce replay protection, and shared LockService lock.
 *
 * Script Properties required for Admin operations:
 *   - ADMIN_HMAC_SECRET: Strong shared secret matching Vercel/API `APPS_SCRIPT_ADMIN_SECRET`
 *   - SPREADSHEET_ID:    Optional explicit spreadsheet ID (recommended for Web App execution)
 */

var NOTIFY_EMAIL = 'sanidhya494@gmail.com';
var STATUSES = ['New', 'Contacted', 'Confirmed', 'Advance paid', 'Completed', 'Cancelled'];
var RED = '#C41E1E';

var ADMIN_ACTIONS = {
  admin_getSnapshot: true,
  admin_getDashboard: true,
  admin_getBookings: true,
  admin_getBooking: true,
  admin_getEvents: true,
  admin_getEnquiries: true,
  admin_updateBooking: true,
  admin_updateEvent: true,
  admin_updateEnquiry: true
};

var MAX_REQUEST_BYTES = 65536;
var SIGNATURE_TTL_SEC = 300; // 5 minutes
var REPLAY_CACHE_KEY = 'SA_ADMIN_REPLAY_CACHE_V1';
var MAX_REPLAY_ENTRIES = 60;

var TABS = {
  booking: {
    name: 'Bookings',
    cols: [
      ['Received', 'received'], ['Ref', 'ref'], ['Status', 'status'], ['Match date', 'date'], ['Kick-off', 'kickoff'],
      ['Rate', 'rate'], ['Hours', 'hours'], ['Service', 'service'], ['Sport', 'sport'], ['Ground', 'ground'],
      ['Map pin', 'mapPin'], ['Est. total (₹)', 'total'], ['Advance (₹)', 'advance'], ['Name', 'name'], ['Team', 'team'],
      ['Phone', 'phone'], ['Email', 'email'], ['WhatsApp updates', 'whatsappUpdates'], ['Notes', 'notes'], ['Internal notes', '']
    ],
    widths: [140, 110, 120, 105, 75, 80, 60, 170, 130, 200, 90, 100, 95, 150, 140, 130, 190, 90, 240, 240]
  },
  event: {
    name: 'School & venue requests',
    cols: [
      ['Received', 'received'], ['Ref', 'ref'], ['Status', 'status'], ['First date', 'firstDate'], ['Type', 'orgType'],
      ['Organisation', 'orgName'], ['Venue', 'venue'], ['Contact', 'contact'], ['Role', 'role'], ['Phone', 'phone'],
      ['Email', 'email'], ['Service', 'service'], ['Sports', 'sports'], ['Event', 'event'], ['Dates', 'dates'],
      ['Days', 'days'], ['Total hours', 'totalHours'], ['Notes', 'notes'], ['Internal notes', '']
    ],
    widths: [140, 110, 120, 105, 130, 190, 170, 150, 110, 130, 190, 170, 160, 170, 300, 60, 90, 240, 240]
  },
  enquiry: {
    name: 'Enquiries',
    cols: [
      ['Received', 'received'], ['Status', 'status'], ['Topic', 'topic'], ['Name', 'name'], ['Email', 'email'],
      ['Phone', 'phone'], ['Message', 'message'], ['Internal notes', '']
    ],
    widths: [140, 120, 190, 150, 200, 130, 380, 240]
  }
};

/** Receives public submissions AND signed administrative requests. */
function doPost(e) {
  var raw = (e && e.postData && e.postData.contents) ? String(e.postData.contents) : '';
  if (raw.length > MAX_REQUEST_BYTES) {
    return json_({ ok: false, code: 'PAYLOAD_TOO_LARGE', error: 'Request exceeds size limit.' });
  }

  var payload;
  try {
    payload = JSON.parse(raw || '{}');
  } catch (parseErr) {
    return text_('error');
  }

  if (!payload || typeof payload !== 'object') {
    return text_('error');
  }

  // Strictly route any administrative envelope — never fall through to public submission handler
  if (
    Object.prototype.hasOwnProperty.call(payload, 'adminAction') ||
    Object.prototype.hasOwnProperty.call(payload, 'signature') ||
    Object.prototype.hasOwnProperty.call(payload, 'nonce') ||
    (typeof payload.type === 'string' && payload.type.indexOf('admin') === 0)
  ) {
    return handleAdminEnvelope_(payload);
  }

  return handlePublicSubmission_(payload);
}

/** Handles existing public website booking/event/enquiry submissions. */
function handlePublicSubmission_(payload) {
  var tab = TABS[payload.type];
  if (!tab) { return text_('ignored'); }

  var d = payload.data || {};
  d.received = new Date();
  d.status = 'New';

  var ss;
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    locked = lock.tryLock(20000);
    if (!locked) {
      return text_('error');
    }
    ss = getSpreadsheet_();
    var sh = ss.getSheetByName(tab.name) || buildTab_(ss, payload.type);
    var row = tab.cols.map(function (c) { return cell_(c[1], d[c[1]]); });
    var at = sh.getLastRow() + 1;
    if (at > sh.getMaxRows()) { sh.insertRowsAfter(sh.getMaxRows(), 500); formatBody_(sh, tab); }
    sh.getRange(at, 1, 1, row.length).setValues([row]);
    if (at > 2) { sh.getRange(2, 1, at - 1, row.length).sort({ column: 1, ascending: false }); }
    SpreadsheetApp.flush();
  } catch (err) {
    console.error(err);
    return text_('error');
  } finally {
    if (locked) {
      try { lock.releaseLock(); } catch (x) {}
    }
  }

  // Send email notification outside the critical lock so mail latency cannot stall concurrent requests
  try {
    notify_(ss, payload.type, tab, d);
  } catch (mailErr) {
    console.error(mailErr);
  }

  return text_('ok');
}

/** Opening the /exec URL in a browser confirms the web app is deployed (returns no customer data). */
function doGet() {
  return text_('SportsAlgo booking log is running.');
}

/* ---------- Authenticated Admin Operations ---------- */

function handleAdminEnvelope_(env) {
  var secret = PropertiesService.getScriptProperties().getProperty('ADMIN_HMAC_SECRET');
  if (!secret) {
    return json_({ ok: false, code: 'ADMIN_SECRET_NOT_CONFIGURED', error: 'ADMIN_HMAC_SECRET is not set in Script Properties.' });
  }

  if (env.version !== 'v1' && env.version !== 1) {
    return json_({ ok: false, code: 'INVALID_VERSION', error: 'Unsupported envelope version.' });
  }

  var action = String(env.adminAction || '');
  if (!ADMIN_ACTIONS[action]) {
    return json_({ ok: false, code: 'UNKNOWN_ACTION', error: 'Unsupported administrative action.' });
  }

  var ts = Number(env.timestamp);
  var nowSec = Math.floor(Date.now() / 1000);
  if (!ts || isNaN(ts) || Math.abs(nowSec - ts) > SIGNATURE_TTL_SEC) {
    return json_({ ok: false, code: 'EXPIRED_REQUEST', error: 'Signed administrative request has expired.' });
  }

  var nonce = String(env.nonce || '').trim();
  if (!nonce || nonce.length < 12 || nonce.length > 128) {
    return json_({ ok: false, code: 'INVALID_NONCE', error: 'Valid request nonce is required.' });
  }

  var serializedPayload = typeof env.payload === 'string' ? env.payload : '';
  var signature = String(env.signature || '').toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(signature)) {
    return json_({ ok: false, code: 'INVALID_SIGNATURE', error: 'Malformed HMAC signature.' });
  }

  var canonical = 'v1:' + String(ts) + ':' + nonce + ':' + action + ':' + serializedPayload;
  var expectedSig = computeHmacHex_(canonical, secret);
  if (!constantTimeEqual_(signature, expectedSig)) {
    return json_({ ok: false, code: 'INVALID_SIGNATURE', error: 'HMAC signature verification failed.' });
  }

  var parsedPayload = {};
  if (serializedPayload) {
    try {
      parsedPayload = JSON.parse(serializedPayload);
    } catch (e) {
      return json_({ ok: false, code: 'INVALID_PAYLOAD', error: 'Serialized payload is not valid JSON.' });
    }
  }

  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    locked = lock.tryLock(20000);
    if (!locked) {
      return json_({ ok: false, code: 'LOCK_TIMEOUT', error: 'Spreadsheet is busy with another submission. Please retry shortly.' });
    }

    // Persistent replay / idempotency check inside the script lock
    var cache = loadReplayCache_();
    if (cache[nonce]) {
      return json_({ ok: false, code: 'REPLAY_DETECTED', error: 'Duplicate or replayed request nonce rejected.' });
    }

    var opId = parsedPayload && parsedPayload.operationId ? String(parsedPayload.operationId) : '';
    var isMutation = action.indexOf('admin_update') === 0;
    if (isMutation && opId && cache['op:' + opId]) {
      cache[nonce] = nowSec;
      saveReplayCache_(cache, nowSec);
      return json_(cache['op:' + opId].result);
    }

    var ss = getSpreadsheet_();
    var result = executeAdminAction_(ss, action, parsedPayload);

    cache[nonce] = nowSec;
    if (isMutation && opId && result.ok) {
      cache['op:' + opId] = { ts: nowSec, result: result };
    }
    saveReplayCache_(cache, nowSec);

    return json_(result);
  } catch (err) {
    console.error(err);
    return json_({ ok: false, code: 'INTERNAL_ERROR', error: 'Administrative spreadsheet operation failed.' });
  } finally {
    if (locked) {
      try { lock.releaseLock(); } catch (x) {}
    }
  }
}

function executeAdminAction_(ss, action, payload) {
  if (action === 'admin_getSnapshot' || action === 'admin_getDashboard') {
    return {
      ok: true,
      data: {
        bookings: readTabRows_(ss, TABS.booking),
        events: readTabRows_(ss, TABS.event),
        enquiries: readTabRows_(ss, TABS.enquiry),
        fetchedAt: new Date().toISOString()
      }
    };
  }

  if (action === 'admin_getBookings') {
    return { ok: true, data: { bookings: readTabRows_(ss, TABS.booking), fetchedAt: new Date().toISOString() } };
  }

  if (action === 'admin_getBooking') {
    var ref = String(payload.ref || '').trim();
    if (!ref) { return { ok: false, code: 'VALIDATION_ERROR', error: 'Booking reference is required.' }; }
    var rows = readTabRows_(ss, TABS.booking);
    var matches = rows.filter(function (r) { return stripApostrophe_(r[1]) === ref; });
    if (matches.length === 0) { return { ok: false, code: 'NOT_FOUND', error: 'Booking reference not found.' }; }
    if (matches.length > 1) { return { ok: false, code: 'DUPLICATE_REF', error: 'Duplicate booking reference detected in sheet.' }; }
    return { ok: true, data: { row: matches[0], fetchedAt: new Date().toISOString() } };
  }

  if (action === 'admin_getEvents') {
    return { ok: true, data: { events: readTabRows_(ss, TABS.event), fetchedAt: new Date().toISOString() } };
  }

  if (action === 'admin_getEnquiries') {
    return { ok: true, data: { enquiries: readTabRows_(ss, TABS.enquiry), fetchedAt: new Date().toISOString() } };
  }

  if (action === 'admin_updateBooking') {
    return updateByRef_(ss, TABS.booking, payload);
  }

  if (action === 'admin_updateEvent') {
    return updateByRef_(ss, TABS.event, payload);
  }

  if (action === 'admin_updateEnquiry') {
    return updateEnquiry_(ss, TABS.enquiry, payload);
  }

  return { ok: false, code: 'UNKNOWN_ACTION', error: 'Unsupported action.' };
}

function readTabRows_(ss, tab) {
  var sh = ss.getSheetByName(tab.name);
  if (!sh) { return []; }
  var lastRow = sh.getLastRow();
  if (lastRow < 2) { return []; }

  var colCount = tab.cols.length;
  var range = sh.getRange(2, 1, lastRow - 1, colCount);
  var values = range.getValues();
  var formulas = range.getFormulas();

  var out = [];
  for (var r = 0; r < values.length; r++) {
    var row = [];
    for (var c = 0; c < colCount; c++) {
      var f = formulas[r][c];
      if (f && f.charAt(0) === '=') {
        row.push(f);
      } else {
        var v = values[r][c];
        if (v instanceof Date) {
          var key = tab.cols[c][1];
          if (key === 'date' || key === 'firstDate') {
            row.push(Utilities.formatDate(v, 'Asia/Kolkata', 'yyyy-MM-dd'));
          } else {
            row.push(Utilities.formatDate(v, 'Asia/Kolkata', "yyyy-MM-dd'T'HH:mm:ss'+05:30'"));
          }
        } else {
          row.push(v);
        }
      }
    }
    out.push(row);
  }
  return out;
}

function serializeSingleRow_(sh, rowNumber, tab) {
  var colCount = tab.cols.length;
  var range = sh.getRange(rowNumber, 1, 1, colCount);
  var values = range.getValues()[0];
  var formulas = range.getFormulas()[0];
  var out = [];
  for (var c = 0; c < colCount; c++) {
    var f = formulas[c];
    if (f && f.charAt(0) === '=') {
      out.push(f);
    } else {
      var v = values[c];
      if (v instanceof Date) {
        var key = tab.cols[c][1];
        if (key === 'date' || key === 'firstDate') {
          out.push(Utilities.formatDate(v, 'Asia/Kolkata', 'yyyy-MM-dd'));
        } else {
          out.push(Utilities.formatDate(v, 'Asia/Kolkata', "yyyy-MM-dd'T'HH:mm:ss'+05:30'"));
        }
      } else {
        out.push(v);
      }
    }
  }
  return out;
}

function getHeaderMap_(sh, tab) {
  var headers = sh.getRange(1, 1, 1, tab.cols.length).getValues()[0];
  var map = {};
  for (var i = 0; i < headers.length; i++) {
    map[String(headers[i]).trim()] = i + 1;
  }
  return map;
}

function updateByRef_(ss, tab, payload) {
  var ref = String(payload.ref || '').trim();
  if (!ref) { return { ok: false, code: 'VALIDATION_ERROR', error: 'Reference is required.' }; }

  if (payload.status !== undefined && STATUSES.indexOf(payload.status) === -1) {
    return { ok: false, code: 'VALIDATION_ERROR', error: 'Invalid status value.' };
  }
  if (payload.status === undefined && payload.internalNotes === undefined) {
    return { ok: false, code: 'VALIDATION_ERROR', error: 'No fields provided to update.' };
  }

  var sh = ss.getSheetByName(tab.name);
  if (!sh || sh.getLastRow() < 2) {
    return { ok: false, code: 'NOT_FOUND', error: 'Target tab or record not found.' };
  }

  var hmap = getHeaderMap_(sh, tab);
  var refCol = hmap['Ref'];
  var statusCol = hmap['Status'];
  var notesCol = hmap['Internal notes'];
  if (!refCol || !statusCol || !notesCol) {
    return { ok: false, code: 'SCHEMA_MISMATCH', error: 'Expected spreadsheet columns (Ref, Status, Internal notes) were not found.' };
  }

  var lastRow = sh.getLastRow();
  var refVals = sh.getRange(2, refCol, lastRow - 1, 1).getValues();
  var matches = [];
  for (var i = 0; i < refVals.length; i++) {
    if (stripApostrophe_(refVals[i][0]) === ref) {
      matches.push(i + 2);
    }
  }

  if (matches.length === 0) {
    return { ok: false, code: 'NOT_FOUND', error: 'Record ' + ref + ' was not found.' };
  }
  if (matches.length > 1) {
    return { ok: false, code: 'DUPLICATE_REF', error: 'Duplicate reference ' + ref + ' detected (' + matches.length + ' rows). Update aborted.' };
  }

  var targetRow = matches[0];
  if (payload.expectedStatus !== undefined) {
    var currentStatus = String(sh.getRange(targetRow, statusCol).getValue() || '').trim();
    if (currentStatus !== String(payload.expectedStatus).trim()) {
      return { ok: false, code: 'CONFLICT_STALE_STATE', error: 'Record status changed concurrently (' + currentStatus + '). Refresh and retry.' };
    }
  }

  if (payload.status !== undefined) {
    sh.getRange(targetRow, statusCol).setValue(String(payload.status));
  }
  if (payload.internalNotes !== undefined) {
    sh.getRange(targetRow, notesCol).setValue(cell_('internalNotes', String(payload.internalNotes)));
  }

  SpreadsheetApp.flush();

  // Verify persisted record
  var verifiedRef = stripApostrophe_(sh.getRange(targetRow, refCol).getValue());
  if (verifiedRef !== ref) {
    return { ok: false, code: 'VERIFY_FAILED', error: 'Row verification failed after write.' };
  }
  if (payload.status !== undefined && String(sh.getRange(targetRow, statusCol).getValue()) !== String(payload.status)) {
    return { ok: false, code: 'VERIFY_FAILED', error: 'Persisted status mismatch.' };
  }

  return { ok: true, data: { row: serializeSingleRow_(sh, targetRow, tab) } };
}

function updateEnquiry_(ss, tab, payload) {
  var id = String(payload.id || '').trim();
  if (!id) { return { ok: false, code: 'VALIDATION_ERROR', error: 'Enquiry identifier is required.' }; }

  if (payload.status !== undefined && STATUSES.indexOf(payload.status) === -1) {
    return { ok: false, code: 'VALIDATION_ERROR', error: 'Invalid status value.' };
  }
  if (payload.status === undefined && payload.internalNotes === undefined) {
    return { ok: false, code: 'VALIDATION_ERROR', error: 'No fields provided to update.' };
  }

  var sh = ss.getSheetByName(tab.name);
  if (!sh || sh.getLastRow() < 2) {
    return { ok: false, code: 'NOT_FOUND', error: 'Enquiries tab is empty.' };
  }

  var hmap = getHeaderMap_(sh, tab);
  var statusCol = hmap['Status'];
  var notesCol = hmap['Internal notes'];
  if (!statusCol || !notesCol) {
    return { ok: false, code: 'SCHEMA_MISMATCH', error: 'Expected Enquiries columns were not found.' };
  }

  var rows = readTabRows_(ss, tab);
  var matches = [];
  for (var i = 0; i < rows.length; i++) {
    if (computeEnquiryId_(rows[i]) === id) {
      matches.push(i + 2);
    }
  }

  if (matches.length === 0) {
    return { ok: false, code: 'NOT_FOUND', error: 'Enquiry ' + id + ' was not found.' };
  }
  if (matches.length > 1) {
    return { ok: false, code: 'AMBIGUOUS_ENQUIRY', error: 'Multiple identical enquiry rows matched ' + id + '. Update aborted.' };
  }

  var targetRow = matches[0];
  if (payload.expectedStatus !== undefined) {
    var currentStatus = String(sh.getRange(targetRow, statusCol).getValue() || '').trim();
    if (currentStatus !== String(payload.expectedStatus).trim()) {
      return { ok: false, code: 'CONFLICT_STALE_STATE', error: 'Enquiry status changed concurrently (' + currentStatus + '). Refresh and retry.' };
    }
  }

  if (payload.status !== undefined) {
    sh.getRange(targetRow, statusCol).setValue(String(payload.status));
  }
  if (payload.internalNotes !== undefined) {
    sh.getRange(targetRow, notesCol).setValue(cell_('internalNotes', String(payload.internalNotes)));
  }

  SpreadsheetApp.flush();

  return { ok: true, data: { row: serializeSingleRow_(sh, targetRow, tab) } };
}

function computeEnquiryId_(row) {
  var receivedRaw = String(row[0] === undefined || row[0] === null ? '' : row[0]).trim();
  var topic = stripApostrophe_(row[2]);
  var name = stripApostrophe_(row[3]);
  var email = stripApostrophe_(row[4]);
  var message = stripApostrophe_(row[6]);
  var input = receivedRaw + '|' + topic + '|' + name + '|' + email + '|' + message;
  var digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    Utilities.newBlob(input, 'text/plain; charset=UTF-8').getBytes()
  );
  return 'ENQ-' + bytesToHex_(digest).slice(0, 10).toUpperCase();
}

/* ---------- Replay & Crypto Helpers ---------- */

function computeHmacHex_(message, secret) {
  var msgBytes = Utilities.newBlob(message, 'text/plain; charset=UTF-8').getBytes();
  var keyBytes = Utilities.newBlob(secret, 'text/plain; charset=UTF-8').getBytes();
  return bytesToHex_(Utilities.computeHmacSha256Signature(msgBytes, keyBytes));
}

function bytesToHex_(bytes) {
  var hex = [];
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i];
    if (b < 0) { b += 256; }
    var h = b.toString(16);
    hex.push(h.length === 1 ? '0' + h : h);
  }
  return hex.join('');
}

function constantTimeEqual_(a, b) {
  var sa = String(a || '');
  var sb = String(b || '');
  var len = Math.max(sa.length, sb.length);
  var diff = sa.length ^ sb.length;
  for (var i = 0; i < len; i++) {
    var ca = i < sa.length ? sa.charCodeAt(i) : 0;
    var cb = i < sb.length ? sb.charCodeAt(i) : 0;
    diff |= (ca ^ cb);
  }
  return diff === 0;
}

function loadReplayCache_() {
  var raw = PropertiesService.getScriptProperties().getProperty(REPLAY_CACHE_KEY);
  if (!raw) { return {}; }
  try {
    var parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (e) {
    return {};
  }
}

function saveReplayCache_(cache, nowSec) {
  var cutoff = nowSec - (SIGNATURE_TTL_SEC * 2);
  var keys = Object.keys(cache);
  var kept = [];
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    var entry = cache[k];
    var ts = typeof entry === 'number' ? entry : (entry && entry.ts ? entry.ts : 0);
    if (ts >= cutoff) {
      kept.push({ k: k, ts: ts, val: entry });
    }
  }
  kept.sort(function (a, b) { return b.ts - a.ts; });
  if (kept.length > MAX_REPLAY_ENTRIES) {
    kept = kept.slice(0, MAX_REPLAY_ENTRIES);
  }
  var next = {};
  for (var j = 0; j < kept.length; j++) {
    next[kept[j].k] = kept[j].val;
  }
  PropertiesService.getScriptProperties().setProperty(REPLAY_CACHE_KEY, JSON.stringify(next));
}

function getSpreadsheet_() {
  var id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (id && String(id).trim()) {
    return SpreadsheetApp.openById(String(id).trim());
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

function stripApostrophe_(v) {
  if (v === undefined || v === null) { return ''; }
  var s = String(v).trim();
  if (s.charAt(0) === "'") { return s.slice(1); }
  return s;
}

/* ---------- Existing Sheet Setup, Formatting & Notifications ---------- */

/** Run once from the editor: creates and formats the tabs and the Dashboard. Safe to run again. */
function setup() {
  var ss = getSpreadsheet_();
  ss.setSpreadsheetTimeZone('Asia/Kolkata');
  Object.keys(TABS).forEach(function (k) { buildTab_(ss, k); });
  buildDashboard_(ss);
  var blank = ss.getSheetByName('Sheet1');
  if (blank && blank.getLastRow() === 0 && ss.getSheets().length > 1) { ss.deleteSheet(blank); }
  ss.setActiveSheet(ss.getSheetByName('Dashboard'));
  ss.moveActiveSheet(1);
}

/** Run from the editor to add one fake booking and check everything works. Delete the row afterwards. */
function testBooking() {
  var res = doPost({ postData: { contents: JSON.stringify({ type: 'booking', data: {
    ref: 'SA-TEST-0000', service: 'Match Coverage', sport: 'Football', date: Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd'),
    kickoff: '18:00', rate: 'Peak', hours: 2, ground: 'Test ground', mapPin: '', total: 3200, advance: 1600,
    name: 'Test booking — delete me', team: 'Test FC', phone: '+91 9999999999', email: 'test@example.com', whatsappUpdates: 'Yes', notes: ''
  } }) } });
  console.log(res.getContent());
}

function cell_(key, v) {
  if (v === undefined || v === null) { return ''; }
  if ((key === 'date' || key === 'firstDate') && /^\d{4}-\d{2}-\d{2}$/.test(String(v))) {
    var p = String(v).split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }
  if (typeof v === 'number' || v instanceof Date) { return v; }
  var s = String(v).slice(0, 2000);
  if (key === 'mapPin' && /^https:\/\/www\.google\.com\/maps\?q=[-0-9.,]+$/.test(s)) {
    return '=HYPERLINK("' + s + '","Open map")';
  }
  if (/^[=+\-@]/.test(s)) { s = "'" + s; }
  return s;
}

function buildTab_(ss, key) {
  var tab = TABS[key];
  var sh = ss.getSheetByName(tab.name) || ss.insertSheet(tab.name);
  var headers = tab.cols.map(function (c) { return c[0]; });
  sh.getRange(1, 1, 1, headers.length).setValues([headers])
    .setFontWeight('bold').setFontColor('#FFFFFF').setBackground(RED).setFontFamily('Arial');
  sh.setFrozenRows(1);
  sh.setFrozenColumns(3);
  tab.widths.forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  if (sh.getMaxColumns() > headers.length) { sh.deleteColumns(headers.length + 1, sh.getMaxColumns() - headers.length); }
  formatBody_(sh, tab);
  if (!sh.getFilter()) { sh.getRange(1, 1, sh.getMaxRows(), headers.length).createFilter(); }
  return sh;
}

function formatBody_(sh, tab) {
  var headers = tab.cols.map(function (c) { return c[0]; });
  var rows = sh.getMaxRows() - 1;
  var col = function (name) { return headers.indexOf(name) + 1; };
  sh.getRange(2, 1, rows, headers.length).setFontFamily('Arial').setVerticalAlignment('top');
  sh.getRange(2, col('Received'), rows, 1).setNumberFormat('dd mmm yyyy, h:mm am/pm');
  ['Match date', 'First date'].forEach(function (h) { if (col(h)) { sh.getRange(2, col(h), rows, 1).setNumberFormat('ddd dd mmm yyyy'); } });
  ['Est. total (₹)', 'Advance (₹)'].forEach(function (h) { if (col(h)) { sh.getRange(2, col(h), rows, 1).setNumberFormat('₹#,##0'); } });
  ['Notes', 'Internal notes', 'Message', 'Dates'].forEach(function (h) { if (col(h)) { sh.getRange(2, col(h), rows, 1).setWrap(true); } });

  var status = sh.getRange(2, col('Status'), rows, 1);
  status.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).setAllowInvalid(false).build());
  var colours = { 'New': ['#FDECEC', RED], 'Contacted': ['#FFF4E0', '#8A5A00'], 'Confirmed': ['#E8F1FF', '#1A4FA0'],
    'Advance paid': ['#E6F6EC', '#1E7A3E'], 'Completed': ['#F0F0F0', '#555555'], 'Cancelled': ['#F5F5F5', '#999999'] };
  var rules = Object.keys(colours).map(function (s) {
    return SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(s)
      .setBackground(colours[s][0]).setFontColor(colours[s][1]).setBold(s === 'New').setRanges([status]).build();
  });
  sh.setConditionalFormatRules(rules);
}

function buildDashboard_(ss) {
  var sh = ss.getSheetByName('Dashboard') || ss.insertSheet('Dashboard');
  sh.clear();
  sh.setHiddenGridlines(true);
  sh.getRange('A1').setValue('SportsAlgo — website bookings').setFontSize(18).setFontWeight('bold').setFontColor(RED);
  sh.getRange('A2').setValue('Updates by itself. Change a request\'s Status in its own tab.').setFontColor('#777777');

  var B = "'Bookings'!", E = "'School & venue requests'!", Q = "'Enquiries'!";
  var table = [
    ['', 'Bookings', 'School & venue', 'Enquiries'],
    ['New (needs a reply)', '=COUNTIF(' + B + 'C2:C,"New")', '=COUNTIF(' + E + 'C2:C,"New")', '=COUNTIF(' + Q + 'B2:B,"New")'],
    ['Contacted', '=COUNTIF(' + B + 'C2:C,"Contacted")', '=COUNTIF(' + E + 'C2:C,"Contacted")', '=COUNTIF(' + Q + 'B2:B,"Contacted")'],
    ['Confirmed', '=COUNTIF(' + B + 'C2:C,"Confirmed")', '=COUNTIF(' + E + 'C2:C,"Confirmed")', ''],
    ['Advance paid', '=COUNTIF(' + B + 'C2:C,"Advance paid")', '=COUNTIF(' + E + 'C2:C,"Advance paid")', ''],
    ['Received in the last 7 days', '=COUNTIF(' + B + 'A2:A,">="&(TODAY()-7))', '=COUNTIF(' + E + 'A2:A,">="&(TODAY()-7))', '=COUNTIF(' + Q + 'A2:A,">="&(TODAY()-7))'],
    ['Total received', '=COUNTA(' + B + 'B2:B)', '=COUNTA(' + E + 'B2:B)', '=COUNTA(' + Q + 'A2:A)']
  ];
  sh.getRange(4, 1, table.length, 4).setValues(table).setFontFamily('Arial');
  sh.getRange(4, 1, 1, 4).setFontWeight('bold').setFontColor('#FFFFFF').setBackground(RED);
  sh.getRange(5, 1, 1, 4).setFontWeight('bold').setFontColor(RED);
  sh.getRange(5, 2, table.length - 1, 3).setHorizontalAlignment('center');

  sh.getRange('A13').setValue('Upcoming matches (not cancelled)').setFontWeight('bold').setFontSize(13);
  var up = [['Match date', 'Kick-off', 'Status', 'Ref', 'Name', 'Phone', 'Ground', 'Hours', 'Est. total (₹)']];
  sh.getRange(14, 1, 1, up[0].length).setValues(up).setFontWeight('bold').setFontColor('#FFFFFF').setBackground(RED);
  sh.getRange('A15').setFormula(
    '=IFERROR(SORT(FILTER({' + B + 'D2:D,' + B + 'E2:E,' + B + 'C2:C,' + B + 'B2:B,' + B + 'N2:N,' + B + 'P2:P,' + B + 'J2:J,' + B + 'G2:G,' + B + 'L2:L},' +
    B + 'D2:D>=TODAY(),' + B + 'C2:C<>"Cancelled",' + B + 'C2:C<>"Completed"),1,TRUE),"No upcoming matches yet")');
  sh.getRange('A15:A200').setNumberFormat('ddd dd mmm yyyy');
  sh.getRange('I15:I200').setNumberFormat('₹#,##0');
  [200, 120, 130, 90, 120, 150, 140, 220, 70, 110].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  sh.setColumnWidth(1, 210);
}

function notify_(ss, type, tab, d) {
  var to = NOTIFY_EMAIL || Session.getEffectiveUser().getEmail();
  if (!to) { return; }
  var titles = { booking: 'New booking', event: 'New school/venue request', enquiry: 'New website enquiry' };
  var who = d.name || d.orgName || d.contact || 'someone';
  var subject = titles[type] + (d.ref ? ' ' + d.ref : '') + ' — ' + who;
  var lines = tab.cols.filter(function (c) { return c[1] && c[1] !== 'received' && c[1] !== 'status' && d[c[1]] !== '' && d[c[1]] != null; })
    .map(function (c) { return c[0] + ': ' + d[c[1]]; });
  lines.push('', 'Open the sheet: ' + ss.getUrl() + '#gid=' + ss.getSheetByName(tab.name).getSheetId());
  try { MailApp.sendEmail(to, subject, lines.join('\n')); } catch (e) { console.error(e); }
}

function text_(s) { return ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.TEXT); }
function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
