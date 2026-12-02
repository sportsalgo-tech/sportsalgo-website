import crypto from 'crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AppsScriptClient,
  AppsScriptError,
  buildSignedEnvelope,
} from '../../server/integrations/appsScriptClient';

function makeBookingRow(overrides: Partial<Record<number, unknown>> = {}): unknown[] {
  const row: unknown[] = [
    '2026-11-28T10:30:00+05:30', // 0 Received
    'SA-2611-4821', // 1 Ref
    'New', // 2 Status
    '2026-11-30', // 3 Match date
    '19:00', // 4 Kick-off
    'Peak', // 5 Rate
    2, // 6 Hours
    'Match Coverage', // 7 Service
    'Football (7-a-side)', // 8 Sport
    'Claygrounds, Faridabad', // 9 Ground
    '=HYPERLINK("https://maps.google.com/?q=28.4,77.3", "Open map")', // 10 Map pin
    3200, // 11 Est total
    1600, // 12 Advance
    'Arjun Mehta', // 13 Name
    'FC Falcons', // 14 Team
    '+91 98765 43210', // 15 Phone
    'arjun@example.com', // 16 Email
    'Yes', // 17 WhatsApp updates
    'Floodlights on', // 18 Notes
    '', // 19 Internal notes
  ];
  for (const [idx, val] of Object.entries(overrides)) {
    row[Number(idx)] = val;
  }
  return row;
}

