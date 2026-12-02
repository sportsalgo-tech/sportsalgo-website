import fs from 'fs';
import path from 'path';
import { beforeEach, describe, expect, it } from 'vitest';

function loadSocialConfig() {
  const code = fs.readFileSync(path.resolve(process.cwd(), 'site/social-config.js'), 'utf8');
  new Function(code)();
  return (window as unknown as {
    SA_SOCIAL: {
      getAllPlatforms: (ctx?: string) => Array<Record<string, unknown>>;
      getPlatforms: (ctx?: string) => Array<Record<string, unknown>>;
      getUrlById: (id: string, ctx?: string) => string;
    };
  }).SA_SOCIAL;
}

describe('Centralized Social Media Configuration (site/social-config.js)', () => {
  beforeEach(() => {
    const w = window as unknown as Record<string, unknown>;
    delete w.SA_CONFIG;
    delete w.SA_SOCIAL;
  });

  it('reuses configured Instagram, YouTube, and WhatsApp links while hiding unconfigured BandSportsAlgo', () => {
    const w = window as unknown as Record<string, unknown>;
    w.SA_CONFIG = { WHATSAPP_NUMBER: '919205898007' };

    const social = loadSocialConfig();
    const footerPlatforms = social.getPlatforms('footer');
    const confirmPlatforms = social.getPlatforms('confirmation');

    expect(footerPlatforms.map((p) => p.id)).toEqual(['instagram', 'youtube', 'whatsapp']);
    expect(footerPlatforms.map((p) => p.ctaLabel)).toEqual([
      'Follow Us',
      'Subscribe',
      'Connect With Us',
    ]);
    expect(confirmPlatforms.map((p) => p.ctaLabel)).toEqual(['Follow', 'Subscribe', 'Connect']);

    expect(social.getUrlById('instagram')).toBe('https://www.instagram.com/sportsalgo.in');
    expect(social.getUrlById('youtube')).toBe('https://www.youtube.com/@SportsAlgo');
    expect(social.getUrlById('whatsapp')).toContain('https://wa.me/919205898007?text=');
    expect(social.getUrlById('bandsportsalgo')).toBe('');

    const rawBand = social.getAllPlatforms().find((p) => p.id === 'bandsportsalgo');
    expect(rawBand?.available).toBe(false);
  });

  it('activates BandSportsAlgo cleanly when BAND_SPORTSALGO_URL is configured and hides WhatsApp if unset', () => {
    const w = window as unknown as Record<string, unknown>;
    w.SA_CONFIG = {
      WHATSAPP_NUMBER: '',
      BAND_SPORTSALGO_URL: 'https://band.us/@sportsalgo',
    };

    const social = loadSocialConfig();
    const platforms = social.getPlatforms('footer');
    expect(platforms.map((p) => p.id)).toEqual(['instagram', 'youtube', 'bandsportsalgo']);
  });
});
