/*
 * SportsAlgo transactional emails.
 * Styled after the SportsAlgo weekly-update email: white card, red top rule, black header with the
 * logo, numbered red section markers, black footer. Table layout + inline styles so it holds up in
 * Gmail, Outlook and Apple Mail. Every function returns { subject, html, text }.
 *
 * Wording lives here. To change an email, edit the function below and redeploy.
 */
'use strict';

const { interpolate } = require('./emailTemplates');
const RED = '#C41E1E';
const INK = '#111111';

function cfg() {
  return {
    site: (process.env.SITE_URL || 'https://sportsalgo.in').replace(/\/$/, ''),
    phone: process.env.CONTACT_PHONE || '+91 92058 98007',
    whatsapp: (process.env.WHATSAPP_NUMBER || '919205898007').replace(/[^0-9]/g, ''),
    address: process.env.CONTACT_ADDRESS || 'Rohini, Sector 9, Delhi 110085'
  };
}

function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
const inr = (n) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
function niceDate(d) {
  if (!d) return '';
  const x = new Date(String(d).length <= 10 ? d + 'T00:00:00+05:30' : d);
  if (isNaN(x)) return String(d);
  return x.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}
function niceDateTime(d) {
  const x = new Date(d || Date.now());
  return x.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
}
const bookingUrl = (ref) => cfg().site + '/Account.dc.html#booking=' + encodeURIComponent(ref);
const adminUrl = (ref) => cfg().site + '/Admin.dc.html' + (ref ? '#booking=' + encodeURIComponent(ref) : '');
const PURPOSE = { advance: 'Advance (50%)', balance: 'Balance', full: 'Full payment', video: 'Match video' };

// ───────────────────────── building blocks
const F = "font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;";

function section(n, title, inner) {
  return `
<tr><td style="padding: 26px 36px 0 36px;" class="px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td width="20" height="20" align="center" valign="middle" style="background-color:${RED}; color:#FFFFFF; ${F} font-size:9px; font-weight:900; line-height:20px;">${esc(n)}</td>
    <td style="padding-left:10px; ${F} font-size:9.5px; font-weight:700; letter-spacing:0.18em; text-transform:uppercase; color:${INK};">${esc(title)}</td>
  </tr></table>
  <div style="height:14px; line-height:14px;">&nbsp;</div>
  ${inner}
  <div style="height:24px; line-height:24px; border-bottom:1px solid #EBEBEB;">&nbsp;</div>
</td></tr>`;
}

function rows(pairs, highlightLast) {
  const r = pairs.filter((p) => p && p[1] !== undefined && p[1] !== null && p[1] !== '').map((p, i, all) => {
    const hl = highlightLast && i === all.length - 1;
    return `<tr>
      <td style="padding:9px ${hl ? '8px' : '0'}; ${F} font-size:12.5px; color:#666666; border-bottom:1px solid #F2F2F2;${hl ? ' background-color:#FAFAFA;' : ''}">${esc(p[0])}</td>
      <td align="right" style="padding:9px ${hl ? '8px' : '0'}; ${F} font-size:12.5px; font-weight:700; color:${hl ? RED : INK}; border-bottom:1px solid #F2F2F2;${hl ? ' background-color:#FAFAFA;' : ''}">${esc(p[1])}</td>
    </tr>`;
  }).join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${r}</table>`;
}

function list(items) {
  return items.map((t) => `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:10px;"><tr>
    <td valign="top" style="padding-top:10px; width:14px;"><div style="width:6px; height:2px; background-color:${RED}; font-size:0; line-height:0;">&nbsp;</div></td>
    <td style="${F} font-size:13.5px; line-height:1.65; color:#333333;">${t}</td>
  </tr></table>`).join('');
}

function para(t) {
  return `<p style="margin:0 0 12px 0; ${F} font-size:14px; line-height:1.65; color:#333333;">${t}</p>`;
}

function note(t) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td style="border-left:3px solid ${RED}; background-color:#FAFAFA; padding:13px 16px; ${F} font-size:13.5px; line-height:1.6; color:#333333;">${t}</td>
  </tr></table>`;
}

