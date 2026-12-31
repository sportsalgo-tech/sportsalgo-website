import { z } from 'zod';

export const bookingStatusEnum = z.enum([
  'New',
  'Contacted',
  'Confirmed',
  'Advance paid',
  'Completed',
  'Cancelled',
]);

export const updateBookingSchema = z
  .object({
    ref: z.string().trim().min(3, 'Booking reference is required'),
    status: bookingStatusEnum.optional(),
    expectedStatus: bookingStatusEnum.optional(),
    internalNotes: z.string().max(2000, 'Internal notes cannot exceed 2000 characters').optional(),
    totalAmount: z.number().int().min(1, 'Total amount must be at least ₹1').max(10000000).optional(),
    advanceAmount: z.number().int().min(0, 'Advance amount cannot be negative').max(10000000).optional(),
    adminNote: z.string().max(600, 'Customer note cannot exceed 600 characters').optional(),
    sendConfirmationEmail: z.boolean().optional(),
    operationId: z.string().trim().min(6).max(128).optional(),
  })
  .refine(
    (data) =>
      data.status !== undefined ||
      data.internalNotes !== undefined ||
      data.totalAmount !== undefined,
    {
      message: 'Either status, internalNotes, or totalAmount must be provided',
    }
  )
  .refine(
    (data) =>
      data.totalAmount === undefined ||
      data.advanceAmount === undefined ||
      data.advanceAmount <= data.totalAmount,
    {
      message: 'Advance amount cannot exceed total amount',
    }
  );

export const updateEventSchema = z
  .object({
    ref: z.string().trim().min(3, 'Request reference is required'),
    status: bookingStatusEnum.optional(),
    expectedStatus: bookingStatusEnum.optional(),
    internalNotes: z.string().max(2000, 'Internal notes cannot exceed 2000 characters').optional(),
    operationId: z.string().trim().min(6).max(128).optional(),
  })
  .refine((data) => data.status !== undefined || data.internalNotes !== undefined, {
    message: 'Either status or internalNotes must be provided',
  });

export const updateEnquirySchema = z
  .object({
    id: z.string().trim().min(6, 'Enquiry identifier is required'),
    status: bookingStatusEnum.optional(),
    expectedStatus: bookingStatusEnum.optional(),
    internalNotes: z.string().max(2000, 'Internal notes cannot exceed 2000 characters').optional(),
    operationId: z.string().trim().min(6).max(128).optional(),
  })
  .refine((data) => data.status !== undefined || data.internalNotes !== undefined, {
    message: 'Either status or internalNotes must be provided',
  });

export type UpdateBookingInput = z.infer<typeof updateBookingSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type UpdateEnquiryInput = z.infer<typeof updateEnquirySchema>;
