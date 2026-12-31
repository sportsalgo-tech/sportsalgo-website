import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { calculateTeamEstimate, matchPartnerGround } = require('../../server/v4/_lib/pricing');

describe('Team Pricing & 5 Partner Grounds 10% Discount', () => {
  it('calculates 1.5h Match Coverage at ₹2,400', () => {
    const res = calculateTeamEstimate({
      service: 'Match Coverage',
      sport: 'Football',
      date: '2026-12-31',
      kickoff: '10:00',
      hours: 1.5,
    });
    expect(res.total).toBe(2400);
    expect(res.partnerGround).toBeNull();
  });

  it('keeps peak rate across midnight for 23:00 to 00:30 (1.5h Coverage + Highlights = ₹3,600)', () => {
    const res = calculateTeamEstimate({
      service: 'Coverage + Highlights',
      sport: 'Football',
      date: '2026-12-31', // Thursday
      kickoff: '23:00',
      hours: 1.5,
    });
    expect(res.total).toBe(3600);
  });

  it('applies 10% discount ONLY to the 5 approved partner grounds', () => {
    const partnerPins = [
      { name: 'GD Goenka Public School', address: 'Vasant Kunj, New Delhi', lat: 28.5285, lng: 77.1563 },
      { name: 'Deep Public School', address: 'Vasant Kunj, New Delhi', lat: 28.51172, lng: 77.16348 },
      { name: 'Emerald Hills Turf', address: 'Sector 65, Gurugram', lat: 28.403858, lng: 77.069199 },
      { name: 'Suraj Bhan DAV Public School', address: 'Vasant Vihar, New Delhi', lat: 28.5598, lng: 77.1553 },
      { name: 'Guru Nanak Public School', address: 'Rajouri Garden, New Delhi', lat: 28.650715, lng: 77.12434 },
    ];

    for (const pin of partnerPins) {
      const m = matchPartnerGround(pin, pin.name);
      expect(m).not.toBeNull();
      const est = calculateTeamEstimate({
        service: 'Match Coverage',
        sport: 'Football',
        date: '2026-12-31',
        kickoff: '10:00',
        hours: 1,
        place: pin,
        ground: pin.name,
      });
      expect(est.total).toBe(1440); // 1600 * 0.9
    }

    const otherGround = { name: 'Jawaharlal Nehru Stadium', address: 'Lodhi Road, New Delhi', lat: 28.5828, lng: 77.2344 };
    expect(matchPartnerGround(otherGround, otherGround.name)).toBeNull();
    const otherEst = calculateTeamEstimate({
      service: 'Match Coverage',
      sport: 'Football',
      date: '2026-12-31',
      kickoff: '10:00',
      hours: 1,
      place: otherGround,
      ground: otherGround.name,
    });
    expect(otherEst.total).toBe(1600);
  });
});