function button(label, url) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
    <td align="center" bgcolor="${RED}" style="border-radius:999px;">
      <a href="${esc(url)}" target="_blank" style="display:inline-block; padding:15px 28px; ${F} font-size:12px; font-weight:700; letter-spacing:0.14em; text-transform:uppercase; color:#FFFFFF; text-decoration:none; border-radius:999px;">${esc(label)} &rarr;</a>
    </td></tr></table>`;
}

function layout(o) {
  const c = cfg();
  const badge = o.badge ? `
      <td class="badge" width="150" align="center" valign="middle" bgcolor="${RED}" style="background-color:${RED}; padding:14px 18px;">
        <div style="${F} font-size:8px; letter-spacing:0.2em; text-transform:uppercase; color:rgba(255,255,255,0.7);">${esc(o.badge[0])}</div>
        <div style="${F} font-size:13px; font-weight:700; letter-spacing:0.04em; color:#FFFFFF; padding-top:4px;">${esc(o.badge[1])}</div>
      </td>` : '';
  const cta = o.cta ? `<tr><td style="padding:28px 36px 4px 36px;" class="px">${button(o.cta[0], o.cta[1])}
      ${o.ctaHint ? `<div style="padding-top:12px; ${F} font-size:11.5px; line-height:1.6; color:#999999;">${o.ctaHint}</div>` : ''}</td></tr>` : '';
  const help = o.audience === 'admin'
    ? 'Sent by the SportsAlgo website to the bookings inbox.'
    : `Questions? Reply to this email, WhatsApp <a href="https://wa.me/${c.whatsapp}" style="color:#FFFFFF;">${esc(c.phone)}</a> or call us.`;
  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only">
<title>${esc(o.subject)}</title>
<style>
  @media (max-width: 640px) {
    .card { width: 100% !important; }
    .px { padding-left: 22px !important; padding-right: 22px !important; }
    .badge { display: block !important; width: auto !important; text-align: left !important; }
    .head td { display: block !important; }
  }
</style>
</head>
<body style="margin:0; padding:0; background-color:#F0F0F0;">
<div style="display:none; max-height:0; overflow:hidden; opacity:0; color:#F0F0F0;">${esc(o.preheader || '')}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F0F0F0" style="background-color:#F0F0F0;">
<tr><td align="center" style="padding:28px 12px;">
<table role="presentation" class="card" width="620" cellpadding="0" cellspacing="0" border="0" style="width:620px; max-width:620px; background-color:#FFFFFF; border-top:4px solid ${RED};">

  <!-- header -->
  <tr><td bgcolor="${INK}" style="background-color:${INK};">
    <table role="presentation" class="head" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
      <td style="padding:26px 36px;" class="px"><a href="${esc(c.site)}" target="_blank"><img src="${esc(c.site)}/email/logo-on-dark.png" width="168" height="44" alt="SportsAlgo" style="display:block; border:0; width:168px; height:auto; ${F} font-size:20px; font-weight:900; color:#FFFFFF;"></a></td>
      ${badge}
    </tr></table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
      <td style="padding:20px 36px 28px 36px; border-top:1px solid #222222;" class="px">
        ${o.eyebrow ? `<div style="${F} font-size:9px; letter-spacing:0.22em; text-transform:uppercase; color:#888888; padding-bottom:8px;">${esc(o.eyebrow)}</div>` : ''}
        <div style="${F} font-size:24px; font-weight:800; letter-spacing:-0.02em; line-height:1.2; color:#FFFFFF;">${o.titleHtml}</div>
        ${o.meta ? `<div style="${F} font-size:11px; color:#777777; letter-spacing:0.04em; padding-top:8px;">${esc(o.meta)}</div>` : ''}
      </td>
    </tr></table>
  </td></tr>

  ${o.lead ? `<tr><td style="padding:28px 36px 0 36px;" class="px">${o.lead}</td></tr>` : ''}
  ${cta}
  ${(o.sections || []).join('')}
  ${o.after ? `<tr><td style="padding:24px 36px 0 36px;" class="px">${o.after}</td></tr>` : ''}
  <tr><td style="height:30px; line-height:30px;">&nbsp;</td></tr>

  <!-- footer -->
  <tr><td bgcolor="${INK}" style="background-color:${INK}; padding:26px 36px 22px 36px;" class="px">
    <div style="${F} font-size:11.5px; line-height:1.8; color:#888888;">${help}</div>
    <div style="height:18px; line-height:18px; border-bottom:1px solid #222222;">&nbsp;</div>
    <div style="padding-top:14px; ${F} font-size:9px; letter-spacing:0.12em; text-transform:uppercase; color:#555555; line-height:1.9;">
      SportsAlgo &middot; Tattva Technologies &middot; ${esc(c.address)}<br>
      <a href="${esc(c.site)}" style="color:#555555; text-decoration:none;">${esc(c.site.replace(/^https?:\/\//, ''))}</a> &middot; ${esc(c.phone)}
    </div>
  </td></tr>

</table>
</td></tr></table>
</body></html>`;
}

