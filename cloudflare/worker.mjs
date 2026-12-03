import routes from '../vercel.json' with { type: 'json' };

const retiredGalaxyZ = /^\/remont\/samsung-z-(?:flip-[3-6]|fold-[56])\/?$/;
const retiredGalaxyZPage = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, follow">
<title>Ремонт Galaxy Z больше недоступен | GreatSteve</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#f5f5f5;color:#111;font:16px/1.5 system-ui,-apple-system,sans-serif}
main{min-height:100vh;display:grid;place-items:center;padding:24px}
section{width:min(100%,640px);padding:clamp(24px,6vw,52px);border-radius:28px;background:#fff;text-align:center}
.brand{margin:0 0 20px;font-weight:750}
h1{margin:0 0 16px;font-size:clamp(26px,5vw,42px);line-height:1.15}
p{margin:0 0 28px;color:#525252}
.cta{display:inline-block;padding:13px 22px;border-radius:999px;background:#111;color:#fff;font-weight:650;text-decoration:none}
.cta:focus-visible{outline:3px solid #494949;outline-offset:4px}
</style>
</head>
<body>
<main>
<section>
<div class="brand">GreatSteve · Алматы</div>
<h1>Мы больше не принимаем Samsung Galaxy Z Flip и Fold в ремонт</h1>
<p>В каталоге есть актуальные услуги по ремонту других устройств.</p>
<a class="cta" href="/remont">Посмотреть, что мы ремонтируем</a>
</section>
</main>
</body>
</html>`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if ((request.method === 'GET' || request.method === 'HEAD') && retiredGalaxyZ.test(url.pathname)) {
      return new Response(request.method === 'HEAD' ? null : retiredGalaxyZPage, {
        status: 410,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }
    if (url.pathname === '/api/contact') {
      if (request.method !== 'POST') return new Response(null, { status: 405 });
      let body;
      try { body = await request.json(); }
      catch { return Response.json({ error: 'no text' }, { status: 400 }); }
      if (!body.text) return Response.json({ error: 'no text' }, { status: 400 });
      if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) {
        return Response.json({ ok: true, note: 'telegram not configured' });
      }
      const response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: body.text, parse_mode: 'Markdown' }),
      });
      return Response.json(await response.json());
    }
    for (const route of routes.routes) {
      if (route.headers?.Location && new RegExp(`^${route.src}$`).test(url.pathname)) {
        return Response.redirect(new URL(route.headers.Location, url), route.status);
      }
    }
    return env.ASSETS.fetch(request);
  },
};
