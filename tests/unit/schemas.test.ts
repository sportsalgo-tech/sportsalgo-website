import { describe, it, expect } from 'vitest';
import {
  bookingStatusEnum,
  updateBookingSchema,
  updateEventSchema,
  updateEnquirySchema,
} from '../../server/validation/schemas';

describe('Validation Schemas', () => {
  it('validates all accepted Google Sheet booking statuses', () => {
    const validStatuses = [
      'New',
      'Contacted',
      'Confirmed',
      'Advance paid',
      'Completed',
      'Cancelled',
    ];

    validStatuses.forEach((status) => {
      expect(bookingStatusEnum.safeParse(status).success).toBe(true);
    });
  });

  it('rejects invalid booking statuses', () => {
    ['Pending', 'Unknown', 'In Progress', ''].forEach((status) => {
      expect(bookingStatusEnum.safeParse(status).success).toBe(false);
    });
  });

  it('requires either status or internalNotes in updateBookingSchema', () => {
    expect(updateBookingSchema.safeParse({ ref: 'SA-3011-4821' }).success).toBe(false);
    expect(
      updateBookingSchema.safeParse({ ref: 'SA-3011-4821', status: 'Confirmed' }).success
    ).toBe(true);
    expect(
      updateBookingSchema.safeParse({
        ref: 'SA-3011-4821',
        internalNotes: 'Coordinator: Amit',
      }).success
    ).toBe(true);
  });

  it('validates event and enquiry update payloads', () => {
    expect(
      updateEventSchema.safeParse({ ref: 'SA-0112-1020', status: 'Contacted' }).success
    ).toBe(true);
    expect(
      updateEnquirySchema.safeParse({
        id: 'ENQ-A1B2C3D4E5',
        status: 'Completed',
        internalNotes: 'Replied on phone',
      }).success
    ).toBe(true);
  });
});
