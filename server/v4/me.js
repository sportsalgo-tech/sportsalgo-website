// GET  /api/me  → the logged-in person's profile
// POST /api/me  { name, email, team, whatsapp_ok } → update it
const { handler, getUser, db, httpError, readJson } = require('./_lib/core');

const clean = (s, n) => String(s == null ? '' : s).trim().slice(0, n);

module.exports = handler(['GET', 'POST'], async (req) => {
  const me = await getUser(req);
  if (req.method === 'GET') return { profile: me.profile };
  const body = await readJson(req);
  const patch = {};
  if(body.phone!==undefined){
    const digits=String(body.phone).replace(/[ ()-]/g,'');
    patch.phone=/^\d{10}$/.test(digits)?'+91'+digits:digits;
    if(!/^\+[1-9]\d{7,14}$/.test(patch.phone)) throw httpError(400,'bad_phone','Enter a valid contact number with country code.');
  }
  if (body.name !== undefined) {
    patch.name = clean(body.name, 80);
    if(!patch.name) throw httpError(400,'bad_name','Please add your name.');
  }
  if (body.email !== undefined) {
    const e = clean(body.email, 120).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw httpError(400, 'bad_email', 'Please check the email address.');
    patch.email = e;
  }
  if (body.team !== undefined) patch.team = clean(body.team, 80);
  if (body.whatsapp_ok !== undefined) patch.whatsapp_ok = body.whatsapp_ok === true;
  if(!Object.keys(patch).length) throw httpError(400,'no_editable_fields');
  const { data, error } = await db().from('profiles').update(patch).eq('id', me.user.id).select('*').single();
  if (error) throw error;
  return { profile: data };
});
