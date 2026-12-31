'use strict';

const SERVICES = {
  'Match Coverage': { off: 1600, peak: 1600 },
  'Coverage + Highlights': { off: 1920, peak: 2400 },
  'Coverage + Highlights + Livestream': { off: 4000, peak: 4000 },
};

const DEFAULT_PRICING = {
  coverageOff: 1600,
  coveragePeak: 1600,
  highlightsOff: 1920,
  highlightsPeak: 2400,
  completeOff: 4000,
  completePeak: 4000,
  partnerDiscountPct: 10,
  updatedAt: null,
  updatedBy: null,
};

let _cachedPricing = null;
let _cachedAt = 0;
const CACHE_TTL_MS = 30 * 1000;

function normalizePricingRow(row) {
  if (!row) return { ...DEFAULT_PRICING };
  const num = (v, fb) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n >= 100 ? n : fb;
  };
  const disc = Math.round(Number(row.partner_discount_pct ?? row.partnerDiscountPct));
  return {
    coverageOff: num(row.coverage_off ?? row.coverageOff, DEFAULT_PRICING.coverageOff),
    coveragePeak: num(row.coverage_peak ?? row.coveragePeak, DEFAULT_PRICING.coveragePeak),
    highlightsOff: num(row.highlights_off ?? row.highlightsOff, DEFAULT_PRICING.highlightsOff),
    highlightsPeak: num(row.highlights_peak ?? row.highlightsPeak, DEFAULT_PRICING.highlightsPeak),
    completeOff: num(row.complete_off ?? row.completeOff, DEFAULT_PRICING.completeOff),
    completePeak: num(row.complete_peak ?? row.completePeak, DEFAULT_PRICING.completePeak),
    partnerDiscountPct: Number.isFinite(disc) && disc >= 0 && disc <= 90 ? disc : DEFAULT_PRICING.partnerDiscountPct,
    updatedAt: row.updated_at || row.updatedAt || null,
    updatedBy: row.updated_by || row.updatedBy || null,
  };
}

function buildServicesMap(config) {
  const cfg = normalizePricingRow(config);
  return {
    'Match Coverage': { off: cfg.coverageOff, peak: cfg.coveragePeak },
    'Coverage + Highlights': { off: cfg.highlightsOff, peak: cfg.highlightsPeak },
    'Coverage + Highlights + Livestream': { off: cfg.completeOff, peak: cfg.completePeak },
  };
}

function invalidatePricingCache() {
  _cachedPricing = null;
  _cachedAt = 0;
}

async function getActivePricing(dbClient, opts = {}) {
  const force = Boolean(opts && opts.forceRefresh);
  if (!force && _cachedPricing && Date.now() - _cachedAt < CACHE_TTL_MS) {
    return _cachedPricing;
  }
  try {
    if (!dbClient) return { ...DEFAULT_PRICING };
    const { data, error } = await dbClient
      .from('pricing_settings')
      .select('*')
      .eq('id', 'default')
      .maybeSingle();
    if (error || !data) return { ...DEFAULT_PRICING };
    const normalized = normalizePricingRow(data);
    _cachedPricing = normalized;
    _cachedAt = Date.now();
    return normalized;
  } catch {
    return { ...DEFAULT_PRICING };
  }
}

const PARTNER_GROUNDS = [
  {
    id: 'gd-goenka-vk',
    label: 'GD Goenka, Vasant Kunj',
    lat: 28.5285,
    lng: 77.1563,
    radiusKm: 0.35,
    tokenSets: [['gd goenka', 'vasant kunj'], ['g.d. goenka', 'vasant kunj']],
  },
  {
    id: 'deep-public-vk',
    label: 'Deep Public School, Vasant Kunj',
    lat: 28.51172,
    lng: 77.16348,
    radiusKm: 0.35,
    tokenSets: [['deep public', 'vasant kunj']],
  },
  {
    id: 'emerald-hills-65',
    label: 'Emerald Hills, Sector 65 Gurugram',
    lat: 28.403858,
    lng: 77.069199,
    radiusKm: 0.45,
    tokenSets: [['emerald hills', '65'], ['emerald hills', 'gurugram'], ['emerald hills', 'gurgaon']],
  },
  {
    id: 'suraj-bhan-vv',
    label: 'Suraj Bhan DAV Public School, Vasant Vihar',
    lat: 28.5598,
    lng: 77.1553,
    radiusKm: 0.35,
    tokenSets: [['suraj bhan', 'vasant vihar'], ['sbdav', 'vasant vihar'], ['dav', 'vasant vihar']],
  },
  {
    id: 'guru-nanak-rg',
    label: 'Guru Nanak Public School, Rajouri Garden',
    lat: 28.650715,
    lng: 77.12434,
    radiusKm: 0.35,
    tokenSets: [['guru nanak', 'rajouri garden'], ['gnps', 'rajouri garden']],
  },
];

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function matchPartnerGround(place, groundText) {
  const lat = place && Number(place.lat);
  const lng = place && Number(place.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0) {
    for (const g of PARTNER_GROUNDS) {
      if (haversineKm(lat, lng, g.lat, g.lng) <= g.radiusKm) {
        return g;
      }
    }
  }
  const hay = [
    place && place.name,
    place && place.address,
    groundText,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  if (!hay) return null;
  for (const g of PARTNER_GROUNDS) {
    for (const tokens of g.tokenSets) {
      if (tokens.every((t) => hay.includes(t))) {
        return g;
      }
    }
  }
  return null;
}

function calculateTeamEstimate({ service, sport, date, kickoff, hours, place, ground, pricing }) {
  const cfg = pricing ? normalizePricingRow(pricing) : DEFAULT_PRICING;
  const servicesMap = pricing ? buildServicesMap(cfg) : SERVICES;
  const svc = servicesMap[service];
  if (!svc) return null;
  const h = Math.min(24, Math.max(0.5, Number(hours) || 1));
  const steps = Math.max(1, Math.round(h * 2));
  let raw = 0;

  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date) && /^([01]\d|2[0-3]):[0-5]\d$/.test(kickoff || '')) {
    const d = new Date(date + 'T00:00:00');
    const baseDay = d.getDay();
    const [hrStr, minStr] = kickoff.split(':');
    const startMin = parseInt(hrStr, 10) * 60 + parseInt(minStr, 10);
    const startedPeak = baseDay === 0 || baseDay === 6 || startMin >= 1080;
    for (let i = 0; i < steps; i++) {
      const bMin = startMin + i * 30;
      const dayOff = Math.floor(bMin / 1440);
      const modMin = bMin % 1440;
      const bDay = (baseDay + dayOff) % 7;
      const isPeak = bDay === 0 || bDay === 6 || modMin >= 1080 || (dayOff > 0 && startedPeak);
      raw += (isPeak ? svc.peak : svc.off) * 0.5;
    }
  } else {
    raw = svc.off * h;
  }

  const isRacquet = /badminton|pickleball|padel|tennis|−25%|-25%/i.test(String(sport || ''));
  if (isRacquet) raw *= 0.75;

  const partner = matchPartnerGround(place, ground);
  if (partner) raw *= 1 - cfg.partnerDiscountPct / 100;

  return {
    total: Math.round(raw),
    partnerGround: partner ? partner.label : null,
    isRacquet,
  };
}

module.exports = {
  SERVICES,
  DEFAULT_PRICING,
  PARTNER_GROUNDS,
  haversineKm,
  matchPartnerGround,
  normalizePricingRow,
  buildServicesMap,
  invalidatePricingCache,
  getActivePricing,
  calculateTeamEstimate,
};