// Plain-text version for clients that block HTML.
function textOf(o) {
  const lines = [o.subject, ''];
  (o.textLines || []).forEach((l) => lines.push(l));
  if (o.cta) lines.push('', o.cta[0] + ': ' + o.cta[1]);
  lines.push('', '—', 'SportsAlgo · Tattva Technologies', cfg().site, cfg().phone);
  return lines.join('\n');
}
function out(o, key, vars) {
  return {
    subject: o.subject,
    html: layout(o),
    text: textOf(o),
    _templateKey: key || null,
    _vars: vars || {},
    _rawSpec: o,
  };
}
function renderWithOverride(mail, override) {
  if (!override || !mail || !mail._rawSpec) return mail;
  const o = Object.assign({}, mail._rawSpec);
  const v = mail._vars || {};
  if (override.subject_template) o.subject = interpolate(override.subject_template, v);
  if (override.eyebrow !== undefined && override.eyebrow !== null && override.eyebrow !== '') {
    o.eyebrow = interpolate(override.eyebrow, v);
  }
  if (override.title_template) {
    const tText = interpolate(override.title_template, v);
    const parts = tText.split(/\r?\n/);
    o.titleHtml = parts.length > 1 ? title(parts[0], parts.slice(1).join(' ')) : esc(tText);
  }
  if (override.lead_template) {
    const lText = interpolate(override.lead_template, v, esc).replace(/\r?\n/g, '<br>');
    o.lead = o.audience === 'admin' && o.lead && o.lead.indexOf('border-left:3px') !== -1 ? note(lText) : para(lText);
  }
  if (override.cta_label && Array.isArray(o.cta) && o.cta[1]) {
    o.cta = [interpolate(override.cta_label, v), o.cta[1]];
  }
  return { subject: o.subject, html: layout(o), text: textOf(o), _templateKey: mail._templateKey, _vars: v, _rawSpec: o };
}
function buildSamplePreview(key, override) {
  const sampleBooking = {
    ref: 'SA-3112-4092',
    kind: 'team',
    service: 'Coverage + Highlights',
    sport: 'Football',
    match_date: '2026-12-31',
    kickoff: '19:30',
    hours: 1.5,
    ground: 'GD Goenka, Vasant Kunj',
    estimated_total: 3240,
    total_amount: 3240,
    advance_amount: 1620,
    amount_paid: 1620,
    status: 'awaiting_advance',
    details: { contact: { name: 'Aarav Sharma', email: 'aarav@example.com', phone: '+91 98765 43210' } },
  };
  const sampleProfile = { name: 'Aarav Sharma', email: 'aarav@example.com', phone: '+91 98765 43210' };
  const samplePay = { amount: 1620, purpose: 'advance', razorpay_payment_id: 'pay_Sample12345', paid_at: new Date().toISOString() };
  const sampleVideo = { id: 'vid-sample', title: 'Full Match Recording — SA-3112-4092', kind: 'full_match', published_at: new Date().toISOString() };
  const sampleEvent = { name: 'Delhi Winter Cup 2026', venue: 'Ambedkar Stadium', starts_at: '2026-12-31' };
  const sampleMsg = { topic: 'Tournament quote', name: 'Aarav Sharma', email: 'aarav@example.com', phone: '+91 98765 43210', body: 'Looking for 4-match weekend coverage in Gurugram.', created_at: new Date().toISOString() };

  let mail;
  switch (key) {
    case 'bookingReceived': mail = exports.bookingReceived(sampleBooking, sampleProfile); break;
    case 'bookingConfirmed': mail = exports.bookingConfirmed(sampleBooking); break;
    case 'paymentReceipt': mail = exports.paymentReceipt(samplePay, sampleBooking, null); break;
    case 'balanceDue': mail = exports.balanceDue(sampleBooking, true); break;
    case 'paymentReminder': mail = exports.paymentReminder(sampleBooking); break;
    case 'videoReady': mail = exports.videoReady(sampleVideo, sampleBooking, null); break;
    case 'codeRedeemed': mail = exports.codeRedeemed(sampleEvent, 3); break;
    case 'bookingCancelled': mail = exports.bookingCancelled(sampleBooking, 'Ground unavailable due to rain.'); break;
    case 'adminNewBooking': mail = exports.adminNewBooking(sampleBooking, sampleProfile); break;
    case 'adminPaymentReceived': mail = exports.adminPaymentReceived(samplePay, sampleBooking, sampleProfile, null); break;
    case 'adminNewMessage': mail = exports.adminNewMessage(sampleMsg); break;
    default: return null;
  }
  return override ? renderWithOverride(mail, override) : mail;
}
const title = (a, b) => esc(a) + (b ? '<br><span style="color:' + RED + ';">' + esc(b) + '</span>' : '');

