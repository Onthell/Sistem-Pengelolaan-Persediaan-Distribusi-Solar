#!/usr/bin/env node
/**
 * Smoke test HTTP (read-only). Tidak menulis data.
 * Env:
 *   SMOKE_BASE_URL=http://localhost:3000
 *   SMOKE_USER=... (opsional)
 *   SMOKE_PASS=... (opsional)
 */
const base = (process.env.SMOKE_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');

async function req(path, opts = {}) {
  const res = await fetch(base + path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { res, text, json };
}

async function main() {
  const results = [];
  const check = (name, ok, detail='') => {
    results.push({ name, ok, detail });
    console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (detail ? ' - ' + detail : ''));
  };

  try {
    const h = await req('/api/health');
    check('GET /api/health 200', h.res.status === 200 && h.json?.status === 'ok', `status=${h.res.status}`);
  } catch (e) { check('GET /api/health 200', false, e.message); }

  try {
    const r = await req('/api/ready');
    check('GET /api/ready 200', r.res.status === 200 && r.json?.status === 'ready', `status=${r.res.status}`);
    check('x-request-id header present', !!r.res.headers.get('x-request-id'), r.res.headers.get('x-request-id') || '');
  } catch (e) { check('GET /api/ready 200', false, e.message); }

  try {
    const n = await req('/__smoke_not_found__', { method: 'POST', body: '{}' });
    check('404 returns JSON error', n.res.status === 404 && n.json?.error === 'NOT_FOUND', `status=${n.res.status}`);
    check('404 includes requestId', !!n.json?.requestId, n.json?.requestId || '');
  } catch (e) { check('404 returns JSON error', false, e.message); }

  const user = process.env.SMOKE_USER;
  const pass = process.env.SMOKE_PASS;
  if (user && pass) {
    try {
      const login = await req('/api/auth/login', { method:'POST', body: JSON.stringify({ username: user, password: pass }) });
      check('POST /api/auth/login', login.res.status === 200 && !!login.json?.token, `status=${login.res.status}`);
      if (login.json?.token) {
        const me = await req('/api/auth/me', { headers: { Authorization: 'Bearer ' + login.json.token } });
        check('GET /api/auth/me with token', me.res.status === 200 && !!me.json?.username, `status=${me.res.status}`);
      }
    } catch (e) { check('auth smoke', false, e.message); }
  } else {
    console.log('SKIP  auth smoke (set SMOKE_USER/SMOKE_PASS to enable)');
  }

  const failed = results.filter(r => !r.ok).length;
  console.log(`\nSmoke summary: ${results.length - failed}/${results.length} passed`);
  process.exitCode = failed ? 1 : 0; setTimeout(() => process.exit(process.exitCode), 50);
}

main().catch((e) => { console.error(e); process.exit(1); });
