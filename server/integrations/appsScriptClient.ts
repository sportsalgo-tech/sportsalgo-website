import crypto from 'crypto';
import type {
  BackendHealth,
  BookingRecord,
  BookingStatus,
  EnquiryRecord,
  EventRequestRecord,
  WriteMode,
} from '../../src/types/index.js';
import {
  parseBookingRows,
  parseEnquiryRows,
  parseEventRows,
} from '../utils/sheetsParser.js';
import { isAllowlistConfigured, isFirebaseAdminConfigured } from '../auth/firebaseAdmin.js';
import { ensureServerEnvLoaded } from '../config/env.js';

export type AppsScriptAction =
  | 'admin_getSnapshot'
  | 'admin_getDashboard'
  | 'admin_getBookings'
  | 'admin_getBooking'
  | 'admin_getEvents'
  | 'admin_getEnquiries'
  | 'admin_updateBooking'
  | 'admin_updateEvent'
  | 'admin_updateEnquiry';

export interface SignedEnvelope {
  version: 'v1';
  adminAction: AppsScriptAction;
  timestamp: number;
  nonce: string;
  payload: string;
  signature: string;
}

export class AppsScriptError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode = 500, code = 'APPS_SCRIPT_ERROR') {
    super(message);
    this.name = 'AppsScriptError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

function cleanEnv(val?: string): string {
  if (!val) return '';
  return val.trim().replace(/^["']|["']$/g, '');
}

function isValidAppsScriptUrl(url: string): boolean {
  if (!url || !url.startsWith('https://')) return false;
  if (url.includes('YOUR_SCRIPT_ID') || url.includes('YOUR_DEPLOYMENT_ID')) return false;
  return true;
}

function isValidHmacSecret(secret: string): boolean {
  if (!secret) return false;
  if (
    secret.includes('GENERATE_A_STRONG') ||
    secret.includes('YOUR_ADMIN_HMAC_SECRET') ||
    secret.includes('replace-with')
  ) {
    return false;
  }
  return true;
}

const REQUEST_TIMEOUT_MS = 15000;

export function buildSignedEnvelope(
  action: AppsScriptAction,
  payloadObj: Record<string, unknown>,
  secret: string,
  timestampOverride?: number,
  nonceOverride?: string
): SignedEnvelope {
  const timestamp = timestampOverride ?? Math.floor(Date.now() / 1000);
  const nonce = nonceOverride ?? crypto.randomBytes(16).toString('hex');
  const serializedPayload = JSON.stringify(payloadObj || {});
  const canonical = `v1:${timestamp}:${nonce}:${action}:${serializedPayload}`;
  const signature = crypto
    .createHmac('sha256', secret)
    .update(canonical, 'utf8')
    .digest('hex');

  return {
    version: 'v1',
    adminAction: action,
    timestamp,
    nonce,
    payload: serializedPayload,
    signature,
  };
}

function mapAppsScriptFailure(code?: string, errorMsg?: string): AppsScriptError {
  switch (code) {
    case 'ADMIN_SECRET_NOT_CONFIGURED':
      return new AppsScriptError(
        'Apps Script ADMIN_HMAC_SECRET is not configured in Script Properties.',
        503,
        code
      );
    case 'INVALID_SIGNATURE':
      return new AppsScriptError(
        'Apps Script rejected the request signature. Verify APPS_SCRIPT_ADMIN_SECRET matches Script Properties.',
        502,
        code
      );
    case 'EXPIRED_REQUEST':
    case 'REPLAY_DETECTED':
      return new AppsScriptError(
        errorMsg || 'Signed request expired or was replayed. Please retry.',
        409,
        code
      );
    case 'LOCK_TIMEOUT':
      return new AppsScriptError(
        'Google Sheet is busy processing another submission. Please retry in a moment.',
        503,
        code
      );
    case 'NOT_FOUND':
      return new AppsScriptError(errorMsg || 'Record not found in spreadsheet.', 404, code);
    case 'DUPLICATE_REF':
    case 'AMBIGUOUS_ENQUIRY':
    case 'CONFLICT_STALE_STATE':
      return new AppsScriptError(
        errorMsg || 'Record conflict detected in spreadsheet.',
        409,
        code
      );
    case 'VALIDATION_ERROR':
    case 'INVALID_PAYLOAD':
    case 'UNKNOWN_ACTION':
      return new AppsScriptError(errorMsg || 'Invalid request payload.', 400, code);
    default:
      return new AppsScriptError(
        errorMsg || 'Apps Script administrative request failed.',
        502,
        code || 'APPS_SCRIPT_ERROR'
      );
  }
}

export class AppsScriptClient {
  private url: string;
  private secret: string;

  constructor(url?: string, secret?: string) {
    if (url === undefined || secret === undefined) {
      ensureServerEnvLoaded();
    }
    const primaryUrl = cleanEnv(url ?? process.env.APPS_SCRIPT_ADMIN_URL);
    const fallbackUrl = cleanEnv(process.env.BOOKINGS_SHEET_URL);
    this.url = primaryUrl || fallbackUrl;
    this.secret = cleanEnv(secret ?? process.env.APPS_SCRIPT_ADMIN_SECRET);
  }

  public getAppsScriptUrl(): string {
    if (!isValidAppsScriptUrl(this.url)) {
      return '';
    }
    return this.url;
  }

  public isConfigured(): boolean {
    return Boolean(this.getAppsScriptUrl() && isValidHmacSecret(this.secret));
  }

  public getWriteMode(): WriteMode {
    const writesEnabled = cleanEnv(process.env.ENABLE_SHEETS_WRITES).toLowerCase() === 'true';
    if (!writesEnabled || !this.isConfigured()) {
      return 'disabled';
    }
    return 'apps_script';
  }

  public getHealth(): BackendHealth {
    const urlOk = Boolean(this.getAppsScriptUrl());
    const secretOk = isValidHmacSecret(this.secret);
    const writeMode = this.getWriteMode();
    return {
      firebaseAdminConfigured: isFirebaseAdminConfigured() && isAllowlistConfigured(),
      appsScriptUrlConfigured: urlOk,
      appsScriptSecretConfigured: secretOk,
      appsScriptConfigured: urlOk && secretOk,
      writeMode,
      writesEnabled: writeMode === 'apps_script',
    };
  }

  private assertConfigured(): string {
    const targetUrl = this.getAppsScriptUrl();
    if (!targetUrl) {
      throw new AppsScriptError(
        'APPS_SCRIPT_ADMIN_URL (or BOOKINGS_SHEET_URL) is not configured.',
        503,
        'APPS_SCRIPT_NOT_CONFIGURED'
      );
    }
    if (!isValidHmacSecret(this.secret)) {
      throw new AppsScriptError(
        'APPS_SCRIPT_ADMIN_SECRET is not configured on the server.',
        503,
        'ADMIN_SECRET_NOT_CONFIGURED'
      );
    }
    return targetUrl;
  }

  private assertWritesPermitted(): void {
    if (this.getWriteMode() !== 'apps_script') {
      throw new AppsScriptError(
        'Administrative spreadsheet writes are disabled (ENABLE_SHEETS_WRITES="false"). Complete Apps Script deployment verification before enabling writes.',
        423,
        'WRITES_DISABLED'
      );
    }
  }

  private async callAppsScript<T>(
    action: AppsScriptAction,
    payload: Record<string, unknown> = {}
  ): Promise<T> {
    const targetUrl = this.assertConfigured();
    const envelope = buildSignedEnvelope(action, payload, this.secret);

    let response: Response;
    try {
      response = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(envelope),
        redirect: 'follow',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err: unknown) {
      const isTimeout =
        err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
      throw new AppsScriptError(
        isTimeout
          ? 'Google Apps Script timed out while syncing with the spreadsheet.'
          : 'Unable to reach the Google Apps Script backend.',
        504,
        isTimeout ? 'APPS_SCRIPT_TIMEOUT' : 'APPS_SCRIPT_NETWORK_ERROR'
      );
    }

    const rawText = await response.text();
    if (!response.ok) {
      throw new AppsScriptError(
        `Apps Script returned HTTP ${response.status}.`,
        502,
        'APPS_SCRIPT_HTTP_ERROR'
      );
    }

    let parsed: { ok?: boolean; code?: string; error?: string; data?: T };
    try {
      parsed = JSON.parse(rawText) as { ok?: boolean; code?: string; error?: string; data?: T };
    } catch {
      throw new AppsScriptError(
        'Apps Script returned an unexpected non-JSON response. Ensure the upgraded Code.gs deployment is active.',
        502,
        'APPS_SCRIPT_INVALID_RESPONSE'
      );
    }

    if (!parsed || parsed.ok !== true || parsed.data === undefined) {
      throw mapAppsScriptFailure(parsed?.code, parsed?.error);
    }

    return parsed.data;
  }

  async getSnapshotRaw(): Promise<{
    bookings: BookingRecord[];
    events: EventRequestRecord[];
    enquiries: EnquiryRecord[];
    fetchedAt: string;
  }> {
    const data = await this.callAppsScript<{
      bookings?: unknown[][];
      events?: unknown[][];
      enquiries?: unknown[][];
      fetchedAt?: string;
    }>('admin_getSnapshot');

    return {
      bookings: parseBookingRows(Array.isArray(data.bookings) ? data.bookings : []),
      events: parseEventRows(Array.isArray(data.events) ? data.events : []),
      enquiries: parseEnquiryRows(Array.isArray(data.enquiries) ? data.enquiries : []),
      fetchedAt: data.fetchedAt || new Date().toISOString(),
    };
  }

  async getBookings(): Promise<BookingRecord[]> {
    const data = await this.callAppsScript<{ bookings?: unknown[][] }>('admin_getBookings');
    return parseBookingRows(Array.isArray(data.bookings) ? data.bookings : []);
  }

  async getBookingByRef(ref: string): Promise<BookingRecord> {
    const data = await this.callAppsScript<{ row?: unknown[] }>('admin_getBooking', { ref });
    const parsed = parseBookingRows(data.row ? [data.row] : []);
    if (parsed.length === 0) {
      throw new AppsScriptError(`Booking ${ref} could not be parsed.`, 404, 'NOT_FOUND');
    }
    return parsed[0];
  }

  async getEvents(): Promise<EventRequestRecord[]> {
    const data = await this.callAppsScript<{ events?: unknown[][] }>('admin_getEvents');
    return parseEventRows(Array.isArray(data.events) ? data.events : []);
  }

  async getEnquiries(): Promise<EnquiryRecord[]> {
    const data = await this.callAppsScript<{ enquiries?: unknown[][] }>('admin_getEnquiries');
    return parseEnquiryRows(Array.isArray(data.enquiries) ? data.enquiries : []);
  }

  async updateBooking(
    ref: string,
    updates: {
      status?: BookingStatus;
      expectedStatus?: BookingStatus;
      internalNotes?: string;
      operationId?: string;
    }
  ): Promise<BookingRecord> {
    this.assertWritesPermitted();
    const data = await this.callAppsScript<{ row?: unknown[] }>('admin_updateBooking', {
      ref,
      status: updates.status,
      expectedStatus: updates.expectedStatus,
      internalNotes: updates.internalNotes,
      operationId: updates.operationId || `op_${crypto.randomUUID()}`,
    });
    const parsed = parseBookingRows(data.row ? [data.row] : []);
    if (parsed.length === 0) {
      throw new AppsScriptError(`Updated booking ${ref} verification failed.`, 502, 'VERIFY_FAILED');
    }
    return parsed[0];
  }

  async updateEvent(
    ref: string,
    updates: {
      status?: BookingStatus;
      expectedStatus?: BookingStatus;
      internalNotes?: string;
      operationId?: string;
    }
  ): Promise<EventRequestRecord> {
    this.assertWritesPermitted();
    const data = await this.callAppsScript<{ row?: unknown[] }>('admin_updateEvent', {
      ref,
      status: updates.status,
      expectedStatus: updates.expectedStatus,
      internalNotes: updates.internalNotes,
      operationId: updates.operationId || `op_${crypto.randomUUID()}`,
    });
    const parsed = parseEventRows(data.row ? [data.row] : []);
    if (parsed.length === 0) {
      throw new AppsScriptError(`Updated request ${ref} verification failed.`, 502, 'VERIFY_FAILED');
    }
    return parsed[0];
  }

  async updateEnquiry(
    id: string,
    updates: {
      status?: BookingStatus;
      expectedStatus?: BookingStatus;
      internalNotes?: string;
      operationId?: string;
    }
  ): Promise<EnquiryRecord> {
    this.assertWritesPermitted();
    const data = await this.callAppsScript<{ row?: unknown[] }>('admin_updateEnquiry', {
      id,
      status: updates.status,
      expectedStatus: updates.expectedStatus,
      internalNotes: updates.internalNotes,
      operationId: updates.operationId || `op_${crypto.randomUUID()}`,
    });
    const parsed = parseEnquiryRows(data.row ? [data.row] : []);
    if (parsed.length === 0) {
      throw new AppsScriptError(`Updated enquiry ${id} verification failed.`, 502, 'VERIFY_FAILED');
    }
    return parsed[0];
  }
}