// ───────────────────────── booking details shared by several emails
function bookingRows(b) {
  const d = b.details || {};
  if (b.kind === 'event') {
    const dates = (d.dates || []).map((r) => (niceDate(r.date) || 'Date to confirm') + ' · ' + r.hours + (Number(r.hours) === 1 ? ' hour' : ' hours'));
    return [
      [d.orgType || 'Organisation', d.orgName],
      ['Venue', b.ground],
      ['Service', b.service],
      ['Sports', b.sport],
      ['Event', d.event],
      ...dates.map((t, i) => [i === 0 ? 'Dates' : '', t]),
      ['Total hours', b.hours ? b.hours + ' hours' : '']
    ];
  }
  return [
    ['Service', b.service],
    ['Sport', b.sport],
    ['Date', niceDate(b.match_date) + (b.kickoff ? ' · ' + b.kickoff : '')],
    ['Hours', b.hours ? b.hours + (Number(b.hours) === 1 ? ' hour' : ' hours') : ''],
    ['Rate', d.rate],
    ['Ground', b.ground]
  ];
}
function moneyRows(b) {
  const total = b.total_amount || b.estimated_total;
  const paid = b.amount_paid || 0;
  const r = [[b.total_amount ? 'Confirmed total' : 'Estimated total', inr(total)]];
  if (paid) r.push(['Paid so far', inr(paid)]);
  if (total - paid > 0 && b.status !== 'requested') r.push(['Still to pay', inr(total - paid)]);
  return r;
}

// ───────────────────────── customer emails
exports.bookingReceived = function (b, p) {
  const isEvent = b.kind === 'event';
  const o = {
    subject: (isEvent ? 'Quote request received' : 'Booking request received') + ' — ' + b.ref,
    preheader: isEvent ? 'We will send a priced quote within one working day.' : 'We are checking coordinator availability for your match.',
    badge: ['Reference', b.ref],
    eyebrow: isEvent ? 'Event coverage' : 'Match booking',
    titleHtml: title(isEvent ? 'We have your request,' : 'Booking request received,', (p && p.name ? p.name.split(' ')[0] : 'thank you') + '.'),
    lead: para(isEvent
      ? 'Thanks for asking SportsAlgo to cover your event. We will look at your dates and send a priced quote <strong>within one working day</strong>. Nothing has been charged.'
      : 'Thanks for booking SportsAlgo. We are checking that a field coordinator is free for your slot and will email you a confirmation with a payment link for the <strong>50% advance</strong>. Nothing has been charged yet.'),
    cta: ['View your booking', bookingUrl(b.ref)],
    ctaHint: 'Log in with Google to see the status at any time.',
    sections: [
      section('01', isEvent ? 'Your request' : 'Your booking', rows(bookingRows(b))),
      section('02', isEvent ? 'Estimate' : 'Price', rows([[isEvent ? 'Estimated' : 'Estimated total', isEvent ? 'Quote to follow' : inr(b.estimated_total)], isEvent ? null : ['Advance after we confirm (50%)', inr(Math.round((b.estimated_total || 0) / 2))]].filter(Boolean), true)),
      section('03', 'What happens next', list([
        isEvent ? 'We send a priced quote with a payment link for the advance.' : 'We confirm your slot and email a payment link for the 50% advance.',
        'Your slot is held for 24 hours once the link is sent.',
        'A SportsAlgo coordinator sets up the cameras at your ground.',
        'After the match, pay the balance and your full video unlocks in your account.'
      ]))
    ],
    textLines: [
      'Reference: ' + b.ref,
      ...bookingRows(b).filter((r) => r[1]).map((r) => (r[0] ? r[0] + ': ' : '  ') + r[1]),
      isEvent ? '' : 'Estimated total: ' + inr(b.estimated_total),
      '',
      isEvent ? 'We will send a priced quote within one working day.' : 'We will confirm the slot and email a payment link for the 50% advance.'
    ]
  };
  return out(o, 'bookingReceived', {
    ref: b.ref, name: p.name, service: b.service, date: niceDate(b.match_date),
    ground: b.ground, hours: b.hours, amount: inr(b.estimated_total || 0),
  });
};

