// POST /api/contact { topic, name, email, phone, message, website } → save + email SportsAlgo. No login needed.
const { handler, getUser, db, httpError, readJson, sendEmail, adminInbox, emails } = require('./_lib/core');
const s = (v, n) => String(v == null ? '' : v).trim().slice(0, n);

module.exports = handler(['POST'], async (req) => {
  const b = await readJson(req);
  if (b.website) return { ok: true };                     // honeypot field: bots fill it, people never see it
  const m = { topic: s(b.topic, 80), name: s(b.name, 80), email: s(b.email, 120), phone: s(b.phone, 30), body: s(b.message, 4000) };
  if (!m.name || !m.body) throw httpError(400, 'missing', 'Please add your name and a message.');
  if (!m.email && !m.phone) throw httpError(400, 'missing_contact', 'Please add an email or phone number so we can reply.');
  if(m.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.email)) throw httpError(400,'bad_email','Check your email.');
  if(m.phone && !/^\+?[1-9]\d{7,14}$/.test(m.phone.replace(/[ ()-]/g,''))) throw httpError(400,'bad_phone','Check your phone number.');
  const me = await getUser(req, { required: false }).catch(() => null);
  m.user_id = me ? me.user.id : null;
  const { data, error } = await db().from('messages').insert(m).select('*').single();
  if (error) throw error;
  await sendEmail(adminInbox(), emails.adminNewMessage(data));
  return { ok: true };
});
