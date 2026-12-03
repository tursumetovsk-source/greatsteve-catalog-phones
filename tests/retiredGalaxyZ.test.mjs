import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import worker from '../cloudflare/worker.mjs';

const origin = 'https://greatsteve.kz';
const models = ['flip-3', 'flip-4', 'flip-5', 'flip-6', 'fold-5', 'fold-6'];

test('all six retired pages use an HTTP 410 and link visitors to current repairs', async () => {
  const env = { ASSETS: { fetch: () => assert.fail('retired routes should not reach static assets') } };
  const config = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
  assert.ok(config.assets.run_worker_first.includes('/remont/samsung-z-*'));
  for (const model of models) {
    for (const suffix of ['', '/?source=old-link']) {
      const url = origin + '/remont/samsung-z-' + model + suffix;
      const response = await worker.fetch(new Request(url), env);
      assert.equal(response.status, 410, url);
      assert.equal(response.headers.get('content-type'), 'text/html; charset=utf-8');
      assert.equal(response.headers.has('location'), false);
      const html = await response.text();
      assert.match(html, /Мы больше не принимаем Samsung Galaxy Z Flip и Fold в ремонт/);
      assert.match(html, /<a[^>]*href="\/remont">Посмотреть, что мы ремонтируем/);
      const head = await worker.fetch(new Request(url, { method: 'HEAD' }), env);
      assert.equal(head.status, 410);
      assert.equal(await head.text(), '');
    }
  }
});

test('catalog, other Samsung paths, and legacy redirect retain existing behavior', async () => {
  const env = { ASSETS: { fetch: (request) => new Response(new URL(request.url).pathname) } };
  for (const path of ['/remont', '/remont/samsung-s24', '/remont/samsung-z-flip-7', '/remont/samsung-z-fold-6/details']) {
    const response = await worker.fetch(new Request(origin + path), env);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), path);
  }
  const redirect = await worker.fetch(new Request(origin + '/uslugi'), env);
  assert.equal(redirect.status, 301);
  assert.equal(redirect.headers.get('location'), origin + '/remont');
});