exports.bookingConfirmed = function (b) {
  const isEvent = b.kind === 'event';
  const due = b.advance_amount;
  const o = {
    subject: (isEvent ? 'Your SportsAlgo quote' : 'Booking confirmed — pay the advance') + ' · ' + b.ref,
    preheader: 'Pay ' + inr(due) + ' to lock in your slot. The link is held for 24 hours.',
    badge: ['Advance due', inr(due)],
    eyebrow: isEvent ? 'Quote · ' + b.ref : 'Confirmed · ' + b.ref,
    titleHtml: isEvent ? title('Your quote is ready.', 'Pay the advance to book.') : title('Your slot is confirmed.', 'Pay the advance to lock it in.'),
    lead: para(isEvent
      ? 'Here is our quote for covering your event. Pay the advance below to confirm the dates. The balance is due after the event, before the videos unlock.'
      : 'Good news: a coordinator is free for your match. Pay the 50% advance to lock in the slot. We hold it for <strong>24 hours</strong>.')
      + (b.admin_note ? note(esc(b.admin_note)) : ''),
    cta: ['Pay ' + inr(due) + ' now', bookingUrl(b.ref)],
    ctaHint: 'UPI, cards and net banking, secured by Razorpay. You will be asked to log in with Google.',
    sections: [
      section('01', isEvent ? 'Event' : 'Match', rows(bookingRows(b))),
      section('02', 'Payment', rows([
        ['Total', inr(b.total_amount)],
        ['Advance now (50%)', inr(due)],
        ['Balance after the match', inr(b.total_amount - due)]
      ], false))
    ],
    textLines: [
      'Reference: ' + b.ref,
      'Total: ' + inr(b.total_amount),
      'Advance due now: ' + inr(due),
      b.admin_note ? 'Note from SportsAlgo: ' + b.admin_note : ''
    ]
  };
  return out(o, 'bookingConfirmed', {
    ref: b.ref, name: (b.details && b.details.contact && b.details.contact.name) || 'Player',
    service: b.service, date: niceDate(b.match_date), ground: b.ground,
    hours: b.hours, amount: inr(due),
  });
};

exports.paymentReceipt = function (pay, b, video) {
  const forVideo = pay.purpose === 'video';
  const remaining = b ? (b.total_amount || 0) - (b.amount_paid || 0) : 0;
  const o = {
    subject: 'Payment received — ' + inr(pay.amount) + (b ? ' · ' + b.ref : ''),
    preheader: 'Receipt for your SportsAlgo payment.',
    badge: ['Paid', inr(pay.amount)],
    eyebrow: 'Receipt',
    titleHtml: forVideo ? title('Payment received.', 'Your video is unlocked.') : (remaining > 0 ? title('Payment received.', 'Your match is booked.') : title('Payment received.', 'You are all paid up.')),
    lead: para(forVideo
      ? 'Thank you. <strong>' + esc(video && video.title) + '</strong> is now unlocked in your account. Watch it any time.'
      : remaining > 0
        ? 'Thank you, your advance is in and the match is booked. Your coordinator will be at the ground before kick-off. The balance of <strong>' + inr(remaining) + '</strong> is due after the match.'
        : 'Thank you, the booking is fully paid. Your match video unlocks in your account as soon as it is ready. We will email you.'),
    cta: forVideo ? ['Watch now', cfg().site + '/Watch.dc.html#v=' + encodeURIComponent(video ? video.id : '')] : ['View your booking', bookingUrl(b.ref)],
    sections: [
      section('01', 'Receipt', rows([
        ['For', forVideo ? (video && video.title) : PURPOSE[pay.purpose] + ' · ' + b.ref],
        ['Date', niceDateTime(pay.paid_at)],
        ['Payment ID', pay.razorpay_payment_id],
        ['Amount paid', inr(pay.amount)]
      ], true)),
      b && !forVideo ? section('02', 'Booking balance', rows(moneyRows(b))) : ''
    ],
    after: para('<span style="font-size:12px; color:#999999;">Keep this email as your receipt. A tax invoice is available on request.</span>'),
    textLines: [
      'Amount: ' + inr(pay.amount),
      'For: ' + (forVideo ? (video && video.title) : PURPOSE[pay.purpose] + ' · ' + b.ref),
      'Payment ID: ' + pay.razorpay_payment_id,
      'Date: ' + niceDateTime(pay.paid_at)
    ]
  };
  return out(o, 'paymentReceipt', {
    ref: b ? b.ref : '', name: (b && b.details && b.details.contact && b.details.contact.name) || '',
    service: b ? b.service : (video && video.title) || '', amount: inr(pay.amount),
    purpose: PURPOSE[pay.purpose] || pay.purpose, payment_id: pay.razorpay_payment_id,
  });
};

