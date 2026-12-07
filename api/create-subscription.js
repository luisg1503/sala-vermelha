const { getUserFromRequest } = require('./_lib/supabase');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido.' });
  }

  const mpToken = process.env.MP_ACCESS_TOKEN;
  if (!mpToken) {
    return res.status(500).json({ error: 'Mercado Pago ainda não configurado (MP_ACCESS_TOKEN ausente).' });
  }

  try {
    const user = await getUserFromRequest(req);
    if (!user) {
      return res.status(401).json({ error: 'Faça login antes de iniciar a assinatura.' });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const mode = String(body.mode || 'subscription');
    const monthlyPrice = Number(process.env.PLAN_PRICE_BRL || 29.90);
    const semiPrice = Number(process.env.PLAN_SEMI_BRL || 149.90);
    const annualPrice = Number(process.env.PLAN_ANNUAL_BRL || 239.90);
    const planTitle = process.env.PLAN_TITLE || 'Médico Blindado PRO';
    const appUrl = (process.env.APP_URL || `https://${req.headers.host}`).replace(/\/+$/, '');

    if (mode === 'subscription' || mode === 'monthly_rec') {
      // Assinatura recorrente mensal no cartão via Mercado Pago Preapproval
      const mpRes = await fetch('https://api.mercadopago.com/preapproval', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${mpToken}`
        },
        body: JSON.stringify({
          reason: `${planTitle} — Assinatura Mensal`,
          external_reference: user.id,
          payer_email: user.email,
          auto_recurring: {
            frequency: 1,
            frequency_type: 'months',
            transaction_amount: monthlyPrice,
            currency_id: 'BRL'
          },
          back_url: `${appUrl}/?pagamento=sucesso`,
          status: 'pending'
        })
      });

      const mpData = await mpRes.json();
      if (!mpRes.ok || !mpData.init_point) {
        console.error('MP preapproval error:', mpData);
        return res.status(502).json({
          error: mpData.message || 'Não foi possível criar a assinatura no Mercado Pago.'
        });
      }
      return res.status(200).json({ checkoutUrl: mpData.init_point, id: mpData.id, mode: 'monthly_rec' });
    }

    // Planos via Checkout Pro (Pix instantâneo, cartão parcelado, boleto)
    const plans = {
      pix30: { id: 'pro-30d', title: `${planTitle} — Mensal (30 dias)`, price: monthlyPrice, days: 32, plan: 'pro_mensal' },
      monthly_pix: { id: 'pro-30d', title: `${planTitle} — Mensal (30 dias)`, price: monthlyPrice, days: 32, plan: 'pro_mensal' },
      semestral: { id: 'pro-180d', title: `${planTitle} — Semestral (6 meses)`, price: semiPrice, days: 185, plan: 'pro_semestral' },
      anual: { id: 'pro-365d', title: `${planTitle} — Anual (12 meses)`, price: annualPrice, days: 368, plan: 'pro_anual' }
    };
    const chosen = plans[mode] || plans.pix30;

    const prefRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mpToken}`
      },
      body: JSON.stringify({
        items: [
          {
            id: chosen.id,
            title: chosen.title,
            quantity: 1,
            unit_price: chosen.price,
            currency_id: 'BRL'
          }
        ],
        payer: { email: user.email },
        external_reference: user.id,
        metadata: { user_id: user.id, plan: chosen.plan, days: chosen.days },
        notification_url: `${appUrl}/api/webhook-mercadopago`,
        back_urls: {
          success: `${appUrl}/?pagamento=sucesso`,
          pending: `${appUrl}/?pagamento=pendente`,
          failure: `${appUrl}/?pagamento=erro`
        },
        auto_return: 'approved'
      })
    });

    const prefData = await prefRes.json();
    if (!prefRes.ok || !prefData.init_point) {
      console.error('MP preference error:', prefData);
      return res.status(502).json({
        error: prefData.message || 'Não foi possível gerar o link de pagamento no Mercado Pago.'
      });
    }
    return res.status(200).json({ checkoutUrl: prefData.init_point, id: prefData.id, mode: chosen.plan });
  } catch (e) {
    console.error('create-subscription error:', e);
    return res.status(500).json({ error: 'Erro interno ao gerar checkout.' });
  }
};
