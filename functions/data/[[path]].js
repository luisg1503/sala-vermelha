// Equivalente aos rewrites do vercel.json: bloqueia o acesso direto aos JSONs PRO.
// Os demais arquivos de /data (core, free-pack, índices) continuam públicos.
const BLOCKED = new Set([
  'temas.json', 'aps.json',
  'casos-adulto.json', 'casos-idoso.json', 'casos-pediatria.json',
  'casos-gestante.json', 'casos-puerpera.json'
]);

export async function onRequest({ request, env, params }) {
  const name = Array.isArray(params.path) ? params.path.join('/') : String(params.path || '');
  if (BLOCKED.has(name)) {
    return new Response(JSON.stringify({ error: 'Acesso direto bloqueado. Use a interface autenticada.' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store' }
    });
  }
  return env.ASSETS.fetch(request);
}