exports.balanceDue = function (b, hasVideo) {
  const due = (b.total_amount || 0) - (b.amount_paid || 0);
  const o = {
    subject: (hasVideo ? 'Your match video is ready — ' : 'Balance due — ') + b.ref,
    preheader: 'Pay the balance of ' + inr(due) + ' to unlock the full video.',
    badge: ['Balance due', inr(due)],
    eyebrow: 'Match filmed · ' + b.ref,
    titleHtml: hasVideo ? title('Your video is ready.', 'Pay the balance to unlock it.') : title('Thanks for playing.', 'Your balance is due.'),
    lead: para(hasVideo
      ? 'Your match has been filmed and processed. Pay the balance of <strong>' + inr(due) + '</strong> and the full video unlocks in your account straight away.'
      : 'Your match has been filmed. Pay the balance of <strong>' + inr(due) + '</strong> now and the full video unlocks in your account the moment it is ready.'),
    cta: ['Pay ' + inr(due) + ' and unlock', bookingUrl(b.ref)],
    sections: [section('01', 'Payment', rows(moneyRows(b), true))],
    textLines: ['Reference: ' + b.ref, 'Balance due: ' + inr(due)]
  };
  return out(o, 'balanceDue', {
    ref: b.ref, name: (b.details && b.details.contact && b.details.contact.name) || '',
    service: b.service, date: niceDate(b.match_date), ground: b.ground, amount: inr(due),
  });
};

exports.paymentReminder = function (b) {
  const due = b.status === 'awaiting_advance' ? b.advance_amount - (b.amount_paid || 0) : (b.total_amount || 0) - (b.amount_paid || 0);
  const advance = b.status === 'awaiting_advance';
  const o = {
    subject: 'Reminder: ' + inr(due) + ' due — ' + b.ref,
    preheader: advance ? 'Your slot is waiting. Pay the advance to keep it.' : 'Pay the balance to unlock your match video.',
    badge: ['Due', inr(due)],
    eyebrow: 'Reminder · ' + b.ref,
    titleHtml: advance ? title('Your slot is waiting.', 'Pay the advance to keep it.') : title('Your video is waiting.', 'Pay the balance to unlock it.'),
    lead: para(advance
      ? 'Just a reminder that the advance for <strong>' + esc(b.ref) + '</strong> is still due. If it is not paid, we may have to release the slot.'
      : 'Just a reminder that the balance for <strong>' + esc(b.ref) + '</strong> is still due. Your full match video unlocks as soon as it is paid.'),
    cta: ['Pay ' + inr(due), bookingUrl(b.ref)],
    sections: [section('01', 'Payment', rows(moneyRows(b), true))],
    after: para('<span style="font-size:12px; color:#999999;">Already paid? Thank you. Please ignore this email; it can take a few minutes to show.</span>'),
    textLines: ['Reference: ' + b.ref, 'Due: ' + inr(due)]
  };
  return out(o, 'paymentReminder', {
    ref: b.ref, name: (b.details && b.details.contact && b.details.contact.name) || '',
    service: b.service, date: niceDate(b.match_date), ground: b.ground, amount: inr(due),
  });
};

