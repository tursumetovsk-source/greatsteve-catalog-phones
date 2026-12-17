import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { websiteChat } from '../cloudflare/website-chat.mjs';

const url = new URL('https://greatsteve.kz/api/chat');
const catalog = JSON.parse(readFileSync(new URL('../dist/api/chat-catalog.json', import.meta.url), 'utf8'));
const ask = (env, questions, path = '/', origin = url.origin) => websiteChat(new Request(url, {
  method: 'POST', headers: { Origin: origin }, body: JSON.stringify({ questions, path }),
}), env, url);
const env = {
  ASSETS: { fetch: async () => Response.json(catalog) },
  WEBSITE_CHAT_LIMIT: { limit: async () => ({ success: true }) },
  WEBSITE_OUTBOX: { prepare: () => ({ bind: () => ({ first: async () => null }) }) },
};

test('chat reads the price for the precise model and understands follow-ups without the model repeated', async () => {
  const calls = [
    { questions: ['Айфон 15 про макс', 'Сколько стоит замена аккумулятора?'], slug: 'iphone-15-pro-max', part: 'аккумулятор' },
    { questions: ['Экран сынған, қанша тұрады?'], path: '/remont/iphone-13', slug: 'iphone-13', part: 'экран' },
  ];
  for (const { questions, path, slug, part } of calls) {
    const result = await (await ask(env, questions, path)).json();
    const expected = catalog.find(item => item.slug === slug).repairs.find(item => item.name.toLowerCase().includes(part)).price;
    assert.equal(result.link, '/remont/' + slug);
    assert.ok(result.text.includes(expected.replace(/^от /, '').replace(/\s*₸$/, '')));
  }
});

test('unpublished repair prices and customer-supplied parts are sent to a manager', async () => {
  for (const question of ['Заменить экран iPhone 18 Pro', 'Замена экрана на iPhone 8']) {
    const result = await (await ask(env, [question])).json();
    assert.equal(result.handoff, true);
    assert.ok(!result.text.includes('₸'));
  }
});

test('chat displays only verified company Telegram links and keeps repair-part questions out of phone stock', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async (endpoint, options) => {
    assert.equal(endpoint, 'https://chat.greatsteve.kz/webhooks/website-stock');
    assert.equal(options.headers.Authorization, 'Bearer site-secret');
    assert.equal(options.redirect, 'manual');
    return Response.json({ status: 'available', offers: [
      { model: 'iPhone 17 Pro', memory_gb: 256, cash_price_kzt: 420000, post_url: 'https://t.me/kzgreatsteve/2797',
        kaspi_installment: { monthly_kzt: 44000, months: 12 } },
      { model: 'iPhone 17 Pro', memory_gb: 256, cash_price_kzt: 435000, post_url: 'https://t.me/kzgreatsteve/2800' },
      { model: 'Other', memory_gb: 256, cash_price_kzt: 1, post_url: 'https://example.com/fake' },
    ] });
  });
  const connected = { ...env, CRM_WEBSITE_SECRET: 'site-secret' };
  const result = await (await ask(connected, ['Есть iPhone 17 Pro 256 ГБ?', 'А сколько в рассрочку через Каспи?'])).json();
  assert.equal(result.offers.length, 2);
  assert.match(result.offers[0].title, /420\s000 ₸/);
  assert.equal(result.offers[0].href, 'https://t.me/kzgreatsteve/2797');
  assert.match(result.offers[0].installment, /Kaspi · 44\s000 ₸\/мес\. × 12 мес\./);
  assert.equal(result.offers[1].installment, undefined);
  const part = await (await ask(connected, ['Есть ли аккумулятор для iPhone 17 Pro?'])).json();
  assert.equal(part.handoff, true);
  assert.equal(fetch.mock.callCount(), 1);
});

test('AI can classify a question but cannot supply prices or publish its text', async () => {
  const ai = {
    ...env,
    WEBSITE_OUTBOX: { prepare: () => ({ bind: () => ({ first: async () => ({ calls: 1 }) }) }) },
    AI: { run: async (_model, request) => {
      assert.ok(!request.messages[1].content.includes('+77001234567'));
      return { response: { intent: ['address'], lang: 'ru', service: '', text: '10 ₸' } };
    } },
  };
  const result = await (await ask(ai, ['Утром уже можно заехать к вам? +77001234567'])).json();
  assert.ok(result.text.includes('75/1'));
  assert.ok(!result.text.includes('10 ₸'));
  assert.equal((await ask(ai, ['test'], '/', 'https://example.com')).status, 403);
});
