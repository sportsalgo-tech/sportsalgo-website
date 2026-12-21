// POST /api/pay-verify { razorpay_order_id, razorpay_payment_id, razorpay_signature }
// Called by the browser right after Razorpay Checkout succeeds. The webhook does the same job
// in case the visitor closes the tab first; whichever arrives first wins, the other is a no-op.
const C = require('./_lib/core');
const { handler, getUser, db, httpError, readJson } = C;

module.exports = handler(['POST'], async (req) => {
  const me = await getUser(req);
  const b = await readJson(req);
  if (!C.verifyCheckoutSignature(b.razorpay_order_id, b.razorpay_payment_id, b.razorpay_signature)) {
    throw httpError(400, 'bad_signature', 'We could not verify this payment. If money left your account, WhatsApp us your payment ID.');
  }
  const { data: pay } = await db().from('payments').select('user_id').eq('razorpay_order_id', b.razorpay_order_id).maybeSingle();
  if (!pay || pay.user_id !== me.user.id) throw httpError(404, 'not_found', 'Payment not found.');
  const r = await C.markPaid(b.razorpay_order_id, b.razorpay_payment_id);
  return { ok: true, status: r.booking ? r.booking.status : null };
});
