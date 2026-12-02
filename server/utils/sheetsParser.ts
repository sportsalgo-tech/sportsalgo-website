import crypto from 'crypto';
import {
  BOOKING_STATUSES,
  type BookingRecord,
  type BookingStatus,
  type EventRequestRecord,
  type EnquiryRecord,
} from '../../src/types/index.js';

const VALID_STATUS_SET = new Set<string>(BOOKING_STATUSES);

// Google Sheets date serial epoch is 1899-12-30T00:00:00 in spreadsheet's local timezone
const SHEETS_EPOCH_MS = Date.UTC(1899, 11, 30);

export function normalizeStatus(raw: unknown): BookingStatus {
  const s = String(raw ?? '').trim();
  if (VALID_STATUS_SET.has(s)) {
    return s as BookingStatus;
  }
  return 'New';
}

export function stripFormulaEscape(raw: unknown): string {
  if (raw === undefined || raw === null) return '';
  const s = String(raw).trim();
  if (s.startsWith("'")) {
    return s.slice(1);
  }
  return s;
}

export function sanitizeForSheetCell(val: string): string {
  const s = val.slice(0, 2000);
  if (/^[=+\-@]/.test(s)) {
    return "'" + s;
  }
  return s;
}

export function parseNumber(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw;
  }
  const cleaned = String(raw ?? '')
    .replace(/[₹,\s]/g, '')
    .trim();
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Extracts Google Maps URL from `=HYPERLINK("https://...", "Open map")` or raw URL
 */
export function parseMapPin(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';

  const hyperlinkMatch = s.match(/^=HYPERLINK\(\s*"([^"]+)"/i);
  if (hyperlinkMatch && hyperlinkMatch[1]) {
    return hyperlinkMatch[1];
  }

  if (/^https?:\/\//i.test(s)) {
    return s;
  }

  return '';
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Parses Google Sheets serial date numbers, YYYY-MM-DD strings, or formatted date strings.
 * Returns normalized ISO string/date alongside human-readable display text.
 */
export function parseSheetDate(
  raw: unknown,
  includeTime = false
): { iso: string; display: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { iso: '', display: '' };
  }

  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000) {
    const ms = SHEETS_EPOCH_MS + Math.round(raw * 86400000);
    const d = new Date(ms);
    const yyyy = d.getUTCFullYear();
    const mm = pad2(d.getUTCMonth() + 1);
    const dd = pad2(d.getUTCDate());
    const datePart = `${yyyy}-${mm}-${dd}`;
    const dayName = DAYS_SHORT[d.getUTCDay()];
    const monName = MONTHS_SHORT[d.getUTCMonth()];

    if (!includeTime) {
      return {
        iso: datePart,
        display: `${dayName}, ${d.getUTCDate()} ${monName} ${yyyy}`,
      };
    }

    const hrs24 = d.getUTCHours();
    const mins = pad2(d.getUTCMinutes());
    const secs = pad2(d.getUTCSeconds());
    const ampm = hrs24 >= 12 ? 'pm' : 'am';
    const hrs12 = hrs24 % 12 || 12;

    return {
      iso: `${datePart}T${pad2(hrs24)}:${mins}:${secs}+05:30`,
      display: `${d.getUTCDate()} ${monName} ${yyyy}, ${hrs12}:${mins} ${ampm}`,
    };
  }

  const s = stripFormulaEscape(raw);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, dNum] = s.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, dNum));
    return {
      iso: s,
      display: `${DAYS_SHORT[dt.getUTCDay()]}, ${dNum} ${MONTHS_SHORT[m - 1]} ${y}`,
    };
  }

  const parsed = Date.parse(s);
  if (!Number.isNaN(parsed)) {
    const dt = new Date(parsed);
    const ist = new Date(dt.getTime() + 5.5 * 60 * 60 * 1000);
    const yyyy = ist.getUTCFullYear();
    const mm = pad2(ist.getUTCMonth() + 1);
    const dd = pad2(ist.getUTCDate());
    if (!includeTime) {
      return {
        iso: `${yyyy}-${mm}-${dd}`,
        display: `${DAYS_SHORT[ist.getUTCDay()]}, ${ist.getUTCDate()} ${MONTHS_SHORT[ist.getUTCMonth()]} ${yyyy}`,
      };
    }
    const hrs24 = ist.getUTCHours();
    const mins = pad2(ist.getUTCMinutes());
    const ampm = hrs24 >= 12 ? 'pm' : 'am';
    const hrs12 = hrs24 % 12 || 12;
    return {
      iso: dt.toISOString(),
      display: `${ist.getUTCDate()} ${MONTHS_SHORT[ist.getUTCMonth()]} ${yyyy}, ${hrs12}:${mins} ${ampm}`,
    };
  }

  return { iso: s, display: s };
}

export function formatKickoff(raw: unknown): string {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 && raw < 1) {
    const totalMinutes = Math.round(raw * 24 * 60);
    const hrs = Math.floor(totalMinutes / 60) % 24;
    const mins = totalMinutes % 60;
    return `${pad2(hrs)}:${pad2(mins)}`;
  }
  return stripFormulaEscape(raw);
}

/**
 * Generates a deterministic fingerprint ID for an Enquiry row (which lacks a Ref column).
 */
