import type { IncomingMessage, ServerResponse } from 'http';
import { requireAdmin } from '../auth/admin.js';
import { Operations } from '../integrations/operations.js';
import { updateBookingSchema } from '../validation/schemas.js';
import {
  handleApiError,
  readJsonBody,
  sendJson,
  setNoCacheJsonHeaders,
} from '../http/apiHelpers.js';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  setNoCacheJsonHeaders(res);

  const user = await requireAdmin(req, res);
  if (!user) return;

  const client = new Operations();

  try {
    if (req.method === 'GET') {
      const bookings = await client.getBookings();
      sendJson(res, 200, {
        success: true,
        data: bookings,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    if (req.method === 'PATCH') {
      const parsed = await readJsonBody(req);
      const validation = updateBookingSchema.safeParse(parsed);

      if (!validation.success) {
        sendJson(res, 400, {
          success: false,
          code: 'VALIDATION_ERROR',
          error: validation.error.issues.map((i) => i.message).join(', '),
          timestamp: new Date().toISOString(),
        });
        return;
      }

      const {
        ref,
        status,
        expectedStatus,
        internalNotes,
        totalAmount,
        advanceAmount,
        adminNote,
        sendConfirmationEmail,
        operationId,
      } = validation.data;
      const updated = await client.updateBooking(ref, {
        status,
        expectedStatus,
        internalNotes,
        totalAmount,
        advanceAmount,
        adminNote,
        sendConfirmationEmail,
        operationId,
      });

      sendJson(res, 200, {
        success: true,
        data: updated,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    sendJson(res, 405, { success: false, error: 'Method Not Allowed' });
  } catch (err) {
    handleApiError(res, err);
  }
}
