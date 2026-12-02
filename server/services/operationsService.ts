import type {
  AdminSnapshot,
  BackendHealth,
  BookingRecord,
  DashboardMetrics,
  EnquiryRecord,
  EventRequestRecord,
} from '../../src/types/index.js';
import type { AppsScriptClient } from '../integrations/appsScriptClient.js';

export function getTodayIsoIST(): string {
  const now = new Date();
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

export function computeDashboardMetrics(
  bookings: BookingRecord[],
  events: EventRequestRecord[],
  enquiries: EnquiryRecord[],
  backendStatus: BackendHealth
): DashboardMetrics {
  const todayIso = getTodayIsoIST();

  const newCount = bookings.filter((b) => b.status === 'New').length;
  const contactedCount = bookings.filter((b) => b.status === 'Contacted').length;
  const confirmedCount = bookings.filter((b) => b.status === 'Confirmed').length;
  const advancePaidCount = bookings.filter((b) => b.status === 'Advance paid').length;
  const completedCount = bookings.filter((b) => b.status === 'Completed').length;
  const cancelledCount = bookings.filter((b) => b.status === 'Cancelled').length;

  const upcomingMatches = bookings
    .filter(
      (b) =>
        b.matchDate &&
        b.matchDate >= todayIso &&
        b.status !== 'Cancelled' &&
        b.status !== 'Completed'
    )
    .sort((a, b) => {
      const cmp = a.matchDate.localeCompare(b.matchDate);
      if (cmp !== 0) return cmp;
      return (a.kickoff || '').localeCompare(b.kickoff || '');
    });

  return {
    bookings: {
      total: bookings.length,
      newCount,
      contactedCount,
      confirmedCount,
      advancePaidCount,
      completedCount,
      cancelledCount,
      pendingFollowUps: newCount + contactedCount,
      upcomingCount: upcomingMatches.length,
    },
    events: {
      total: events.length,
      newCount: events.filter((e) => e.status === 'New').length,
      pendingFollowUps: events.filter((e) => e.status === 'New' || e.status === 'Contacted').length,
    },
    enquiries: {
      total: enquiries.length,
      newCount: enquiries.filter((q) => q.status === 'New').length,
      pendingFollowUps: enquiries.filter((q) => q.status === 'New' || q.status === 'Contacted')
        .length,
    },
    upcomingMatches: upcomingMatches.slice(0, 8),
    recentBookings: bookings.slice(0, 8),
    recentEvents: events.slice(0, 5),
    recentEnquiries: enquiries.slice(0, 5),
    backendStatus,
  };
}

export async function buildAdminSnapshot(client: AppsScriptClient): Promise<AdminSnapshot> {
  const raw = await client.getSnapshotRaw();
  const backendStatus = client.getHealth();
  const metrics = computeDashboardMetrics(
    raw.bookings,
    raw.events,
    raw.enquiries,
    backendStatus
  );

  return {
    bookings: raw.bookings,
    events: raw.events,
    enquiries: raw.enquiries,
    metrics,
    backendStatus,
    fetchedAt: raw.fetchedAt,
  };
}
