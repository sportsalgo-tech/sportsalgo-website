import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { describe, expect, it } from 'vitest';
import { buildSignedEnvelope } from '../../server/integrations/appsScriptClient';

function createAppsScriptHarness(options?: {
  hmacSecret?: string;
  bookingRows?: unknown[][];
  enquiryRows?: unknown[][];
}) {
  const code = fs.readFileSync(path.resolve(process.cwd(), 'admin/Code.gs'), 'utf8');
  const scriptProps: Record<string, string> = {};
  if (options?.hmacSecret !== undefined) {
    scriptProps.ADMIN_HMAC_SECRET = options.hmacSecret;
  }

  const tabsData: Record<string, { headers: string[]; rows: unknown[][] }> = {
    Bookings: {
      headers: [
        'Received',
        'Ref',
        'Status',
        'Match date',
        'Kick-off',
        'Rate',
        'Hours',
        'Service',
        'Sport',
        'Ground',
        'Map pin',
        'Est. total (₹)',
        'Advance (₹)',
        'Name',
        'Team',
        'Phone',
        'Email',
        'WhatsApp updates',
        'Notes',
        'Internal notes',
      ],
      rows: options?.bookingRows ? options.bookingRows.map((r) => [...r]) : [],
    },
    'School & venue requests': {
      headers: [
        'Received',
        'Ref',
        'Status',
        'First date',
        'Type',
        'Organisation',
        'Venue',
        'Contact',
        'Role',
        'Phone',
        'Email',
        'Service',
        'Sports',
        'Event',
        'Dates',
        'Days',
        'Total hours',
        'Notes',
        'Internal notes',
      ],
      rows: [],
    },
    Enquiries: {
      headers: [
        'Received',
        'Status',
        'Topic',
        'Name',
        'Email',
        'Phone',
        'Message',
        'Internal notes',
      ],
      rows: options?.enquiryRows ? options.enquiryRows.map((r) => [...r]) : [],
    },
  };

  let mailSentCount = 0;

  function makeSheet(tabName: string) {
    const store = tabsData[tabName];
    if (!store) return null;
    return {
      getName: () => tabName,
      getSheetId: () => 123,
      getLastRow: () => 1 + store.rows.length,
      getMaxRows: () => 1000,
      insertRowsAfter: () => undefined,
      getRange: (row: number, col: number, numRows = 1, numCols = 1) => {
        const readMatrix = () => {
          const mat: unknown[][] = [];
          for (let r = 0; r < numRows; r++) {
            const absRow = row + r;
            const outRow: unknown[] = [];
            for (let c = 0; c < numCols; c++) {
              const absCol = col + c;
              if (absRow === 1) {
                outRow.push(store.headers[absCol - 1] ?? '');
              } else {
                const dataRow = store.rows[absRow - 2] || [];
                outRow.push(dataRow[absCol - 1] ?? '');
              }
            }
            mat.push(outRow);
          }
          return mat;
        };

        return {
          getValues: () => readMatrix(),
          getFormulas: () =>
            readMatrix().map((r) =>
              r.map((cell) => (typeof cell === 'string' && cell.startsWith('=') ? cell : ''))
            ),
          getValue: () => readMatrix()[0][0],
          setValue: (val: unknown) => {
            if (row >= 2) {
              while (store.rows.length < row - 1) store.rows.push([]);
              store.rows[row - 2][col - 1] = val;
            }
          },
          setValues: (vals: unknown[][]) => {
            for (let r = 0; r < vals.length; r++) {
              const absRow = row + r;
              if (absRow >= 2) {
                while (store.rows.length < absRow - 1) store.rows.push([]);
                for (let c = 0; c < vals[r].length; c++) {
                  store.rows[absRow - 2][col + c - 1] = vals[r][c];
                }
              }
            }
          },
          sort: () => undefined,
        };
      },
    };
  }

  const sandbox: Record<string, unknown> = {
    console,
    Math,
    Date,
    String,
    Number,
    JSON,
    Object,
    Array,
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k: string) => scriptProps[k] ?? null,
        setProperty: (k: string, v: string) => {
          scriptProps[k] = v;
        },
      }),
    },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => true,
        releaseLock: () => undefined,
      }),
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({
        getUrl: () => 'https://docs.google.com/spreadsheets/d/mock',
        getSheetByName: (name: string) => makeSheet(name),
      }),
      openById: () => ({
        getUrl: () => 'https://docs.google.com/spreadsheets/d/mock',
        getSheetByName: (name: string) => makeSheet(name),
      }),
      flush: () => undefined,
    },
    ContentService: {
      MimeType: { JSON: 'application/json', TEXT: 'text/plain' },
      createTextOutput: (txt: string) => ({
        _text: txt,
        setMimeType: function () {
          return this;
        },
      }),
    },
    Utilities: {
      newBlob: (str: string) => ({
        getBytes: () => Array.from(Buffer.from(str, 'utf8')).map((b) => (b > 127 ? b - 256 : b)),
      }),
      computeHmacSha256Signature: (msgBytes: number[], keyBytes: number[]) => {
        const msgBuf = Buffer.from(msgBytes.map((b) => (b < 0 ? b + 256 : b)));
        const keyBuf = Buffer.from(keyBytes.map((b) => (b < 0 ? b + 256 : b)));
        return Array.from(crypto.createHmac('sha256', keyBuf).update(msgBuf).digest()).map((b) =>
          b > 127 ? b - 256 : b
        );
      },
      DigestAlgorithm: { SHA_256: 'SHA-256' },
      computeDigest: (_alg: string, bytes: number[]) => {
        const buf = Buffer.from(bytes.map((b) => (b < 0 ? b + 256 : b)));
        return Array.from(crypto.createHash('sha256').update(buf).digest()).map((b) =>
          b > 127 ? b - 256 : b
        );
      },
      formatDate: (d: Date, _tz: string, fmt: string) => {
        if (fmt === 'yyyy-MM-dd') return d.toISOString().slice(0, 10);
        return d.toISOString().replace('Z', '+05:30');
      },
    },
    MailApp: {
      sendEmail: () => {
        mailSentCount += 1;
      },
    },
  };

  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);

  const invokeDoPost = (bodyObj: unknown) => {
    const fn = sandbox.doPost as (e: { postData: { contents: string } }) => { _text: string };
    const out = fn({ postData: { contents: JSON.stringify(bodyObj) } });
    return out._text;
  };

  return { invokeDoPost, tabsData, getMailSentCount: () => mailSentCount };
}

