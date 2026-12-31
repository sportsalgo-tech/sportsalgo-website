'use strict';

const SERVICES = {
  'Match Coverage': { off: 1600, peak: 1600 },
  'Coverage + Highlights': { off: 1920, peak: 2400 },
  'Coverage + Highlights + Livestream': { off: 4000, peak: 4000 },
};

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

function calculateTeamEstimate({ service, sport, date, kickoff, hours, place, ground }) {
  const svc = SERVICES[service];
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
  if (partner) raw *= 0.9;

  return {
    total: Math.round(raw),
    partnerGround: partner ? partner.label : null,
    isRacquet,
  };
}

module.exports = {
  SERVICES,
  PARTNER_GROUNDS,
  haversineKm,
  matchPartnerGround,
  calculateTeamEstimate,
};