exports.videoReady = function (video, b, event) {
  const where = b ? b.ref : (event ? event.name : '');
  const o = {
    subject: 'Your video is ready — ' + video.title,
    preheader: 'Watch the full match in your SportsAlgo account.',
    badge: ['Video', 'Ready'],
    eyebrow: where,
    titleHtml: title('Your match video', 'is ready to watch.'),
    lead: para('<strong>' + esc(video.title) + '</strong> is now in your SportsAlgo account. Watch it on your phone or laptop, and share your best moments with the team.'),
    cta: ['Watch now', cfg().site + '/Watch.dc.html#v=' + encodeURIComponent(video.id)],
    sections: [section('01', 'Video', rows([
      ['Title', video.title],
      ['Recorded', niceDate(video.recorded_on)],
      ['Length', video.duration_label]
    ]))],
    textLines: ['Video: ' + video.title]
  };
  return out(o, 'videoReady', {
    ref: b ? b.ref : '', name: (b && b.details && b.details.contact && b.details.contact.name) || '',
    video_title: video.title, date: b ? niceDate(b.match_date) : '', ground: b ? b.ground : '',
  });
};

exports.codeRedeemed = function (event, videoCount) {
  const o = {
    subject: 'You now have access to ' + event.name,
    preheader: 'The videos from ' + event.name + ' are in your SportsAlgo account.',
    badge: ['Access', 'Granted'],
    eyebrow: event.organiser || 'Event access',
    titleHtml: title('Welcome to', event.name + '.'),
    lead: para('Your code worked. ' + (videoCount ? '<strong>' + videoCount + (videoCount === 1 ? ' video is' : ' videos are') + '</strong> from this event are now in your account.' : 'Videos from this event will appear in your account as soon as they are ready, and we will email you.')
      + ' Some full-match videos may be paid; you can watch a 1-minute preview of each before you decide.'),
    cta: ['Go to my videos', cfg().site + '/Account.dc.html#videos'],
    sections: [section('01', 'Event', rows([
      ['Event', event.name],
      ['Organiser', event.organiser],
      ['Venue', event.venue],
      ['Date', niceDate(event.event_date)]
    ]))],
    textLines: ['Event: ' + event.name]
  };
  return out(o, 'codeRedeemed', {
    name: '', event_name: event.name, video_count: String(videoCount || 0),
  });
};

exports.bookingCancelled = function (b, reason) {
  const o = {
    subject: 'Booking cancelled — ' + b.ref,
    preheader: 'Your SportsAlgo booking ' + b.ref + ' has been cancelled.',
    badge: ['Reference', b.ref],
    eyebrow: 'Cancelled',
    titleHtml: title('Your booking', 'has been cancelled.'),
    lead: para('Booking <strong>' + esc(b.ref) + '</strong> has been cancelled.' + (b.amount_paid ? ' Anything you paid (' + inr(b.amount_paid) + ') will be refunded under our refund policy. Refunds reach your account in 5–7 working days.' : ' Nothing was charged.'))
      + (reason ? note(esc(reason)) : ''),
    cta: ['Book another match', cfg().site + '/Book.dc.html'],
    sections: [section('01', 'Booking', rows(bookingRows(b)))],
    textLines: ['Reference: ' + b.ref, reason ? 'Reason: ' + reason : '']
  };
  return out(o, 'bookingCancelled', {
    ref: b.ref, name: (b.details && b.details.contact && b.details.contact.name) || '',
    service: b.service, date: niceDate(b.match_date), ground: b.ground, reason: reason || '',
  });
};

