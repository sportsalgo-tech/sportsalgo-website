/*
 * SportsAlgo — Centralized Social Media & Community Configuration
 *
 * Single source of truth consumed by:
 *   - source/Footer.dc.html (dedicated above-footer community section + footer links)
 *   - source/Book.dc.html (post-booking confirmation social section)
 *   - source/Contact.dc.html (contact channel buttons)
 *
 * Unconfigured platforms (e.g., BandSportsAlgo when URL is empty) are marked available: false
 * and omitted gracefully from rendered UI rather than displaying broken links.
 */
(function () {
  'use strict';

  function getWaNumber() {
    var cfg = (typeof window !== 'undefined' && window.SA_CONFIG) || {};
    var raw = String(cfg.WHATSAPP_NUMBER || '').replace(/[^0-9]/g, '');
    return raw;
  }

  function getCustomCommunityUrl() {
    var cfg = (typeof window !== 'undefined' && window.SA_CONFIG) || {};
    var u = typeof cfg.BAND_SPORTSALGO_URL === 'string' ? cfg.BAND_SPORTSALGO_URL.trim() : '';
    return /^https?:\/\//i.test(u) ? u : '';
  }

  function buildPlatforms(context) {
    var isConfirm = context === 'confirmation';
    var waDigits = getWaNumber();
    var waUrl = waDigits
      ? 'https://wa.me/' +
        waDigits +
        '?text=' +
        encodeURIComponent(
          isConfirm
            ? 'Hi SportsAlgo, I just submitted a booking request and would like to stay updated.'
            : 'Hi SportsAlgo, I would like updates on matches and upcoming events.'
        )
      : '';
    var bandUrl = getCustomCommunityUrl();

    return [
      {
        id: 'instagram',
        name: 'Instagram',
        url: 'https://www.instagram.com/sportsalgo.in',
        icon: 'instagram',
        isInstagram: true,
        isYoutube: false,
        isWhatsapp: false,
        isBand: false,
        accentColor: '#E4405F',
        accentBg: 'rgba(228, 64, 95, 0.14)',
        accentBorder: 'rgba(228, 64, 95, 0.38)',
        description: 'Reels & match highlights',
        ctaLabel: isConfirm ? 'Follow' : 'Follow Us',
        ariaLabel: 'Follow SportsAlgo on Instagram — Reels & match highlights (opens in a new tab)',
        available: true
      },
      {
        id: 'youtube',
        name: 'YouTube',
        url: 'https://www.youtube.com/@SportsAlgo',
        icon: 'youtube',
        isInstagram: false,
        isYoutube: true,
        isWhatsapp: false,
        isBand: false,
        accentColor: '#FF0000',
        accentBg: 'rgba(255, 0, 0, 0.14)',
        accentBorder: 'rgba(255, 0, 0, 0.38)',
        description: 'Videos & sports content',
        ctaLabel: 'Subscribe',
        ariaLabel: 'Subscribe to SportsAlgo on YouTube — Videos & sports content (opens in a new tab)',
        available: true
      },
      {
        id: 'whatsapp',
        name: 'WhatsApp',
        url: waUrl,
        icon: 'whatsapp',
        isInstagram: false,
        isYoutube: false,
        isWhatsapp: true,
        isBand: false,
        accentColor: '#25D366',
        accentBg: 'rgba(37, 211, 102, 0.14)',
        accentBorder: 'rgba(37, 211, 102, 0.38)',
        description: 'Updates & communication',
        ctaLabel: isConfirm ? 'Connect' : 'Connect With Us',
        ariaLabel: 'Connect with SportsAlgo on WhatsApp — Updates & communication (opens in a new tab)',
        available: Boolean(waUrl)
      },
      {
        id: 'bandsportsalgo',
        name: 'BandSportsAlgo',
        url: bandUrl,
        icon: 'bandsportsalgo',
        isInstagram: false,
        isYoutube: false,
        isWhatsapp: false,
        isBand: true,
        accentColor: '#C41E1E',
        accentBg: 'rgba(196, 30, 30, 0.14)',
        accentBorder: 'rgba(196, 30, 30, 0.38)',
        description: 'Community & match updates',
        ctaLabel: isConfirm ? 'Join' : 'Join Community',
        ariaLabel: 'Join SportsAlgo community on BandSportsAlgo (opens in a new tab)',
        available: Boolean(bandUrl)
      }
    ];
  }

  function getPlatforms(context) {
    return buildPlatforms(context).filter(function (p) {
      return p.available && Boolean(p.url);
    });
  }

  function getUrlById(id, context) {
    var items = buildPlatforms(context);
    for (var i = 0; i < items.length; i++) {
      if (items[i].id === id && items[i].available) {
        return items[i].url;
      }
    }
    return '';
  }

  window.SA_SOCIAL = {
    getAllPlatforms: buildPlatforms,
    getPlatforms: getPlatforms,
    getUrlById: getUrlById
  };
})();
