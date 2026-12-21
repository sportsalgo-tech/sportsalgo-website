// POST /api/redeem { code } → join an event with an organiser's access code
const { handler, getUser, db, httpError, readJson, sendEmail, emails } = require('./_lib/core');

const MESSAGES = {
  invalid_code: 'That code is not valid. Check it with the organiser.',
  expired_code: 'That code has expired. Ask the organiser for a new one.',
  code_used_up: 'That code has already been used the maximum number of times.'
};

module.exports = handler(['POST'], async (req) => {
  const me = await getUser(req);
  const { code } = await readJson(req);
  const c = String(code || '').trim().toUpperCase();
  if (!/^[A-Z0-9-]{4,40}$/.test(c)) throw httpError(400, 'invalid_code', MESSAGES.invalid_code);
  const D = db();
  const { data: eventId, error } = await D.rpc('redeem_code', { p_code: c, p_user: me.user.id });
  if (error) {
    const key = Object.keys(MESSAGES).find((k) => String(error.message || '').indexOf(k) !== -1);
    if (key) throw httpError(400, key, MESSAGES[key]);
    throw error;
  }
  const [{ data: event }, { count }] = await Promise.all([
    D.from('events').select('*').eq('id', eventId).single(),
    D.from('videos').select('id', { count: 'exact', head: true }).eq('event_id', eventId).eq('published', true)
  ]);
  if (me.profile.email) await sendEmail(me.profile.email, emails.codeRedeemed(event, count || 0));
  return { event: { id: event.id, name: event.name, organiser: event.organiser }, videos: count || 0 };
});
