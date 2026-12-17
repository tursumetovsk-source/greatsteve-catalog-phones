import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import worker from '../cloudflare/worker.mjs';

const origin = 'https://greatsteve.kz';
const payload = {
  id: 'a2c3c979-2875-4edc-abcd-5e4d49e048d2',
  phone: '+77000000000',
  name: 'Тест',
  device: 'iPhone',
};
const submit = (env, ctx, fields = payload, from = origin) => worker.fetch(new Request(origin + '/api/contact', {
  method: 'POST',
  headers: { Origin: from, 'Content-Type': 'application/json' },
  body: JSON.stringify(fields),
}), env, ctx);

function outbox(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(readFileSync(new URL('../cloudflare/website-outbox.sql', import.meta.url), 'utf8'));
  db.exec(readFileSync(new URL('../cloudflare/whatsapp-click.sql', import.meta.url), 'utf8'));
  const env = {
    CRM_WEBSITE_SECRET: 'test-secret',
    WEBSITE_OUTBOX_KEY: btoa('x'.repeat(32)),
    WEBSITE_OUTBOX: { prepare: sql => ({
      run: async () => db.prepare(sql).run(),
      bind(...bindings) {
        const statement = db.prepare(sql);
        return {
          run: async () => statement.run(...bindings),
          first: async () => statement.get(...bindings) ?? null,
          all: async () => ({ results: statement.all(...bindings) }),
        };
      },
    }) },
  };
  const pending = [];
  const ctx = { waitUntil: promise => pending.push(promise) };
  return { db, env, ctx, settle: () => Promise.all(pending.splice(0)) };
}

test('website accepts during an outage, reschedules and keeps the ID when a CRM receipt is lost', async t => {
  const { db, env, ctx, settle } = outbox(t);
  const posted = [];
  const crm = new Set();
  let mode = 'unavailable';
  t.mock.method(globalThis, 'fetch', async (url, request) => {
    const entry = JSON.parse(request.body);
    posted.push(entry);
    assert.equal(url, 'https://chat.greatsteve.kz/webhooks/website');
    assert.equal(request.headers.Authorization, 'Bearer test-secret');
    assert.deepEqual(entry, {
      id: payload.id, contact: payload.phone, name: payload.name,
      body: 'Заявка на ремонт с сайта GreatSteve\nТелефон: +77000000000\nУстройство: iPhone',
    });
    if (mode === 'unavailable') return new Response(null, { status: 503 });
    const accepted = crm.has(entry.id) ? 0 : 1;
    crm.add(entry.id);
    if (mode === 'lost receipt') throw new Error('Connection closed after commit');
    return Response.json({ accepted });
  });
  const response = await submit(env, ctx);
  assert.equal(response.status, 202);
  assert.deepEqual(await response.json(), { ok: true });
  await settle();
  const get = () => db.prepare('SELECT payload, attempts FROM website_outbox WHERE id = ?').get(payload.id);
  const queued = get();
  assert.equal(queued.attempts, 1);
  assert.ok(!queued.payload.includes(payload.phone));
  assert.ok(!queued.payload.includes(payload.name));
  assert.equal(crm.size, 0);
  assert.equal((await submit(env, ctx)).status, 202);
  await settle();
  assert.equal(posted.length, 1);
  assert.equal(get().payload, queued.payload);

  mode = 'lost receipt';
  db.exec('UPDATE website_outbox SET retry_at = 0');
  await worker.scheduled({}, env);
  assert.equal(crm.size, 1);
  assert.equal(get().attempts, 2);
  mode = 'healthy';
  db.exec('UPDATE website_outbox SET retry_at = 0');
  await Promise.all([worker.scheduled({}, env), worker.scheduled({}, env)]);
  assert.equal(get(), undefined);
  assert.equal(crm.size, 1);
  assert.equal(posted.length, 3);
});

test('website submission validates the form before contacting CRM', async t => {
  const fetch = t.mock.method(globalThis, 'fetch');
  const { db, env, ctx } = outbox(t);
  assert.equal((await submit(env, ctx, { ...payload, phone: '123' })).status, 400);
  assert.equal((await submit(env, ctx, payload, 'https://example.com')).status, 403);
  assert.equal((await submit({}, ctx)).status, 503);
  assert.equal(db.prepare('SELECT count(*) AS total FROM website_outbox').get().total, 0);
  assert.equal(fetch.mock.callCount(), 0);
});