// ───────────────────────── emails to SportsAlgo (admin)
exports.adminNewBooking = function (b, p) {
  const d = b.details || {};
  const isEvent = b.kind === 'event';
  const o = {
    audience: 'admin',
    subject: (isEvent ? 'New quote request' : 'New booking') + ' — ' + b.ref + ' · ' + (isEvent ? (d.orgName || '') : (p.name || '')) + ' · ' + (isEvent ? (b.sport || '') : niceDate(b.match_date)),
    preheader: (p.name || '') + ' · ' + (p.phone || '') + ' · ' + (isEvent ? 'quote needed' : inr(b.estimated_total)),
    badge: [isEvent ? 'Quote needed' : 'Estimate', isEvent ? (b.hours ? b.hours + ' hrs' : '—') : inr(b.estimated_total)],
    eyebrow: (isEvent ? 'Event request · ' : 'Booking request · ') + b.ref,
    titleHtml: title(isEvent ? 'New quote request' : 'New booking request', isEvent ? (d.orgName || '') : (p.name || '')),
    meta: 'Received ' + niceDateTime(b.created_at) + ' · phone verified',
    lead: para(isEvent
      ? 'Send a quote from the admin portal. The customer gets an email with the amount and a payment link.'
      : 'Check coordinator availability, then confirm from the admin portal. The customer gets an email with the advance payment link.'),
    cta: ['Open in admin', adminUrl(b.ref)],
    sections: [
      section('01', 'Customer', rows([
        ['Name', p.name], ['Contact phone', p.phone], ['Email', p.email], ['Team / club', p.team],
        isEvent ? ['Contact role', d.role] : null,
        ['Updates on WhatsApp', p.whatsapp_ok === false ? 'No' : 'Yes']
      ].filter(Boolean))),
      section('02', isEvent ? 'Request' : 'Booking', rows(bookingRows(b).concat([['Map pin', b.map_pin]]))),
      d.notes ? section('03', 'Notes', note(esc(d.notes))) : ''
    ],
    textLines: [
      'Ref: ' + b.ref, 'Name: ' + (p.name || ''), 'Phone: ' + (p.phone || ''), 'Email: ' + (p.email || ''),
      ...bookingRows(b).filter((r) => r[1]).map((r) => (r[0] ? r[0] + ': ' : '  ') + r[1]),
      d.notes ? 'Notes: ' + d.notes : ''
    ]
  };
  return out(o, 'adminNewBooking', {
    ref: b.ref, name: p.name, email: p.email, phone: p.phone,
    service: b.service, date: niceDate(b.match_date), ground: b.ground,
    amount: inr(b.estimated_total || 0),
  });
};

exports.adminPaymentReceived = function (pay, b, p, video) {
  const o = {
    audience: 'admin',
    subject: 'Payment in — ' + inr(pay.amount) + ' · ' + (b ? b.ref + ' · ' + PURPOSE[pay.purpose] : 'video: ' + (video && video.title)),
    preheader: (p.name || '') + ' paid ' + inr(pay.amount),
    badge: ['Received', inr(pay.amount)],
    eyebrow: 'Razorpay',
    titleHtml: title('Payment received', (p.name || '') + ''),
    meta: niceDateTime(pay.paid_at),
    cta: b ? ['Open in admin', adminUrl(b.ref)] : null,
    sections: [section('01', 'Payment', rows([
      ['Customer', p.name], ['Phone', p.phone],
      ['For', b ? PURPOSE[pay.purpose] + ' · ' + b.ref : 'Video · ' + (video && video.title)],
      ['Razorpay payment', pay.razorpay_payment_id],
      b ? ['Booking status', b.status.replace(/_/g, ' ')] : null,
      ['Amount', inr(pay.amount)]
    ].filter(Boolean), true))],
    textLines: ['Amount: ' + inr(pay.amount), 'Customer: ' + (p.name || '') + ' ' + (p.phone || ''), 'Payment ID: ' + pay.razorpay_payment_id]
  };
  return out(o, 'adminPaymentReceived', {
    ref: b ? b.ref : '', name: p.name, phone: p.phone, amount: inr(pay.amount),
    purpose: b ? (PURPOSE[pay.purpose] || pay.purpose) : 'Video', payment_id: pay.razorpay_payment_id,
  });
};

exports.adminNewMessage = function (m) {
  const o = {
    audience: 'admin',
    subject: 'Website message — ' + (m.topic || 'General') + ' · ' + (m.name || ''),
    preheader: String(m.body || '').slice(0, 90),
    eyebrow: 'Contact form',
    titleHtml: title('New message', m.topic || ''),
    meta: niceDateTime(m.created_at),
    lead: note(esc(m.body).replace(/\n/g, '<br>')),
    sections: [section('01', 'From', rows([['Name', m.name], ['Email', m.email], ['Phone', m.phone]]))],
    textLines: ['From: ' + (m.name || '') + ' ' + (m.email || '') + ' ' + (m.phone || ''), '', m.body || '']
  };
  return out(o, 'adminNewMessage', {
    name: m.name, email: m.email, phone: m.phone, topic: m.topic || 'General', message: m.body || '',
  });
};

exports.renderWithOverride = renderWithOverride;
exports.buildSamplePreview = buildSamplePreview;
exports._internals = { esc, inr, niceDate, layout };