describe('admin/Code.gs contract verification', () => {
  const secret = 'contract_test_hmac_secret_987654';

  it('blocks forged/malformed admin envelopes and never falls back to public submission', () => {
    const h = createAppsScriptHarness({ hmacSecret: secret });

    // Forged adminAction with invalid signature
    const badEnv = buildSignedEnvelope('admin_getSnapshot', {}, 'wrong_secret');
    const res = JSON.parse(h.invokeDoPost(badEnv));
    expect(res.ok).toBe(false);
    expect(res.code).toBe('INVALID_SIGNATURE');
    expect(h.tabsData.Bookings.rows).toHaveLength(0);
    expect(h.getMailSentCount()).toBe(0);
  });

  it('rejects expired timestamps and nonce replays', () => {
    const h = createAppsScriptHarness({ hmacSecret: secret });

    // Expired timestamp (> 300s old)
    const oldTs = Math.floor(Date.now() / 1000) - 600;
    const expiredEnv = buildSignedEnvelope('admin_getSnapshot', {}, secret, oldTs, 'nonce_old_123456');
    const expiredRes = JSON.parse(h.invokeDoPost(expiredEnv));
    expect(expiredRes.ok).toBe(false);
    expect(expiredRes.code).toBe('EXPIRED_REQUEST');

    // Valid call succeeds, then replaying same nonce fails
    const validEnv = buildSignedEnvelope('admin_getSnapshot', {}, secret, undefined, 'nonce_replay_12345');
    const okRes = JSON.parse(h.invokeDoPost(validEnv));
    expect(okRes.ok).toBe(true);

    const replayRes = JSON.parse(h.invokeDoPost(validEnv));
    expect(replayRes.ok).toBe(false);
    expect(replayRes.code).toBe('REPLAY_DETECTED');
  });

  it('updates booking safely, preserves Map pin formula, enforces expectedStatus, and supports public submissions', () => {
    const initialRow = [
      '2026-11-28T10:30:00+05:30',
      "'SA-2611-4821",
      'New',
      '2026-11-30',
      '19:00',
      'Peak',
      2,
      'Match Coverage',
      'Football',
      'Claygrounds',
      '=HYPERLINK("https://maps.google.com/?q=28.4,77.3", "Open map")',
      3200,
      1600,
      'Arjun Mehta',
      'Falcons',
      '+91 9876543210',
      'arjun@example.com',
      'Yes',
      'Notes',
      '',
    ];

    const h = createAppsScriptHarness({ hmacSecret: secret, bookingRows: [initialRow] });

    // 1. Update with expectedStatus = 'New'
    const updateEnv = buildSignedEnvelope(
      'admin_updateBooking',
      {
        ref: 'SA-2611-4821',
        status: 'Confirmed',
        expectedStatus: 'New',
        internalNotes: 'Confirmed over phone',
        operationId: 'op_unique_1001',
      },
      secret
    );
    const updateRes = JSON.parse(h.invokeDoPost(updateEnv));
    expect(updateRes.ok).toBe(true);
    expect(updateRes.data.row[2]).toBe('Confirmed');
    expect(updateRes.data.row[10]).toBe('=HYPERLINK("https://maps.google.com/?q=28.4,77.3", "Open map")');

    // 2. Stale expectedStatus returns CONFLICT_STALE_STATE
    const staleEnv = buildSignedEnvelope(
      'admin_updateBooking',
      {
        ref: 'SA-2611-4821',
        status: 'Cancelled',
        expectedStatus: 'New',
        operationId: 'op_unique_1002',
      },
      secret
    );
    const staleRes = JSON.parse(h.invokeDoPost(staleEnv));
    expect(staleRes.ok).toBe(false);
    expect(staleRes.code).toBe('CONFLICT_STALE_STATE');

    // 3. Same operationId with fresh nonce is idempotent
    const retrySameOpEnv = buildSignedEnvelope(
      'admin_updateBooking',
      {
        ref: 'SA-2611-4821',
        status: 'Confirmed',
        expectedStatus: 'New',
        internalNotes: 'Confirmed over phone',
        operationId: 'op_unique_1001',
      },
      secret
    );
    const retryRes = JSON.parse(h.invokeDoPost(retrySameOpEnv));
    expect(retryRes.ok).toBe(true);
    expect(retryRes.data.row[2]).toBe('Confirmed');

    // 4. Existing public website booking submission continues to work and returns plain text 'ok'
    const pubText = h.invokeDoPost({
      type: 'booking',
      data: {
        ref: 'SA-2611-9999',
        date: '2026-12-01',
        kickoff: '20:00',
        rate: 'Peak',
        hours: 1,
        service: 'Match Coverage',
        sport: 'Football',
        ground: 'Adidas Base',
        mapPin: 'https://maps.google.com/?q=28.5,77.2',
        total: 1600,
        advance: 800,
        name: 'Kabir',
        team: 'United',
        phone: '9999999999',
        email: 'kabir@example.com',
        whatsappUpdates: 'Yes',
        notes: 'Test public submission',
      },
    });
    expect(pubText).toBe('ok');
    expect(h.tabsData.Bookings.rows).toHaveLength(2);
    expect(h.getMailSentCount()).toBe(1);
  });
});
