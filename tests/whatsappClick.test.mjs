import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { whatsappClick } from '../cloudflare/whatsapp-click.mjs';

test('site click requires the site origin, forwards only analytics fields and allows ten requests per address', async t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(readFileSync(new URL('../cloudflare/whatsapp-click.sql', import.meta.url), 'utf8'));
  const env = {
    CRM_WEBSITE_SECRET: 'fixture-website-key',
    WEBSITE_OUTBOX: {
      prepare: sql => ({ bind: key => ({ run: () => ({ meta: db.prepare(sql).run({ 1: key }) }) }) }),
    },
  };
  const crm = t.mock.method(globalThis, 'fetch', async () => Response.json({ accepted: 1 }));
  const url = new URL('https://greatsteve.kz/api/whatsapp-click');
  const payload = { visitor: 'fixture-visitor', page: '/go', placement: 'go_repair', source: 'google', campaign: '' };
  const click = (origin = url.origin, address = '192.0.2.4') => whatsappClick(new Request(url, {
    method: 'POST',
    headers: { Origin: origin, 'CF-Connecting-IP': address, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, phone: '+77770000000', address }),
  }), env, url);

  assert.equal((await click('https://example.test')).status, 403);
  const results = await Promise.all(Array.from({ length: 12 }, () => click()));
  assert.equal(results.filter(response => response.status === 200).length, 10);
  assert.equal(results.filter(response => response.status === 429).length, 2);
  assert.equal((await click(url.origin, '192.0.2.5')).status, 200);
  assert.equal(crm.mock.callCount(), 11);

  const [target, request] = crm.mock.calls[0].arguments;
  assert.equal(target, 'https://chat.greatsteve.kz/webhooks/site-click');
  assert.equal(request.headers.Authorization, 'Bearer fixture-website-key');
  assert.equal(request.redirect, 'manual');
  assert.deepEqual(JSON.parse(request.body), payload);
  const [bucket] = db.prepare('SELECT address_key FROM whatsapp_click_limits').all();
  assert.match(bucket.address_key, /^[a-f0-9]{64}$/);
  assert.equal(bucket.address_key.includes('192.0.2.4'), false);
  db.exec('UPDATE whatsapp_click_limits SET at = 0');
  assert.equal((await click()).status, 200);
});
