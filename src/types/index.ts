/**
 * SportsAlgo Admin PWA — Core Domain Types
 * Strictly aligned with "SportsAlgo — Website Bookings" Supabase schema.
 */

export type BookingStatus =
  | 'New'
  | 'Contacted'
  | 'Confirmed'
  | 'Advance paid'
  | 'Completed'
  | 'Cancelled';

export const BOOKING_STATUSES: readonly BookingStatus[] = [
  'New',
  'Contacted',
  'Confirmed',
  'Advance paid',
  'Completed',
  'Cancelled',
] as const;

export const ENQUIRY_STATUSES: readonly BookingStatus[] = [
  'New',
  'Contacted',
  'Completed',
  'Cancelled',
] as const;

export interface AdminUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
}

export interface AuthSession {
  user: AdminUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isConfigured: boolean;
  authError: string | null;
}

/**
 * Tab: "Bookings" (20 columns: A..T)
 */
export interface BookingRecord {
  id: string; // Equals ref
  received: string; // Normalized ISO string if parseable, else raw
  receivedDisplay: string; // Display friendly format
  ref: string; // Column B (e.g. "SA-3011-4821")
  status: BookingStatus; // Column C
  matchDate: string; // Normalized YYYY-MM-DD when parseable
  matchDateDisplay: string; // Display format (e.g. "Mon, 30 Nov 2026")
  kickoff: string; // Column E ("HH:mm")
  rate: string; // Column F ("Peak" | "Off-peak" | "")
  hours: number; // Column G
  service: string; // Column H
  sport: string; // Column I
  ground: string; // Column J
  mapPin: string; // Column K (Extracted Google Maps URL)
  estTotal: number; // Column L
  advance: number; // Column M
  name: string; // Column N
  team: string; // Column O
  phone: string; // Column P
  email: string; // Column Q
  whatsappUpdates: string; // Column R
  notes: string; // Column S
  internalNotes: string; // Column T
  duplicateRef?: boolean; // True if another row shares the exact same Ref
  rawStatus?: string;
  totalAmount?: number | null;
  advanceAmount?: number | null;
  amountPaid?: number;
  adminNote?: string;
  emailSent?: boolean;
  emailError?: string;
}

/**
 * Tab: "School & venue requests" (19 columns: A..S)
 */
export interface EventRequestRecord {
  id: string; // Equals ref
  received: string;
  receivedDisplay: string;
  ref: string; // Column B
  status: BookingStatus; // Column C
  firstDate: string; // Column D (YYYY-MM-DD when parseable)
  firstDateDisplay: string;
  orgType: string; // Column E
  orgName: string; // Column F
  venue: string; // Column G
  contact: string; // Column H
  role: string; // Column I
  phone: string; // Column J
  email: string; // Column K
  service: string; // Column L
  sports: string; // Column M
  event: string; // Column N
  dates: string; // Column O
  days: number; // Column P
  totalHours: number; // Column Q
  notes: string; // Column R
  internalNotes: string; // Column S
  duplicateRef?: boolean;
}

/**
 * Tab: "Enquiries" (8 columns: A..H)
 * Note: Enquiries tab has no Ref column in admin/Code.gs.
 */
export interface EnquiryRecord {
  id: string; // Deterministic SHA-256 fingerprint ID derived from immutable columns
  received: string;
  receivedDisplay: string;
  status: BookingStatus; // Column B
  topic: string; // Column C
  name: string; // Column D
  email: string; // Column E
  phone: string; // Column F
  message: string; // Column G
  internalNotes: string; // Column H
}

export type WriteMode = 'disabled' | 'supabase';

export interface BackendHealth {
  supabaseConfigured: boolean;
  writeMode: WriteMode;
  writesEnabled: boolean;
}

/**
 * Dashboard metrics derived strictly from actual spreadsheet records
 */
export interface DashboardMetrics {
  bookings: {
    total: number;
    newCount: number;
    contactedCount: number;
    confirmedCount: number;
    advancePaidCount: number;
    completedCount: number;
    cancelledCount: number;
    pendingFollowUps: number; // New + Contacted
    upcomingCount: number;
  };
  events: {
    total: number;
    newCount: number;
    pendingFollowUps: number;
  };
  enquiries: {
    total: number;
    newCount: number;
    pendingFollowUps: number;
  };
  upcomingMatches: BookingRecord[];
  recentBookings: BookingRecord[];
  recentEvents: EventRequestRecord[];
  recentEnquiries: EnquiryRecord[];
  backendStatus: BackendHealth;
}

export interface AdminSnapshot {
  bookings: BookingRecord[];
  events: EventRequestRecord[];
  enquiries: EnquiryRecord[];
  metrics: DashboardMetrics;
  backendStatus: BackendHealth;
  fetchedAt: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  code?: string;
  timestamp: string;
}