export function computeEnquiryId(row: unknown[]): string {
  const receivedRaw = String(row[0] ?? '').trim();
  const topic = stripFormulaEscape(row[2]);
  const name = stripFormulaEscape(row[3]);
  const email = stripFormulaEscape(row[4]);
  const message = stripFormulaEscape(row[6]);

  const input = `${receivedRaw}|${topic}|${name}|${email}|${message}`;
  const hash = crypto.createHash('sha256').update(input).digest('hex').slice(0, 10).toUpperCase();
  return `ENQ-${hash}`;
}

/**
 * Parses rows from the "Bookings" tab (A2:T)
 */
export function parseBookingRows(rows: unknown[][]): BookingRecord[] {
  const refCounts = new Map<string, number>();

  const mapped: BookingRecord[] = [];
  for (const row of rows) {
    if (!row || row.every((c) => c === '' || c === null || c === undefined)) {
      continue;
    }

    const ref = stripFormulaEscape(row[1]);
    if (!ref && !stripFormulaEscape(row[13])) {
      continue;
    }

    if (ref) {
      refCounts.set(ref, (refCounts.get(ref) || 0) + 1);
    }

    const received = parseSheetDate(row[0], true);
    const matchDate = parseSheetDate(row[3], false);

    mapped.push({
      id: ref,
      received: received.iso,
      receivedDisplay: received.display,
      ref,
      status: normalizeStatus(row[2]),
      matchDate: matchDate.iso,
      matchDateDisplay: matchDate.display,
      kickoff: formatKickoff(row[4]),
      rate: stripFormulaEscape(row[5]),
      hours: parseNumber(row[6]),
      service: stripFormulaEscape(row[7]),
      sport: stripFormulaEscape(row[8]),
      ground: stripFormulaEscape(row[9]),
      mapPin: parseMapPin(row[10]),
      estTotal: parseNumber(row[11]),
      advance: parseNumber(row[12]),
      name: stripFormulaEscape(row[13]),
      team: stripFormulaEscape(row[14]),
      phone: stripFormulaEscape(row[15]),
      email: stripFormulaEscape(row[16]),
      whatsappUpdates: stripFormulaEscape(row[17]),
      notes: stripFormulaEscape(row[18]),
      internalNotes: stripFormulaEscape(row[19]),
    });
  }

  return mapped.map((item) => ({
    ...item,
    duplicateRef: item.ref ? (refCounts.get(item.ref) || 0) > 1 : false,
  }));
}

/**
 * Parses rows from the "School & venue requests" tab (A2:S)
 */
export function parseEventRows(rows: unknown[][]): EventRequestRecord[] {
  const refCounts = new Map<string, number>();
  const mapped: EventRequestRecord[] = [];

  for (const row of rows) {
    if (!row || row.every((c) => c === '' || c === null || c === undefined)) {
      continue;
    }

    const ref = stripFormulaEscape(row[1]);
    if (!ref && !stripFormulaEscape(row[5])) {
      continue;
    }

    if (ref) {
      refCounts.set(ref, (refCounts.get(ref) || 0) + 1);
    }

    const received = parseSheetDate(row[0], true);
    const firstDate = parseSheetDate(row[3], false);

    mapped.push({
      id: ref,
      received: received.iso,
      receivedDisplay: received.display,
      ref,
      status: normalizeStatus(row[2]),
      firstDate: firstDate.iso,
      firstDateDisplay: firstDate.display,
      orgType: stripFormulaEscape(row[4]),
      orgName: stripFormulaEscape(row[5]),
      venue: stripFormulaEscape(row[6]),
      contact: stripFormulaEscape(row[7]),
      role: stripFormulaEscape(row[8]),
      phone: stripFormulaEscape(row[9]),
      email: stripFormulaEscape(row[10]),
      service: stripFormulaEscape(row[11]),
      sports: stripFormulaEscape(row[12]),
      event: stripFormulaEscape(row[13]),
      dates: stripFormulaEscape(row[14]),
      days: parseNumber(row[15]),
      totalHours: parseNumber(row[16]),
      notes: stripFormulaEscape(row[17]),
      internalNotes: stripFormulaEscape(row[18]),
    });
  }

  return mapped.map((item) => ({
    ...item,
    duplicateRef: item.ref ? (refCounts.get(item.ref) || 0) > 1 : false,
  }));
}

/**
 * Parses rows from the "Enquiries" tab (A2:H)
 */
export function parseEnquiryRows(rows: unknown[][]): EnquiryRecord[] {
  const mapped: EnquiryRecord[] = [];

  for (const row of rows) {
    if (!row || row.every((c) => c === '' || c === null || c === undefined)) {
      continue;
    }

    const name = stripFormulaEscape(row[3]);
    const message = stripFormulaEscape(row[6]);
    if (!name && !message) {
      continue;
    }

    const received = parseSheetDate(row[0], true);

    mapped.push({
      id: computeEnquiryId(row),
      received: received.iso,
      receivedDisplay: received.display,
      status: normalizeStatus(row[1]),
      topic: stripFormulaEscape(row[2]),
      name,
      email: stripFormulaEscape(row[4]),
      phone: stripFormulaEscape(row[5]),
      message,
      internalNotes: stripFormulaEscape(row[7]),
    });
  }

  return mapped;
}
