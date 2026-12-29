// A small stand-in for supabase-js used by the tests: same query-builder calls, run against a real
// local Postgres that has supabase/schema.sql loaded. Covers only what the /api code uses.
const { PGlite } = require('@electric-sql/pglite');

function splitTop(s) {
  const out = []; let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
const q = (id) => '"' + id.replace(/"/g, '') + '"';
const fkFor = (rel) => (rel === 'profiles' ? 'user_id' : rel.replace(/s$/, '') + '_id');

class Builder {
  constructor(pool, table) {
    Object.assign(this, { pool, table, op: 'select', cols: '*', where: [], params: [], orderBy: [], lim: null, one: null, count: null, head: false, payload: null, returning: false });
  }
  select(cols, opts) {
    if (this.op === 'select') { this.cols = cols || '*'; if (opts) { this.count = opts.count || null; this.head = !!opts.head; } }
    else { this.returning = true; this.cols = cols || '*'; }
    return this;
  }
  insert(v) { this.op = 'insert'; this.payload = Array.isArray(v) ? v : [v]; return this; }
  upsert(v) { this.op = 'upsert'; this.payload = Array.isArray(v) ? v : [v]; return this; }
  update(v) { this.op = 'update'; this.payload = v; return this; }
  _p(v) { this.params.push(v); return '$' + this.params.length; }
  eq(c, v) { this.where.push(q(c) + ' = ' + this._p(v)); return this; }
  neq(c, v) { this.where.push('(' + q(c) + ' is distinct from ' + this._p(v) + ')'); return this; }
  gte(c, v) { this.where.push(q(c) + ' >= ' + this._p(v)); return this; }
  in(c, arr) { this.where.push(q(c) + ' = any(' + this._p(arr) + ')'); return this; }
  is(c, v) { if (v === null) this.where.push(q(c) + ' is null'); else throw new Error('is() unsupported'); return this; }
  not(c, op, v) { if (op === 'is' && v === null) this.where.push(q(c) + ' is not null'); else throw new Error('not() unsupported'); return this; }
  order(c, o) { this.orderBy.push(q(c) + (o && o.ascending === false ? ' desc' : ' asc')); return this; }
  limit(n) { this.lim = n; return this; }
  single() { this.one = 'single'; return this; }
  maybeSingle() { this.one = 'maybe'; return this; }

  _cols(alias) {
    return splitTop(this.cols).map((c) => {
      const m = c.match(/^(\w+)\((.*)\)$/);
      if (!m) return c === '*' ? alias + '.*' : alias + '.' + q(c);
      const rel = m[1], inner = splitTop(m[2]).map((x) => (x === '*' ? 'r.*' : 'r.' + q(x))).join(', ');
      return `(select row_to_json(x) from (select ${inner} from public.${q(rel)} r where r.id = ${alias}.${q(fkFor(rel))}) x) as ${q(rel)}`;
    }).join(', ');
  }
  async run() {
    const t = 'public.' + q(this.table), W = this.where.length ? ' where ' + this.where.join(' and ') : '';
    let sql;
    if (this.op === 'select') {
      if (this.head) sql = `select count(*)::int as n from ${t} m${W}`;
      else sql = `select ${this._cols('m')} from ${t} m${W}` + (this.orderBy.length ? ' order by ' + this.orderBy.join(', ') : '') + (this.lim ? ' limit ' + this.lim : '');
    } else if (this.op === 'insert' || this.op === 'upsert') {
      const keys = Object.keys(this.payload[0]);
      const vals = this.payload.map((row) => '(' + keys.map((k) => this._p(row[k] !== null && typeof row[k] === 'object' && !Array.isArray(row[k]) ? JSON.stringify(row[k]) : row[k])).join(', ') + ')').join(', ');
      sql = `insert into ${t} (${keys.map(q).join(', ')}) values ${vals}` + (this.op === 'upsert' ? ' on conflict do nothing' : '') + ' returning *';
    } else if (this.op === 'update') {
      const sets = Object.keys(this.payload).map((k) => q(k) + ' = ' + this._p(this.payload[k] !== null && typeof this.payload[k] === 'object' ? JSON.stringify(this.payload[k]) : this.payload[k]));
      // filters were registered before update params in some call orders; rebuild with fresh numbering
      sql = `update ${t} set ${sets.join(', ')}${W} returning *`;
    }
    try {
      const r = await this.pool.query(sql, this.params);
      if (this.head) return { data: null, error: null, count: r.rows[0].n };
      let data = r.rows.map(fix);
      if (this.one) {
        if (data.length === 0) return this.one === 'maybe' ? { data: null, error: null } : { data: null, error: { code: 'PGRST116', message: 'no rows' } };
        data = data[0];
      }
      return { data, error: null, count: this.count ? r.rows.length : null };
    } catch (e) {
      return { data: null, error: { code: e.code, message: e.message } };
    }
  }
  then(res, rej) { return this.run().then(res, rej); }
}
function fix(row) {
  for (const k of Object.keys(row)) {
    const v = row[k];
    if (v instanceof Date) row[k] = k === 'match_date' ? v.toISOString().slice(0,10) : v.toISOString();
    else if (typeof v === 'string' && /^\d+\.\d+$/.test(v) && k === 'hours') row[k] = Number(v);
  }
  if (row.match_date instanceof Date) row.match_date = row.match_date.toISOString().slice(0, 10);
  return row;
}

module.exports = function fakeSupabase(connectionString, tokens) {
  const pool = new PGlite();
  return {
    pool,
    from: (t) => new Builder(pool, t),
    async rpc(fn, args) {
      const keys = Object.keys(args);
      const callExpr = `public.${q(fn)}(${keys.map((k, i) => q(k) + ' => $' + (i + 1)).join(', ')})`;
      try {
        if (fn === 'claim_due_notification_events') {
          const r = await pool.query(`select * from ${callExpr}`, keys.map((k) => args[k]));
          return { data: r.rows.map(fix), error: null };
        }
        const r = await pool.query(`select ${callExpr} as v`, keys.map((k) => args[k]));
        return { data: r.rows[0].v, error: null };
      } catch (e) { return { data: null, error: { code: e.code, message: e.message } }; }
    },
    auth: {
      async getUser(jwt) {
        const u = tokens[jwt];
        return u ? { data: { user: u }, error: null } : { data: { user: null }, error: { message: 'invalid' } };
      }
    }
  };
};

