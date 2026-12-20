// Razorpay → POST /api/razorpay-webhook  (Dashboard → Webhooks; events: order.paid, payment.failed)
const C = require('./_lib/core');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return C.send(res, 405, { error: 'method_not_allowed' });
  try {
    const raw = await C.readRaw(req);
    if (!C.verifyWebhookSignature(raw, req.headers['x-razorpay-signature'])) return C.send(res, 400, { error: 'bad_signature' });
    const evt = JSON.parse(raw);
    const p = evt.payload || {};
    if (evt.event === 'order.paid' || evt.event === 'payment.captured') {
      const orderId = (p.order && p.order.entity && p.order.entity.id) || (p.payment && p.payment.entity && p.payment.entity.order_id);
      const paymentId = p.payment && p.payment.entity && p.payment.entity.id;
      if (orderId && paymentId) await C.markPaid(orderId, paymentId);
    } else if (evt.event === 'payment.failed') {
      const orderId = p.payment && p.payment.entity && p.payment.entity.order_id;
      if (orderId) { const result=await C.db().from('payments').update({ status: 'failed' }).eq('razorpay_order_id', orderId).eq('status', 'created'); if(result.error) throw result.error; }
    }
    return C.send(res, 200, { ok: true });
  } catch (e) {
    console.error('Payment event requires retry or reconciliation');
    return C.send(res, 500, { error: 'server_error' }); // Razorpay retries
  }
};
