import { json, getUserFromRequest } from '../_lib/supabase.js';

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);

  const mpToken = env.MP_ACCESS_TOKEN;
  if (!mpToken) return json({ error: 'Mercado Pago ainda não configurado (MP_ACCESS_TOKEN ausente).' }, 500);

  try {
    const user = await getUserFromRequest(request, env);
    if (!user) return json({ error: 'Faça login antes de iniciar a assinatura.' }, 401);

    let body = {};
    try { body = await request.json(); } catch (e) { body = {}; }
    const mode = String(body.mode || 'subscription');
    const monthlyPrice = Number(env.PLAN_PRICE_BRL || 29.90);
    const semiPrice = Number(env.PLAN_SEMI_BRL || 149.90);
    const annualPrice = Number(env.PLAN_ANNUAL_BRL || 239.90);
    const planTitle = env.PLAN_TITLE || 'Médico Blindado PRO';
    const appUrl = (env.APP_URL || new URL(request.url).origin).replace(/\/+$/, '');
    const mpHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${mpToken}` };

    if (mode === 'subscription' || mode === 'monthly_rec') {
      const mpRes = await fetch('https://api.mercadopago.com/preapproval', {
        method: 'POST',
        headers: mpHeaders,
        body: JSON.stringify({
          reason: `${planTitle} — Assinatura Mensal`,
          external_reference: user.id,
          payer_email: user.email,
          auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: monthlyPrice, currency_id: 'BRL' },
          back_url: `${appUrl}/sala-vermelha/?pagamento=sucesso`,
          status: 'pending'
        })
      });
      const mpData = await mpRes.json();
      if (!mpRes.ok || !mpData.init_point) {
        console.error('MP preapproval error:', mpData);
        return json({ error: mpData.message || 'Não foi possível criar a assinatura no Mercado Pago.' }, 502);
      }
      return json({ checkoutUrl: mpData.init_point, id: mpData.id, mode: 'monthly_rec' });
    }

    const plans = {
      pix30: { id: 'pro-30d', title: `${planTitle} — Mensal (30 dias)`, price: monthlyPrice, days: 32, plan: 'pro_mensal' },
      monthly_pix: { id: 'pro-30d', title: `${planTitle} — Mensal (30 dias)`, price: monthlyPrice, days: 32, plan: 'pro_mensal' },
      semestral: { id: 'pro-180d', title: `${planTitle} — Semestral (6 meses)`, price: semiPrice, days: 185, plan: 'pro_semestral' },
      anual: { id: 'pro-365d', title: `${planTitle} — Anual (12 meses)`, price: annualPrice, days: 368, plan: 'pro_anual' }
    };
    const chosen = plans[mode] || plans.pix30;

    const prefRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: mpHeaders,
      body: JSON.stringify({
        items: [{ id: chosen.id, title: chosen.title, quantity: 1, unit_price: chosen.price, currency_id: 'BRL' }],
        payer: { email: user.email },
        external_reference: user.id,
        metadata: { user_id: user.id, plan: chosen.plan, days: chosen.days },
        notification_url: `${appUrl}/api/webhook-mercadopago`,
        back_urls: {
          success: `${appUrl}/sala-vermelha/?pagamento=sucesso`,
          pending: `${appUrl}/sala-vermelha/?pagamento=pendente`,
          failure: `${appUrl}/sala-vermelha/?pagamento=erro`
        },
        auto_return: 'approved'
      })
    });
    const prefData = await prefRes.json();
    if (!prefRes.ok || !prefData.init_point) {
      console.error('MP preference error:', prefData);
      return json({ error: prefData.message || 'Não foi possível gerar o link de pagamento no Mercado Pago.' }, 502);
    }
    return json({ checkoutUrl: prefData.init_point, id: prefData.id, mode: chosen.plan });
  } catch (e) {
    console.error('create-subscription error:', e);
    return json({ error: 'Erro interno ao gerar checkout.' }, 500);
  }
}
