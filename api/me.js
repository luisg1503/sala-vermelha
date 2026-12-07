const { getUserFromRequest, getProfile, isActivePro } = require('./_lib/supabase');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const user = await getUserFromRequest(req);
    if (!user) return res.status(401).json({ error: 'Não autenticado.' });
    const profile = await getProfile(user.id);
    return res.status(200).json({
      user: { id: user.id, email: user.email },
      profile,
      isPro: isActivePro(profile)
    });
  } catch (e) {
    return res.status(500).json({ error: 'Erro ao consultar conta.' });
  }
};
