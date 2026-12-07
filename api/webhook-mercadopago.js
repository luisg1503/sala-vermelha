const crypto = require('crypto');
const { getProfile, updateProfileSubscription } = require('./_lib/supabase');

function verifySignature(req, dataId) {
  const secret = process.env.MP_WEBHOOK_SECRET;
  if (!secret) return true; // Se ainda não configurou segredo, valida via consulta direta à API MP
  const sigHeader = req.headers['x-signature'] || '';
  const reqId = req.headers['x-request-id'] || '';
  const parts = Object.fromEntries(
    String(sigHeader).split(',').map(p => p.trim().split('=').map(x => x.trim()))
  );
  if (!parts.ts || !parts.v1) return false;
  const manifest = `id:${dataId};request-id:${reqId};ts:${parts.ts};`;
  const expected = crypto.createHmac('sha256', secret).update(manifest).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1));
  } catch (e) {
    return false;
  }
}

function extendPeriodISO(existingEnd, days) {
  const baseMs = existingEnd && new Date(existingEnd).getTime() > Date.now()
    ? new Date(existingEnd).getTime()
    : Date.now();
  return new Date(baseMs + days * 24 * 60 * 60 * 1000).toISOString();
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ error: 'Método não permitido.' });
  }

  const mpToken = process.env.MP_ACCESS_TOKEN;
  if (!mpToken) {
    return res.status(500).json({ error: 'MP_ACCESS_TOKEN ausente.' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const topic = body.type || body.topic || req.query.type || req.query.topic || '';
    const dataId = (body.data && body.data.id) || req.query['data.id'] || req.query.id || '';

    if (!dataId) {
      return res.status(200).json({ ok: true, ignored: 'no-data-id' });
    }

    if (!verifySignature(req, dataId)) {
      return res.status(401).json({ error: 'Assinatura de webhook inválida.' });
    }

    // 1. Pagamento avulso / Pix / Cartão (Mensal, Semestral, Anual)
    if (topic === 'payment') {
      const r = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(dataId)}`, {
        headers: { Authorization: `Bearer ${mpToken}` }
      });
      if (!r.ok) return res.status(200).json({ ok: true, skipped: 'payment-not-found' });
      const pay = await r.json();
      const userId = pay.external_reference || (pay.metadata && pay.metadata.user_id);
      if (!userId) return res.status(200).json({ ok: true, skipped: 'no-user-ref' });

      if (pay.status === 'approved') {
        const cur = await getProfile(userId);
        // Evita duplicidade caso o Mercado Pago reenvie o mesmo webhook de pagamento
        if (cur && cur.mp_payment_id === String(pay.id) && cur.subscription_status === 'active') {
          return res.status(200).json({ ok: true, duplicate: true });
        }
        const days = Math.max(30, Math.min(400, Number((pay.metadata && pay.metadata.days) || 32)));
        const planName = (pay.metadata && pay.metadata.plan) || 'pro';
        await updateProfileSubscription(userId, {
          subscription_status: 'active',
          plan: planName,
          mp_payment_id: String(pay.id),
          current_period_end: extendPeriodISO(cur && cur.current_period_end, days)
        });
      } else if (['refunded', 'charged_back', 'cancelled'].includes(pay.status)) {
        await updateProfileSubscription(userId, {
          subscription_status: 'cancelled',
          mp_payment_id: String(pay.id)
        });
      }
      return res.status(200).json({ ok: true, handled: 'payment', status: pay.status });
    }

    // 2. Assinatura recorrente (Preapproval)
    if (topic === 'subscription_preapproval' || topic === 'preapproval') {
      const r = await fetch(`https://api.mercadopago.com/preapproval/${encodeURIComponent(dataId)}`, {
        headers: { Authorization: `Bearer ${mpToken}` }
      });
      if (!r.ok) return res.status(200).json({ ok: true, skipped: 'preapproval-not-found' });
      const sub = await r.json();
      const userId = sub.external_reference;
      if (!userId) return res.status(200).json({ ok: true, skipped: 'no-user-ref' });

      if (sub.status === 'authorized') {
        const cur = await getProfile(userId);
        await updateProfileSubscription(userId, {
          subscription_status: 'active',
          plan: 'pro_mensal_recorrente',
          mp_preapproval_id: String(sub.id),
          current_period_end: extendPeriodISO(cur && cur.current_period_end, 33)
        });
      } else if (['cancelled', 'paused'].includes(sub.status)) {
        await updateProfileSubscription(userId, {
          subscription_status: 'cancelled',
          mp_preapproval_id: String(sub.id)
        });
      }
      return res.status(200).json({ ok: true, handled: 'preapproval', status: sub.status });
    }

    return res.status(200).json({ ok: true, ignored: topic });
  } catch (e) {
    console.error('webhook-mercadopago error:', e);
    return res.status(500).json({ error: 'Erro ao processar webhook.' });
  }
};
