import { json, getProfile, updateProfileSubscription } from '../_lib/supabase.js';

function hex(buf) {
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function verifySignature(request, env, dataId) {
  const secret = env.MP_WEBHOOK_SECRET;
  if (!secret) return true; // sem segredo configurado: o handler confirma consultando a API do MP
  const sigHeader = request.headers.get('x-signature') || '';
  const reqId = request.headers.get('x-request-id') || '';
  const parts = Object.fromEntries(sigHeader.split(',').map(p => p.trim().split('=').map(x => x.trim())));
  if (!parts.ts || !parts.v1) return false;
  const manifest = `id:${dataId};request-id:${reqId};ts:${parts.ts};`;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const expected = hex(await crypto.subtle.sign('HMAC', key, enc.encode(manifest)));
  if (expected.length !== parts.v1.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ parts.v1.charCodeAt(i);
  return diff === 0;
}

function extendPeriodISO(existingEnd, days) {
  const baseMs = existingEnd && new Date(existingEnd).getTime() > Date.now()
    ? new Date(existingEnd).getTime()
    : Date.now();
  return new Date(baseMs + days * 24 * 60 * 60 * 1000).toISOString();
}

export async function onRequest({ request, env }) {
  if (request.method !== 'POST' && request.method !== 'GET') return json({ error: 'Método não permitido.' }, 405);

  const mpToken = env.MP_ACCESS_TOKEN;
  if (!mpToken) return json({ error: 'MP_ACCESS_TOKEN ausente.' }, 500);

  try {
    const q = new URL(request.url).searchParams;
    let body = {};
    if (request.method === 'POST') {
      try { body = await request.json(); } catch (e) { body = {}; }
    }
    const topic = body.type || body.topic || q.get('type') || q.get('topic') || '';
    const dataId = (body.data && body.data.id) || q.get('data.id') || q.get('id') || '';

    if (!dataId) return json({ ok: true, ignored: 'no-data-id' });
    if (!(await verifySignature(request, env, dataId))) return json({ error: 'Assinatura de webhook inválida.' }, 401);

    const auth = { Authorization: `Bearer ${mpToken}` };

    if (topic === 'payment') {
      const r = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(dataId)}`, { headers: auth });
      if (!r.ok) return json({ ok: true, skipped: 'payment-not-found' });
      const pay = await r.json();
      const userId = pay.external_reference || (pay.metadata && pay.metadata.user_id);
      if (!userId) return json({ ok: true, skipped: 'no-user-ref' });

      if (pay.status === 'approved') {
        const cur = await getProfile(env, userId);
        if (cur && cur.mp_payment_id === String(pay.id) && cur.subscription_status === 'active') {
          return json({ ok: true, duplicate: true });
        }
        const days = Math.max(30, Math.min(400, Number((pay.metadata && pay.metadata.days) || 32)));
        const planName = (pay.metadata && pay.metadata.plan) || 'pro';
        await updateProfileSubscription(env, userId, {
          subscription_status: 'active',
          plan: planName,
          mp_payment_id: String(pay.id),
          current_period_end: extendPeriodISO(cur && cur.current_period_end, days)
        });
      } else if (['refunded', 'charged_back', 'cancelled'].includes(pay.status)) {
        await updateProfileSubscription(env, userId, { subscription_status: 'cancelled', mp_payment_id: String(pay.id) });
      }
      return json({ ok: true, handled: 'payment', status: pay.status });
    }

    if (topic === 'subscription_preapproval' || topic === 'preapproval') {
      const r = await fetch(`https://api.mercadopago.com/preapproval/${encodeURIComponent(dataId)}`, { headers: auth });
      if (!r.ok) return json({ ok: true, skipped: 'preapproval-not-found' });
      const sub = await r.json();
      const userId = sub.external_reference;
      if (!userId) return json({ ok: true, skipped: 'no-user-ref' });

      if (sub.status === 'authorized') {
        const cur = await getProfile(env, userId);
        await updateProfileSubscription(env, userId, {
          subscription_status: 'active',
          plan: 'pro_mensal_recorrente',
          mp_preapproval_id: String(sub.id),
          current_period_end: extendPeriodISO(cur && cur.current_period_end, 33)
        });
      } else if (['cancelled', 'paused'].includes(sub.status)) {
        await updateProfileSubscription(env, userId, { subscription_status: 'cancelled', mp_preapproval_id: String(sub.id) });
      }
      return json({ ok: true, handled: 'preapproval', status: sub.status });
    }

    return json({ ok: true, ignored: topic });
  } catch (e) {
    console.error('webhook-mercadopago error:', e);
    return json({ error: 'Erro ao processar webhook.' }, 500);
  }
}