describe('buildSignedEnvelope & AppsScriptClient', () => {
  const originalEnv = { ...process.env };
  const secret = 'test_hmac_secret_1234567890abcdef';
  const scriptUrl = 'https://script.google.com/macros/s/AKfycbTestDeployment/exec';

  beforeEach(() => {
    process.env = { ...originalEnv };
    process.env.APPS_SCRIPT_ADMIN_URL = scriptUrl;
    process.env.APPS_SCRIPT_ADMIN_SECRET = secret;
    process.env.ENABLE_SHEETS_WRITES = 'false';
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  it('builds a valid HMAC-SHA256 signed envelope matching canonical format', () => {
    const env = buildSignedEnvelope(
      'admin_updateBooking',
      { ref: 'SA-2611-4821', status: 'Confirmed' },
      secret,
      1764400000,
      'nonce_abcdef123456'
    );

    expect(env.version).toBe('v1');
    expect(env.adminAction).toBe('admin_updateBooking');
    expect(env.timestamp).toBe(1764400000);
    expect(env.nonce).toBe('nonce_abcdef123456');

    const expectedCanonical = `v1:1764400000:nonce_abcdef123456:admin_updateBooking:${env.payload}`;
    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(expectedCanonical, 'utf8')
      .digest('hex');

    expect(env.signature).toBe(expectedSig);
  });

  it('reports safe write mode health based on ENABLE_SHEETS_WRITES and credentials', () => {
    const client = new AppsScriptClient();
    const health = client.getHealth();
    expect(health.appsScriptUrlConfigured).toBe(true);
    expect(health.appsScriptSecretConfigured).toBe(true);
    expect(health.appsScriptConfigured).toBe(true);
    expect(health.writeMode).toBe('disabled');
    expect(health.writesEnabled).toBe(false);

    process.env.ENABLE_SHEETS_WRITES = 'true';
    const liveClient = new AppsScriptClient();
    expect(liveClient.getWriteMode()).toBe('apps_script');
    expect(liveClient.getHealth().writesEnabled).toBe(true);
  });

  it('blocks updateBooking/updateEvent/updateEnquiry with 423 WRITES_DISABLED when production writes are disabled', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const client = new AppsScriptClient();

    await expect(
      client.updateBooking('SA-2611-4821', { status: 'Confirmed' })
    ).rejects.toMatchObject({ statusCode: 423, code: 'WRITES_DISABLED' });

    await expect(
      client.updateEvent('SA-EV-01', { status: 'Contacted' })
    ).rejects.toMatchObject({ statusCode: 423, code: 'WRITES_DISABLED' });

    await expect(
      client.updateEnquiry('ENQ-1234567890', { internalNotes: 'Called' })
    ).rejects.toMatchObject({ statusCode: 423, code: 'WRITES_DISABLED' });

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('posts signed admin_getSnapshot request and parses bookings/events/enquiries', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          data: {
            bookings: [makeBookingRow()],
            events: [],
            enquiries: [
              [
                '2026-11-28T09:00:00+05:30',
                'New',
                'General enquiry',
                'Rohan Kapoor',
                'rohan@example.com',
                '+91 98111 22233',
                'Can we book a Sunday tournament?',
                '',
              ],
            ],
            fetchedAt: '2026-11-28T11:00:00.000Z',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const client = new AppsScriptClient();
    const snapshot = await client.getSnapshotRaw();

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchSpy.mock.calls[0];
    expect(calledUrl).toBe(scriptUrl);
    expect(init?.method).toBe('POST');
    expect(init?.redirect).toBe('follow');

    const sentBody = JSON.parse(String(init?.body));
    expect(sentBody.adminAction).toBe('admin_getSnapshot');
    expect(sentBody.signature).toMatch(/^[a-f0-9]{64}$/);

    expect(snapshot.bookings).toHaveLength(1);
    expect(snapshot.bookings[0].ref).toBe('SA-2611-4821');
    expect(snapshot.bookings[0].mapPin).toBe('https://maps.google.com/?q=28.4,77.3');
    expect(snapshot.enquiries).toHaveLength(1);
    expect(snapshot.enquiries[0].id).toMatch(/^ENQ-[A-F0-9]{10}$/);
  });

  it('forwards expectedStatus and operationId on updateBooking when writes are enabled', async () => {
    process.env.ENABLE_SHEETS_WRITES = 'true';
    const updatedRow = makeBookingRow({ 2: 'Confirmed', 19: 'Call completed' });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true, data: { row: updatedRow } }), { status: 200 })
    );

    const client = new AppsScriptClient();
    const res = await client.updateBooking('SA-2611-4821', {
      status: 'Confirmed',
      expectedStatus: 'New',
      internalNotes: 'Call completed',
      operationId: 'op_fixed_1234',
    });

    expect(res.status).toBe('Confirmed');
    expect(res.internalNotes).toBe('Call completed');

    const sentBody = JSON.parse(String(fetchSpy.mock.calls[0][1]?.body));
    const inner = JSON.parse(sentBody.payload);
    expect(inner).toEqual({
      ref: 'SA-2611-4821',
      status: 'Confirmed',
      expectedStatus: 'New',
      internalNotes: 'Call completed',
      operationId: 'op_fixed_1234',
    });
  });

  it('maps Apps Script concurrency, replay, and signature error codes to HTTP status codes', async () => {
    process.env.ENABLE_SHEETS_WRITES = 'true';
    const client = new AppsScriptClient();

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: false, code: 'CONFLICT_STALE_STATE', error: 'Stale' }), {
          status: 200,
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: false, code: 'DUPLICATE_REF', error: 'Duplicate ref' }), {
          status: 200,
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: false, code: 'INVALID_SIGNATURE', error: 'Bad sig' }), {
          status: 200,
        })
      )
      .mockResolvedValueOnce(
        new Response('<html>legacy text ok</html>', { status: 200 })
      );

    await expect(client.updateBooking('SA-1', { status: 'Confirmed' })).rejects.toMatchObject({
      statusCode: 409,
      code: 'CONFLICT_STALE_STATE',
    });

    await expect(client.updateBooking('SA-2', { status: 'Confirmed' })).rejects.toMatchObject({
      statusCode: 409,
      code: 'DUPLICATE_REF',
    });

    await expect(client.getSnapshotRaw()).rejects.toMatchObject({
      statusCode: 502,
      code: 'INVALID_SIGNATURE',
    });

    await expect(client.getSnapshotRaw()).rejects.toBeInstanceOf(AppsScriptError);
  });
});
