// POST /api/pay { ref, purpose: 'advance'|'full'|'balance' }  → start a booking payment
// POST /api/pay { videoId }                                  → start a paid-video purchase
// Returns what Razorpay Checkout needs. The amount is always worked out here, never taken from the browser.
const C = require('./_lib/core');
const { handler, getUser, db, httpError, readJson } = C;

module.exports = handler(['POST'], async (req) => {
  const me = await getUser(req);
  const body = await readJson(req);
  const D = db();
  const keys = C.razorpayKeys();
  let row, description;

  if (body.videoId) {
    const { data: v } = await D.from('videos').select('*').eq('id', body.videoId).maybeSingle();
    if (!v) throw httpError(404, 'not_found', 'Video not found.');
    const acc = await C.videoAccess(v, me.user.id);
    if (acc.access === 'full') throw httpError(409, 'already_unlocked', 'You already have this video.');
    if (acc.access !== 'locked' || acc.reason !== 'purchase') throw httpError(403, 'no_access', 'This video cannot be bought on your account.');
    row = { user_id: me.user.id, video_id: v.id, purpose: 'video', amount: v.price };
    description = 'Match video: ' + v.title;
  } else {
    const { data: b } = await D.from('bookings').select('*').eq('ref', String(body.ref || '')).eq('user_id', me.user.id).maybeSingle();
    if (!b) throw httpError(404, 'not_found', 'Booking not found on your account.');
    const options = C.payable(b);
    const purpose = Object.hasOwn(options,body.purpose) ? body.purpose : Object.keys(options)[0];
    if (!purpose || !options[purpose]) throw httpError(409, 'nothing_due', 'Nothing is due on this booking right now.');
    row = { user_id: me.user.id, booking_id: b.id, purpose, amount: options[purpose] };
    description = ({ advance: 'Advance', full: 'Full payment', balance: 'Balance' })[purpose] + ' · ' + b.ref;
  }
  if (!row.amount || row.amount < 1) throw httpError(409, 'nothing_due', 'Nothing is due right now.');

  const { data: pay, error } = await D.from('payments').insert(row).select('*').single();
  if (error) throw error;
  const order = await C.razorpayCreateOrder(pay.amount, pay.id, { payment: pay.id, purpose: pay.purpose, ref: body.ref || '', video: body.videoId || '' });
  if(!order.id || order.amount!==pay.amount*100 || order.currency!=='INR') throw httpError(502,'invalid_order');
  const linked=await D.from('payments').update({ razorpay_order_id: order.id }).eq('id', pay.id).select('id').single();
  if(linked.error) throw linked.error;

  return {
    key: keys.id, order_id: order.id, amount: order.amount, currency: 'INR',
    name: 'SportsAlgo', description,
    prefill: { name: me.profile.name || '', email: me.profile.email || '', contact: me.profile.phone || '' }
  };
});
