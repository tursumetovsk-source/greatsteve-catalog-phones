const encoder = new TextEncoder();
const decoder = new TextDecoder();
const bytes = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));
const epoch = () => Math.floor(Date.now() / 1000);

function outboxKey(env) {
  return crypto.subtle.importKey('raw', bytes(env.WEBSITE_OUTBOX_KEY), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function enqueueWebsiteRequest(env, request) {
  const { id, ...details } = request;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await outboxKey(env);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(id) },
    key, encoder.encode(JSON.stringify(details)),
  );
  const payload = btoa(String.fromCharCode(...iv, ...new Uint8Array(ciphertext)));
  await env.WEBSITE_OUTBOX.prepare(
    'INSERT INTO website_outbox (id, payload) VALUES (?, ?) ON CONFLICT(id) DO NOTHING',
  ).bind(id, payload).run();
}

async function postWebsiteRequest(env, id, payload) {
  const encrypted = bytes(payload);
  const key = await outboxKey(env);
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: encrypted.subarray(0, 12), additionalData: encoder.encode(id) },
    key, encrypted.subarray(12),
  );
  const request = JSON.parse(decoder.decode(plaintext));
  const response = await fetch('https://chat.greatsteve.kz/webhooks/website', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.CRM_WEBSITE_SECRET, 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, ...request }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('CRM HTTP ' + response.status);
  const { accepted } = await response.json();
  if (accepted !== 0 && accepted !== 1) throw new Error('Invalid CRM receipt');
  return { request, accepted };
}

export async function deliverWebsiteRequest(env, id, notifyTelegram) {
  const now = epoch();
  const lease = now + 60;
  const row = await env.WEBSITE_OUTBOX.prepare(
    'UPDATE website_outbox SET retry_at = ? WHERE id = ? AND retry_at <= ? RETURNING payload, attempts',
  ).bind(lease, id, now).first();
  if (!row) return;

  let result;
  try {
    result = await postWebsiteRequest(env, id, row.payload);
    await env.WEBSITE_OUTBOX.prepare('DELETE FROM website_outbox WHERE id = ? AND retry_at = ?').bind(id, lease).run();
  } catch {
    const delay = Math.min(300, 60 * 2 ** Math.min(row.attempts, 3));
    await env.WEBSITE_OUTBOX.prepare(
      'UPDATE website_outbox SET attempts = attempts + 1, retry_at = ? WHERE id = ? AND retry_at = ?',
    ).bind(epoch() + delay, id, lease).run();
    console.warn('Website request delivery deferred');
    return;
  }
  if (result.accepted === 1) await notifyTelegram(result.request);
}

export async function deliverPendingWebsiteRequests(env, notifyTelegram) {
  const { results } = await env.WEBSITE_OUTBOX.prepare(
    'SELECT id FROM website_outbox WHERE retry_at <= ? ORDER BY retry_at, id LIMIT 5',
  ).bind(epoch()).all();
  await Promise.all(results.map(({ id }) => deliverWebsiteRequest(env, id, notifyTelegram)));
}
