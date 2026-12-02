import { describe, it, expect } from 'vitest';
import {
  parseMapPin,
  stripFormulaEscape,
  sanitizeForSheetCell,
  parseSheetDate,
  formatKickoff,
  parseBookingRows,
  parseEventRows,
  parseEnquiryRows,
  computeEnquiryId,
} from '../../server/utils/sheetsParser';

describe('Google Sheets Parser Utilities', () => {
  it('extracts Google Maps URL from =HYPERLINK formula and raw URLs', () => {
    expect(
      parseMapPin('=HYPERLINK("https://www.google.com/maps?q=28.613900,77.209000","Open map")')
    ).toBe('https://www.google.com/maps?q=28.613900,77.209000');
    expect(parseMapPin('https://www.google.com/maps?q=28.5,77.1')).toBe(
      'https://www.google.com/maps?q=28.5,77.1'
    );
    expect(parseMapPin('')).toBe('');
  });

  it('strips leading apostrophe added by Apps Script formula guard', () => {
    expect(stripFormulaEscape("'+91 9876543210")).toBe('+91 9876543210');
    expect(stripFormulaEscape('Normal text')).toBe('Normal text');
  });

  it('neutralizes formula injection characters when writing to Sheets', () => {
    expect(sanitizeForSheetCell('=SUM(A1:A5)')).toBe("'=SUM(A1:A5)");
    expect(sanitizeForSheetCell('+91 9999999999')).toBe("'+91 9999999999");
    expect(sanitizeForSheetCell('-test')).toBe("'-test");
    expect(sanitizeForSheetCell('@handle')).toBe("'@handle");
    expect(sanitizeForSheetCell('Confirmed advance')).toBe('Confirmed advance');
  });

  it('parses Google Sheets serial date numbers and YYYY-MM-DD strings accurately', () => {
    // 46356 in Sheets serial corresponds to 2026-11-30
    const serialResult = parseSheetDate(46356, false);
    expect(serialResult.iso).toBe('2026-11-30');
    expect(serialResult.display).toContain('30 Nov 2026');

    const strResult = parseSheetDate('2026-12-05', false);
    expect(strResult.iso).toBe('2026-12-05');
    expect(strResult.display).toContain('5 Dec 2026');
  });

  it('formats decimal kickoff time serials cleanly', () => {
    expect(formatKickoff(0.75)).toBe('18:00');
    expect(formatKickoff('19:30')).toBe('19:30');
  });

  it('parses 20-column Bookings rows and flags duplicate Refs', () => {
    const rows = [
      [
        46356.5,
        'SA-3011-1001',
        'New',
        46358,
        '18:00',
        'Peak',
        2,
        'Match Coverage',
        'Football',
        'The Den, Ghitorni',
        '=HYPERLINK("https://www.google.com/maps?q=28.49,77.14","Open map")',
        3200,
        1600,
        'Aarav Sharma',
        'Delhi FC',
        "'+91 9876543210",
        'aarav@example.com',
        'Yes',
        'Evening floodlights',
        'Follow up at 4pm',
      ],
      [
        46356.6,
        'SA-3011-1001',
        'Contacted',
        46359,
        '16:00',
        'Off-peak',
        1,
        'Highlights',
        'Cricket',
        'Rohini',
        '',
        1200,
        600,
        'Duplicate Entry',
        '',
        '9811111111',
        '',
        'No',
        '',
        '',
      ],
    ];

    const parsed = parseBookingRows(rows);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].ref).toBe('SA-3011-1001');
    expect(parsed[0].phone).toBe('+91 9876543210');
    expect(parsed[0].mapPin).toBe('https://www.google.com/maps?q=28.49,77.14');
    expect(parsed[0].estTotal).toBe(3200);
    expect(parsed[0].duplicateRef).toBe(true);
    expect(parsed[1].duplicateRef).toBe(true);
  });

  it('parses 19-column School & venue requests rows', () => {
    const rows = [
      [
        46356.5,
        'SA-3011-2222',
        'Confirmed',
        '2026-12-10',
        'School',
        'Modern School',
        'Barakhamba Ground',
        'Rajesh Verma',
        'Sports HOD',
        '9810000000',
        'rajesh@school.edu',
        'Coverage + Highlights',
        'Football, Cricket',
        'Inter-School Cup',
        '10 Dec (4h); 11 Dec (4h)',
        2,
        8,
        'Need 2 cameras',
        'Quote approved',
      ],
    ];

    const events = parseEventRows(rows);
    expect(events).toHaveLength(1);
    expect(events[0].orgName).toBe('Modern School');
    expect(events[0].days).toBe(2);
    expect(events[0].totalHours).toBe(8);
    expect(events[0].duplicateRef).toBe(false);
  });

  it('generates deterministic Enquiry IDs independent of row index', () => {
    const row = [
      46356.7,
      'New',
      'Pricing',
      'Karan',
      'karan@example.com',
      '9811223344',
      'Need academy pricing',
      '',
    ];
    const id1 = computeEnquiryId(row);
    const id2 = computeEnquiryId(row);
    expect(id1).toBe(id2);
    expect(id1.startsWith('ENQ-')).toBe(true);

    const parsed = parseEnquiryRows([row]);
    expect(parsed[0].id).toBe(id1);
  });
});
