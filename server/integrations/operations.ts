import { createRequire } from 'node:module';
import type {
  BackendHealth,
  BookingRecord,
  BookingStatus,
  EventRequestRecord,
  EnquiryRecord,
} from '../../src/types/index.js';
import { database } from '../auth/admin.js';

const require = createRequire(import.meta.url);
const core = require('../v4/_lib/core.js');
const emails = require('../v4/_lib/emails.js');

export class OperationError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
    readonly code: string
  ) {
    super(message);
  }
}
type Change = {
  status?: BookingStatus;
  expectedStatus?: BookingStatus;
  internalNotes?: string;
  totalAmount?: number;
  advanceAmount?: number;
  adminNote?: string;
  sendConfirmationEmail?: boolean;
  operationId?: string;
};
type Row = Record<string, string>;
const lifecycle: Record<string, BookingStatus> = {
  awaiting_advance: 'Confirmed',
  booked: 'Advance paid',
  awaiting_balance: 'Advance paid',
  completed: 'Completed',
  cancelled: 'Cancelled',
};
function common(row: Row) {
  return {
    id: row.ref || row.id,
    received: row.created_at,
    receivedDisplay: new Date(row.created_at).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
    }),
    status: lifecycle[row.status] || (row.follow_up as BookingStatus),
    internalNotes: row.internal_note || '',
  };
}
export class Operations {
  getHealth(): BackendHealth {
    return { supabaseConfigured: true, writeMode: 'supabase', writesEnabled: true };
  }
  private async rows(kind: string) {
    const results = [];
    for (let start = 0; ; start += 500) {
      const query =
        kind === 'messages'
          ? database().from('messages').select('*')
          : database()
              .from('bookings')
              .select('*,profiles(name,email,phone,team,whatsapp_ok)')
              .eq('kind', kind);
      const { data, error } = await query
        .order('created_at', { ascending: false })
        .order('id')
        .range(start, start + 499);
      if (error) throw error;
      results.push(...data);
      if (data.length < 500) return results;
    }
  }
  async getBookings(): Promise<BookingRecord[]> {
    return (await this.rows('team')).map((b) => {
      const d = b.details || {},
        p = d.contact || b.profiles || {};
      return {
        ...common(b),
        ref: b.ref,
        matchDate: b.match_date || '',
        matchDateDisplay: b.match_date || '',
        kickoff: b.kickoff || '',
        rate: d.rate || '',
        hours: b.hours,
        service: b.service,
        sport: b.sport,
        ground: b.ground,
        mapPin:
          /^https:\/\/(www\.)?(google\.com\/maps|maps\.google\.com\/|maps\.app\.goo\.gl\/)/.test(
            b.map_pin
          )
            ? b.map_pin
            : '',
        estTotal: b.total_amount ?? b.estimated_total ?? 0,
        advance: b.amount_paid || b.advance_amount || 0,
        rawStatus: b.status,
        totalAmount: b.total_amount ?? null,
        advanceAmount: b.advance_amount ?? null,
        amountPaid: b.amount_paid || 0,
        adminNote: b.admin_note || '',
        name: p.name || '',
        team: p.team || '',
        email: p.email || '',
        phone: p.phone || '',
        whatsappUpdates: p.whatsapp_ok ? 'Yes' : 'No',
        notes: d.notes || '',
      };
    });
  }
  async getEvents(): Promise<EventRequestRecord[]> {
    return (await this.rows('event')).map((b) => {
      const d = b.details || {},
        p = d.contact || b.profiles || {},
        dates = d.dates || [];
      return {
        ...common(b),
        ref: b.ref,
        firstDate: b.match_date || '',
        firstDateDisplay: b.match_date || '',
        orgType: d.orgType || '',
        orgName: d.orgName || '',
        venue: b.ground || '',
        contact: d.contactName || p.name || '',
        role: d.role || '',
        phone: p.phone || '',
        email: p.email || '',
        service: b.service,
        sports: b.sport,
        event: d.event || '',
        dates: dates.map((r: Row) => r.date + ' (' + r.hours + 'h)').join(', '),
        days: dates.length,
        totalHours: b.hours,
        notes: d.notes || '',
      };
    });
  }
  async getEnquiries(): Promise<EnquiryRecord[]> {
    return (await this.rows('messages')).map((m) => ({
      ...common(m),
      topic: m.topic || '',
      name: m.name || '',
      email: m.email || '',
      phone: m.phone || '',
      message: m.body || '',
    }));
  }
  async getSnapshotRaw() {
    const [bookings, events, enquiries] = await Promise.all([
      this.getBookings(),
      this.getEvents(),
      this.getEnquiries(),
    ]);
    return { bookings, events, enquiries, fetchedAt: new Date().toISOString() };
  }
  private async save(kind: string, key: string, c: Change) {
    const message = kind === 'messages',
      table = message ? 'messages' : 'bookings';
    const select = database()
      .from(table)
      .select('*')
      .eq(message ? 'id' : 'ref', key);
    if (!message) select.eq('kind', kind);
    const { data: r, error } = await select.single();
    if (error) throw error;
    const conflict = new OperationError(
      'Refresh to see the latest status.',
      409,
      'CONFLICT'
    );
    const current = common(r).status;
    if (c.expectedStatus && current !== c.expectedStatus) throw conflict;
    const patch: Record<string, string | number | null> = {};
    if (c.internalNotes !== undefined) patch.internal_note = c.internalNotes;
    const isQuoteUpdate = !message && c.totalAmount !== undefined;
    if (isQuoteUpdate) {
      if (!['requested', 'awaiting_advance'].includes(r.status)) {
        throw new OperationError(
          'Only new or unpaid bookings can be confirmed or re-quoted.',
          409,
          'LIFECYCLE'
        );
      }
      if (Number(r.amount_paid || 0) > 0) {
        throw new OperationError(
          'A payment has already been made; price cannot be changed here.',
          409,
          'ALREADY_PAID'
        );
      }
      const total = Math.round(Number(c.totalAmount));
      if (!Number.isFinite(total) || total < 1) {
        throw new OperationError('Enter the total in rupees.', 400, 'BAD_AMOUNT');
      }
      const advance =
        c.advanceAmount !== undefined
          ? Math.round(Number(c.advanceAmount))
          : Math.round(total / 2);
      if (!Number.isFinite(advance) || advance < 0 || advance > total) {
        throw new OperationError(
          'The advance cannot be negative or more than the total.',
          400,
          'BAD_AMOUNT'
        );
      }
      patch.total_amount = total;
      patch.advance_amount = advance;
      patch.status = 'awaiting_advance';
      patch.follow_up = 'Confirmed';
      if (!r.confirmed_at) patch.confirmed_at = new Date().toISOString();
      if (c.adminNote !== undefined) {
        patch.admin_note = String(c.adminNote || '').trim().slice(0, 600) || null;
      }
    } else if (c.status && c.status !== current) {
      if (message && ['New', 'Contacted', 'Completed', 'Cancelled'].includes(c.status))
        patch.follow_up = c.status;
      else if (r.status === 'requested' && ['New', 'Contacted'].includes(c.status))
        patch.follow_up = c.status;
      else if (r.status === 'requested' && c.status === 'Cancelled')
        patch.status = 'cancelled';
      else
        throw new OperationError(
          'Use the full admin portal for quotes, payments and match status.',
          409,
          'LIFECYCLE'
        );
    }
    if (!Object.keys(patch).length) return undefined;
    const update = database()
      .from(table)
      .update(patch)
      .eq('id', r.id)
      .eq('follow_up', r.follow_up);
    if (!message) update.eq('updated_at', r.updated_at);
    const result = await update.select('*').maybeSingle();
    if (result.error) throw result.error;
    if (!result.data) throw conflict;

    if (isQuoteUpdate && c.sendConfirmationEmail !== false) {
      const updatedRow = result.data;
      const { data: profile } = await database()
        .from('profiles')
        .select('email')
        .eq('id', r.user_id)
        .maybeSingle();
      const recipientEmail =
        profile?.email ||
        (updatedRow.details && updatedRow.details.contact && updatedRow.details.contact.email) ||
        '';
      if (!recipientEmail) {
        return { emailSent: false, emailError: 'Customer email not found on profile or booking.' };
      }
      const mailRes = await core.sendEmail(recipientEmail, emails.bookingConfirmed(updatedRow));
      return {
        emailSent: Boolean(mailRes && mailRes.ok),
        emailError: mailRes && mailRes.ok ? undefined : String(mailRes?.error || 'Email delivery failed.'),
      };
    }
    return undefined;
  }
  async updateBooking(key: string, c: Change) {
    const meta = await this.save('team', key, c);
    const booking = (await this.getBookings()).find((b) => b.ref === key);
    return booking && meta ? { ...booking, ...meta } : booking;
  }
  async updateEvent(key: string, c: Change) {
    await this.save('event', key, c);
    return (await this.getEvents()).find((b) => b.ref === key);
  }
  async updateEnquiry(key: string, c: Change) {
    await this.save('messages', key, c);
    return (await this.getEnquiries()).find((b) => b.id === key);
  }
}
