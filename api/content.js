const fs = require('fs');
const path = require('path');
const { isAuthConfigured, getUserFromRequest, getProfile, isActivePro } = require('./_lib/supabase');

const DATA_DIR = path.join(process.cwd(), 'data');
const cache = {};

function readData(filename) {
  if (!cache[filename]) {
    const raw = fs.readFileSync(path.join(DATA_DIR, filename), 'utf8');
    cache[filename] = JSON.parse(raw);
  }
  return cache[filename];
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');

  if (req.query.blocked === '1') {
    return res.status(403).json({ error: 'Acesso direto bloqueado. Use a interface autenticada.' });
  }

  try {
    const paywallOn = isAuthConfigured() && process.env.ENABLE_PAYWALL !== 'false';
    let pro = !paywallOn;

    if (paywallOn) {
      const user = await getUserFromRequest(req);
      if (user) {
        const profile = await getProfile(user.id);
        pro = isActivePro(profile);
      }
    }

    const type = String(req.query.type || '');

    if (type === 'temas') {
      const temas = readData('temas.json');
      return res.status(200).json({
        isPro: pro,
        temas: pro ? temas : temas.filter(t => t.free)
      });
    }

    if (type === 'aps') {
      const aps = readData('aps.json');
      return res.status(200).json({
        isPro: pro,
        aps: pro
          ? aps
          : aps.map(a => (a.free ? a : {
              id: a.id,
              cat: a.cat,
              catLabel: a.catLabel,
              free: false,
              titulo: a.titulo,
              resumo: a.resumo
            }))
      });
    }

    if (type === 'caso') {
      const id = String(req.query.id || '');
      if (!id) return res.status(400).json({ error: 'Parâmetro id obrigatório.' });
      const idx = readData('casos-index.json');
      const meta = idx.find(c => c.id === id);
      if (!meta) return res.status(404).json({ error: 'Caso não encontrado.' });
      if (!meta.free && !pro) {
        return res.status(403).json({ error: 'Conteúdo exclusivo do plano Médico Blindado PRO.' });
      }
      const groupCases = readData(`casos-${meta.grupo}.json`);
      const full = groupCases.find(c => c.id === id);
      if (!full) return res.status(404).json({ error: 'Caso não encontrado.' });
      return res.status(200).json({ isPro: pro, caso: full });
    }

    return res.status(400).json({ error: 'Tipo inválido.' });
  } catch (e) {
    console.error('content api error:', e);
    return res.status(500).json({ error: 'Erro interno ao carregar conteúdo.' });
  }
};
