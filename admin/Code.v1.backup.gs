/**
 * SportsAlgo — website booking log (Google Apps Script, bound to the "SportsAlgo Website Bookings" sheet).
 *
 * What it does
 *   - The website POSTs every booking, school/venue quote request and contact message here.
 *   - Each one becomes a row in the right tab with Status = "New", newest at the top.
 *   - An email alert goes to NOTIFY_EMAIL (blank = the sheet owner).
 *
 * Setup: see SETUP.md. In short: paste this file, run setup() once, then
 * Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone) and
 * put the /exec URL into site/site-config.js → BOOKINGS_SHEET_URL.
 */

var NOTIFY_EMAIL = 'sanidhya494@gmail.com';   // who gets the new-request emails. Comma-separate to add more, e.g. 'sanidhya494@gmail.com, piyush@sportsalgo.in'.
var STATUSES = ['New', 'Contacted', 'Confirmed', 'Advance paid', 'Completed', 'Cancelled'];
var RED = '#C41E1E';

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

/** Receives a submission from the website. */
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var tab = TABS[payload.type];
    if (!tab) { return text_('ignored'); }
    var d = payload.data || {};
    d.received = new Date();
    d.status = 'New';
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName(tab.name) || buildTab_(ss, payload.type);
    var row = tab.cols.map(function (c) { return cell_(c[1], d[c[1]]); });
    var at = sh.getLastRow() + 1;
    if (at > sh.getMaxRows()) { sh.insertRowsAfter(sh.getMaxRows(), 500); formatBody_(sh, tab); }
    sh.getRange(at, 1, 1, row.length).setValues([row]);
    if (at > 2) { sh.getRange(2, 1, at - 1, row.length).sort({ column: 1, ascending: false }); }  // newest first
    notify_(ss, payload.type, tab, d);
    return text_('ok');
  } catch (err) {
    console.error(err);
    return text_('error');
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

/** Opening the /exec URL in a browser just confirms it is running. */
function doGet() {
  return text_('SportsAlgo booking log is running.');
}

/** Run once from the editor: creates and formats the tabs and the Dashboard. Safe to run again. */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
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

/* ---------- helpers ---------- */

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
  // Stop anything a visitor types from being run as a formula (+91…, =…, @…, -…).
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
