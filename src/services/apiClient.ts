import {
  AdminSnapshot,
  BackendHealth,
  BookingRecord,
  BookingStatus,
  DashboardMetrics,
  EnquiryRecord,
  EventRequestRecord,
} from '@/types';

const API_BASE='/api/admin';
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
  getHealth(token:string|null): Promise<BackendHealth> {
    return requestJson<BackendHealth>('/health', token);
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
      totalAmount?: number;
      advanceAmount?: number;
      adminNote?: string;
      sendConfirmationEmail?: boolean;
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

  getAdminVideos(
    token: string | null,
    q = ''
  ): Promise<{ bookings: Record<string, unknown>[]; auditLogs: Record<string, unknown>[] }> {
    const qs = q ? `?q=${encodeURIComponent(q)}` : '';
    return requestJson(`/videos${qs}`, token);
  },

  assignAdminVideos(
    token: string | null,
    payload: { bookingId: string; videos: Record<string, unknown>[] }
  ): Promise<{ videos: Record<string, unknown>[] }> {
    return requestJson('/videos', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateAdminVideo(
    token: string | null,
    payload: Record<string, unknown>
  ): Promise<{ video: Record<string, unknown> }> {
    return requestJson('/videos', token, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteAdminVideo(token: string | null, id: string): Promise<{ deleted: string }> {
    return requestJson(`/videos?id=${encodeURIComponent(id)}`, token, {
      method: 'DELETE',
    });
  },

  getAdminLiveStreams(token: string | null): Promise<{
    serverTime: string;
    streams: Record<string, unknown>[];
    bookings: Record<string, unknown>[];
    events: Record<string, unknown>[];
    auditLogs: Record<string, unknown>[];
  }> {
    return requestJson('/live', token);
  },

  createAdminLiveStream(
    token: string | null,
    payload: Record<string, unknown>
  ): Promise<{ stream: Record<string, unknown> }> {
    return requestJson('/live', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateAdminLiveStream(
    token: string | null,
    payload: Record<string, unknown>
  ): Promise<{ stream: Record<string, unknown> }> {
    return requestJson('/live', token, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  getPushPublicKey(token: string | null): Promise<{
    enabled: boolean;
    configured: boolean;
    publicKey: string | null;
  }> {
    return requestJson('/push/public-key', token);
  },

  getPushStatus(
    token: string | null,
    endpoint?: string
  ): Promise<{
    enabled: boolean;
    configured: boolean;
    registered: boolean;
    activeDeviceCount: number;
    lastAcceptedAt: string | null;
  }> {
    const qs = endpoint ? `?endpoint=${encodeURIComponent(endpoint)}` : '';
    return requestJson(`/push/status${qs}`, token);
  },

  subscribePush(
    token: string | null,
    payload: {
      endpoint: string;
      keys: { p256dh: string; auth: string };
      expirationTime?: number | null;
      deviceLabel?: string;
    }
  ): Promise<{ subscription: Record<string, unknown> }> {
    return requestJson('/push/subscribe', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  unsubscribePush(token: string | null, endpoint?: string): Promise<{ deactivated: boolean }> {
    return requestJson('/push/subscribe', token, {
      method: 'DELETE',
      body: JSON.stringify(endpoint ? { endpoint } : {}),
    });
  },

  sendTestPush(token: string | null, endpoint: string): Promise<{ accepted: boolean; statusCode: number }> {
    return requestJson('/push/test', token, {
      method: 'POST',
      body: JSON.stringify({ endpoint }),
    });
  },

  getEmailTemplates(token: string | null): Promise<{ templates: EmailTemplateItem[] }> {
    return requestJson('/email-templates', token);
  },

  updateEmailTemplate(
    token: string | null,
    payload: {
      key: string;
      reset?: boolean;
      subjectTemplate?: string;
      eyebrow?: string;
      titleTemplate?: string;
      leadTemplate?: string;
      ctaLabel?: string;
    }
  ): Promise<{ template: EmailTemplateItem }> {
    return requestJson('/email-templates', token, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  sendTestEmailTemplate(
    token: string | null,
    key: string
  ): Promise<{ sent: boolean; recipient: string }> {
    return requestJson('/email-templates', token, {
      method: 'POST',
      body: JSON.stringify({ key }),
    });
  },

  getPricing(token: string | null): Promise<PricingConfig> {
    return requestJson<PricingConfig>('/pricing', token);
  },

  updatePricing(
    token: string | null,
    payload: Omit<PricingConfig, 'updatedAt' | 'updatedBy'>
  ): Promise<PricingConfig> {
    return requestJson<PricingConfig>('/pricing', token, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
};

export interface PricingConfig {
  coverageOff: number;
  coveragePeak: number;
  highlightsOff: number;
  highlightsPeak: number;
  completeOff: number;
  completePeak: number;
  partnerDiscountPct: number;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface EmailTemplateItem {
  key: string;
  audience: 'customer' | 'admin';
  name: string;
  description: string;
  variables: string[];
  customized: boolean;
  updatedAt: string | null;
  subjectTemplate: string;
  eyebrow: string;
  titleTemplate: string;
  leadTemplate: string;
  ctaLabel: string;
  defaults: {
    subjectTemplate: string;
    eyebrow: string;
    titleTemplate: string;
    leadTemplate: string;
    ctaLabel: string;
  };
  previewSubject: string;
  previewHtml: string;
}
