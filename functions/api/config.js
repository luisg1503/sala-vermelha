import { json, isAuthConfigured } from '../_lib/supabase.js';

export async function onRequest({ env }) {
  const configured = isAuthConfigured(env);
  return json({
    authEnabled: configured && env.ENABLE_PAYWALL !== 'false',
    supabaseUrl: configured ? env.SUPABASE_URL : '',
    supabaseAnonKey: configured ? env.SUPABASE_ANON_KEY : '',
    planTitle: env.PLAN_TITLE || 'Médico Blindado PRO',
    planPriceBRL: Number(env.PLAN_PRICE_BRL || 29.90),
    planSemiBRL: Number(env.PLAN_SEMI_BRL || 149.90),
    planAnnualBRL: Number(env.PLAN_ANNUAL_BRL || 239.90),
    planPeriodLabel: 'mês',
    paymentProvider: 'Mercado Pago (Pix e Cartão)'
  });
}
