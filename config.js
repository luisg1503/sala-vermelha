/* Configuração pública do Médico Blindado — Guia de Ouro (sem segredos!)
 * No GitHub Pages, authEnabled fica false (tudo aberto + modo demonstração do login/PRO).
 * Na Vercel, o endpoint /api/config sobrescreve automaticamente com as variáveis de ambiente. */
window.SV_CONFIG = {
  authEnabled: false,
  supabaseUrl: '',
  supabaseAnonKey: '',
  planTitle: 'Médico Blindado PRO',
  planPriceBRL: 29.90,
  planSemiBRL: 149.90,
  planAnnualBRL: 239.90,
  planPeriodLabel: 'mês',
  paymentProvider: 'Mercado Pago (Pix e Cartão)',
  supportEmail: ''
};
