import {
  AdminSnapshot,
  BackendHealth,
  BookingRecord,
  BookingStatus,
  DashboardMetrics,
  EnquiryRecord,
  EventRequestRecord,
} from '@/types';

const rawApiBase = import.meta.env.VITE_API_BASE_URL || '/api/admin';
const API_BASE = rawApiBase === '/api' ? '/api/admin' : rawApiBase;

export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly code?: string;

  constructor(message: string, statusCode = 500, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function createOperationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `op_${crypto.randomUUID()}`;
  }
  return `op_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

async function requestJson<T>(
  path: string,
  token: string | null,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const json = await res.json().catch(() => null);

  if (!res.ok || !json?.success) {
    throw new ApiError(
      json?.error || `Request failed with HTTP ${res.status}`,
      res.status,
      json?.code
    );
  }

  return json.data as T;
}

export const apiClient = {
  getHealth(): Promise<BackendHealth> {
    return requestJson<BackendHealth>('/health', null);
  },

  getSnapshot(token: string | null): Promise<AdminSnapshot> {
    return requestJson<AdminSnapshot>('/snapshot', token);
  },

  getDashboardMetrics(token: string | null): Promise<DashboardMetrics> {
    return requestJson<DashboardMetrics>('/dashboard', token);
  },

  getBookings(token: string | null): Promise<BookingRecord[]> {
    return requestJson<BookingRecord[]>('/bookings', token);
  },

  updateBooking(
    token: string | null,
    payload: {
      ref: string;
      status?: BookingStatus;
      expectedStatus?: BookingStatus;
      internalNotes?: string;
      operationId?: string;
    }
  ): Promise<BookingRecord> {
    return requestJson<BookingRecord>('/bookings', token, {
      method: 'PATCH',
      body: JSON.stringify({
        ...payload,
        operationId: payload.operationId || createOperationId(),
      }),
    });
  },

  getEvents(token: string | null): Promise<EventRequestRecord[]> {
    return requestJson<EventRequestRecord[]>('/events', token);
  },

  updateEvent(
    token: string | null,
    payload: {
      ref: string;
      status?: BookingStatus;
      expectedStatus?: BookingStatus;
      internalNotes?: string;
      operationId?: string;
    }
  ): Promise<EventRequestRecord> {
    return requestJson<EventRequestRecord>('/events', token, {
      method: 'PATCH',
      body: JSON.stringify({
        ...payload,
        operationId: payload.operationId || createOperationId(),
      }),
    });
  },

  getEnquiries(token: string | null): Promise<EnquiryRecord[]> {
    return requestJson<EnquiryRecord[]>('/enquiries', token);
  },

  updateEnquiry(
    token: string | null,
    payload: {
      id: string;
      status?: BookingStatus;
      expectedStatus?: BookingStatus;
      internalNotes?: string;
      operationId?: string;
    }
  ): Promise<EnquiryRecord> {
    return requestJson<EnquiryRecord>('/enquiries', token, {
      method: 'PATCH',
      body: JSON.stringify({
        ...payload,
        operationId: payload.operationId || createOperationId(),
      }),
    });
  },
};
