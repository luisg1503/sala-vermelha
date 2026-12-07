const { isAuthConfigured } = require('./_lib/supabase');

module.exports = function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const configured = isAuthConfigured();
  res.status(200).json({
    authEnabled: configured && process.env.ENABLE_PAYWALL !== 'false',
    supabaseUrl: configured ? process.env.SUPABASE_URL : '',
    supabaseAnonKey: configured ? process.env.SUPABASE_ANON_KEY : '',
    planTitle: process.env.PLAN_TITLE || 'Médico Blindado PRO',
    planPriceBRL: Number(process.env.PLAN_PRICE_BRL || 29.90),
    planSemiBRL: Number(process.env.PLAN_SEMI_BRL || 149.90),
    planAnnualBRL: Number(process.env.PLAN_ANNUAL_BRL || 239.90),
    planPeriodLabel: 'mês',
    paymentProvider: 'Mercado Pago (Pix e Cartão)'
  });
};
