import { it, expect, vi, afterEach } from 'vitest';
import { createRequire } from 'node:module';
import type { IncomingMessage, ServerResponse } from 'node:http';
import verify from '../../server/admin/auth-verify';
import bookings from '../../server/admin/bookings';
import health from '../../server/admin/health';

const core = createRequire(import.meta.url)('../../server/v4/_lib/core.js');
afterEach(() => { vi.restoreAllMocks(); });
async function run(handler: typeof verify, method = 'GET', body?: unknown) {
  const req = { method, headers: {}, body } as unknown as IncomingMessage;
  const end = vi.fn();
  const res = { setHeader: vi.fn(), end, statusCode: 0 } as unknown as ServerResponse;
  await handler(req, res);
  return { status: res.statusCode, body: JSON.parse(end.mock.calls[0][0]) };
}
it('protects health, verify and booking data independently', async () => {
  vi.spyOn(core, 'requireAdmin').mockRejectedValue({ status: 403 });
  for (const route of [verify, health, bookings])
    expect((await run(route)).status).toBe(403);
});
it('maps the verified admin without exposing auth credentials', async () => {
  vi.spyOn(core, 'requireAdmin').mockResolvedValue({
    user: { id: 'u', email: 'admin@example.org' },
    profile: { name: 'Manager', is_admin: true },
  });
  expect((await run(verify)).body.data.user).toEqual({
    uid: 'u',
    email: 'admin@example.org',
    displayName: 'Manager',
  });
});
it('maps Supabase records and rejects PWA status edits that bypass receipts', async () => {
  vi.spyOn(core, 'requireAdmin').mockResolvedValue({ user: {}, profile: {} });
  const b = {
    id: 'id',
    ref: 'SA-123',
    status: 'requested',
    follow_up: 'New',
    profiles: { name: 'Player' },
    internal_note: 'private',
  };
  const query = {
    select: () => query,
    eq: () => query,
    order: () => query,
    range: async () => ({ data: [b] }),
    single: async () => ({ data: b }),
  };
  vi.spyOn(core, 'db').mockReturnValue({ from: () => query });
  expect((await run(bookings)).body.data[0]).toMatchObject({
    ref: b.ref,
    status: 'New',
    name: 'Player',
    internalNotes: 'private',
  });
  expect((await run(bookings, 'PATCH', { ref: b.ref, status: 'Completed' })).status).toBe(
    409
  );
  expect(
    (
      await run(bookings, 'PATCH', {
        ref: b.ref,
        status: 'Contacted',
        expectedStatus: 'Cancelled',
      })
    ).status
  ).toBe(409);
});
