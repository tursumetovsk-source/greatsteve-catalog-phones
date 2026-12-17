const origins = new Set(['https://greatsteve.kz', 'https://www.greatsteve.kz']);
const sources = new Set(['instagram', 'ig', 'tiktok', 'threads', 'youtube', '2gis', 'google', 'yandex',
  'chatgpt', 'gemini', 'referral', 'direct', 'other']);

export async function whatsappClick(request, env, url) {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  if (!origins.has(url.origin) || request.headers.get('Origin') !== url.origin) {
    return new Response(null, { status: 403 });
  }
  const address = request.headers.get('CF-Connecting-IP');
  if (!address || !env.CRM_WEBSITE_SECRET || !env.WEBSITE_OUTBOX) return new Response(null, { status: 503 });

  try {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', encoder.encode(env.CRM_WEBSITE_SECRET),
      { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const digest = await crypto.subtle.sign('HMAC', key, encoder.encode('whatsapp-click:' + address));
    const addressKey = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    // The count and insert run as one write on D1, including concurrent requests from different locations.
    const { meta } = await env.WEBSITE_OUTBOX.prepare(`
      INSERT INTO whatsapp_click_limits (address_key, at)
      SELECT ?1, unixepoch('subsec') * 1000
      WHERE (SELECT count(*) FROM whatsapp_click_limits
        WHERE address_key = ?1 AND at > unixepoch('subsec') * 1000 - 60000) < 10
    `).bind(addressKey).run();
    if (meta.changes !== 1) return new Response(null, { status: 429 });
  } catch {
    return new Response(null, { status: 503 });
  }

  let data;
  try { data = await request.json(); }
  catch { return new Response(null, { status: 400 }); }
  const { visitor, page, placement, source, campaign } = data ?? {};
  if (typeof visitor !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(visitor)
      || typeof page !== 'string' || !/^\/(?!\/)[A-Za-z0-9_/%.-]{0,199}$/.test(page)
      || typeof placement !== 'string' || !/^[A-Za-z0-9_-]{1,60}$/.test(placement)
      || !sources.has(source) || typeof campaign !== 'string' || !/^(?:[A-Za-z][A-Za-z0-9_-]{0,63})?$/.test(campaign)) {
    return new Response(null, { status: 400 });
  }

  try {
    const crm = await fetch('https://chat.greatsteve.kz/webhooks/site-click', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.CRM_WEBSITE_SECRET, 'Content-Type': 'application/json' },
      body: JSON.stringify({ visitor, page, placement, source, campaign }),
      signal: AbortSignal.timeout(5000),
      redirect: 'manual',
    });
    if (crm.status === 200) return Response.json({ accepted: 1 });
    console.warn('WhatsApp click CRM status:', crm.status);
  } catch (error) {
    console.warn('WhatsApp click CRM connection failed:', error.name);
  }
  return new Response(null, { status: 502 });
}
