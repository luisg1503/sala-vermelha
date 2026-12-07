/* =====================================================================
 * Médico Blindado — Guia de Ouro
 * Autenticação (Supabase) + Planos PRO (Mercado Pago: Pix, Cartão, Recorrente)
 * Funciona em modo real (Vercel + Supabase) e modo preview (GitHub Pages)
 * ===================================================================== */
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = v => Number(v || 29.9).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  const state = {
    cfg: Object.assign({}, window.SV_CONFIG || {}),
    sb: null,
    session: null,
    user: null,
    profile: null,
    demoLocked: false,
    selectedPlan: 'anual',
    ready: false,
    onChange: null
  };

  function isPro() {
    if (!state.cfg.authEnabled) return !state.demoLocked;
    if (!state.profile) return false;
    if (state.profile.subscription_status !== 'active') return false;
    if (state.profile.current_period_end) {
      return new Date(state.profile.current_period_end).getTime() > Date.now();
    }
    return true;
  }

  function isGatingActive() {
    return !!(state.cfg.authEnabled || state.demoLocked);
  }

  function canAccessItem(item) {
    if (!isGatingActive()) return true;
    if (item && item.free) return true;
    return isPro();
  }

  function getAccessToken() {
    return state.session && state.session.access_token ? state.session.access_token : '';
  }

  function getPlans() {
    const m = Number(state.cfg.planPriceBRL || 29.90);
    const s = Number(state.cfg.planSemiBRL || 149.90);
    const a = Number(state.cfg.planAnnualBRL || 239.90);
    const saveSemi = Math.max(0, Math.round((1 - s / (m * 6)) * 100));
    const saveAnnual = Math.max(0, Math.round((1 - a / (m * 12)) * 100));
    return [
      {
        key: 'mensal',
        name: 'Mensal',
        price: m,
        sub: '/mês · cancele quando quiser',
        badge: '',
        modes: [
          { id: 'monthly_rec', label: 'Assinar no Cartão (' + brl(m) + '/mês)', primary: true },
          { id: 'monthly_pix', label: 'Pagar 30 dias no Pix (' + brl(m) + ')', primary: false }
        ]
      },
      {
        key: 'semestral',
        name: 'Semestral (6 meses)',
        price: s,
        sub: brl(s / 6) + '/mês · Pix ou Cartão em até 6x',
        badge: saveSemi > 0 ? 'Economize ' + saveSemi + '%' : '',
        modes: [
          { id: 'semestral', label: 'Assinar Semestral — Pix ou Cartão (' + brl(s) + ')', primary: true }
        ]
      },
      {
        key: 'anual',
        name: 'Anual (12 meses)',
        price: a,
        sub: brl(a / 12) + '/mês · Pix ou Cartão em até 12x',
        badge: saveAnnual > 0 ? 'Mais vantajoso · -' + saveAnnual + '%' : 'Mais vantajoso',
        modes: [
          { id: 'anual', label: 'Assinar Anual — Pix ou Cartão (' + brl(a) + ')', primary: true }
        ]
      }
    ];
  }

  async function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (window.supabase && window.supabase.createClient) return resolve();
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('Falha ao carregar SDK de autenticação.'));
      document.head.appendChild(s);
    });
  }

  async function fetchRuntimeConfig() {
    try {
      const r = await fetch('/api/config', { cache: 'no-store' });
      if (r.ok) {
        const remote = await r.json();
        if (remote && typeof remote === 'object') {
          state.cfg = Object.assign(state.cfg, remote);
        }
      }
    } catch (e) {}
  }

  async function refreshProfile() {
    if (!state.cfg.authEnabled || !state.session) {
      state.profile = null;
      return null;
    }
    try {
      const r = await fetch('/api/me', {
        headers: { Authorization: 'Bearer ' + state.session.access_token },
        cache: 'no-store'
      });
      if (r.ok) {
        const data = await r.json();
        state.profile = data.profile || null;
      }
    } catch (e) {}
    return state.profile;
  }

  function notify() {
    updateHeaderBtn();
    if (typeof state.onChange === 'function') state.onChange();
  }

  function updateHeaderBtn() {
    const btn = document.getElementById('authBtn');
    if (!btn) return;
    if (state.cfg.authEnabled && state.user) {
      if (isPro()) {
        btn.innerHTML = '★ Conta PRO';
        btn.classList.add('is-pro');
      } else {
        btn.innerHTML = '👤 Conta · Grátis';
        btn.classList.remove('is-pro');
      }
    } else if (!state.cfg.authEnabled && state.demoLocked) {
      btn.innerHTML = '🔒 Simulação Grátis';
      btn.classList.remove('is-pro');
    } else {
      btn.innerHTML = '👤 Entrar / PRO';
      btn.classList.remove('is-pro');
    }
  }

  function ensureModal() {
    let m = document.getElementById('svAuthModal');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'svAuthModal';
    m.className = 'sv-modal-backdrop';
    m.hidden = true;
    m.innerHTML = `<div class="sv-modal" role="dialog" aria-modal="true" aria-labelledby="svAuthTitle">
      <div class="sv-modal-head">
        <h2 id="svAuthTitle" style="margin:0">Conta e Assinatura</h2>
        <button type="button" class="sv-close" id="svAuthClose" aria-label="Fechar">✕</button>
      </div>
      <div id="svAuthBody"></div>
    </div>`;
    document.body.appendChild(m);
    m.addEventListener('click', e => { if (e.target === m) closeModal(); });
    m.querySelector('#svAuthClose').onclick = closeModal;
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !m.hidden) closeModal(); });
    return m;
  }

  function closeModal() {
    const m = document.getElementById('svAuthModal');
    if (m) m.hidden = true;
  }

  function openModal(initialTab, reasonText) {
    const m = ensureModal();
    const tab = initialTab || (state.user ? 'conta' : (reasonText ? 'pro' : 'entrar'));
    m.hidden = false;
    renderModal(tab, reasonText || '');
  }

  function setMsg(el, text, kind) {
    if (!el) return;
    el.hidden = !text;
    el.textContent = text || '';
    el.className = 'sv-msg ' + (kind || '');
  }

  async function startCheckout(mode, msgEl) {
    if (!state.cfg.authEnabled) {
      return setMsg(msgEl, 'Ative as chaves da Vercel + Supabase + Mercado Pago (SETUP_MONETIZACAO.md) para abrir o checkout real.', 'err');
    }
    if (!state.user || !state.session) {
      return openModal('cadastro', 'Crie sua conta grátis em segundos para vincular sua assinatura PRO.');
    }
    setMsg(msgEl, 'Gerando link de pagamento seguro no Mercado Pago…', '');
    try {
      const r = await fetch('/api/create-subscription', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + state.session.access_token
        },
        body: JSON.stringify({ mode })
      });
      const data = await r.json();
      if (!r.ok || !data.checkoutUrl) {
        return setMsg(msgEl, data.error || 'Erro ao iniciar pagamento. Tente novamente.', 'err');
      }
      location.href = data.checkoutUrl;
    } catch (e) {
      setMsg(msgEl, 'Erro de conexão ao gerar pagamento.', 'err');
    }
  }

  function planSelectorHTML(enabled) {
    const plans = getPlans();
    const cur = plans.find(p => p.key === state.selectedPlan) || plans[2];
    const pro = enabled && isPro();
    return `
      <div class="sv-plan-cards" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr));gap:10px;margin:10px 0 14px">
        ${plans.map(p => `
          <button type="button" class="sv-plan${p.key === cur.key ? ' pro' : ''}" data-pick-plan="${p.key}" style="cursor:pointer;text-align:left;padding:12px 14px">
            ${p.badge ? `<span class="tag r" style="font-size:11px;margin-bottom:4px">${esc(p.badge)}</span>` : ''}
            <div style="font-weight:700;font-size:15px">${esc(p.name)}</div>
            <div class="sv-price" style="font-size:24px;margin:4px 0 2px">${esc(brl(p.price))}</div>
            <div style="font-size:12.5px;color:var(--mute)">${esc(p.sub)}</div>
          </button>
        `).join('')}
      </div>
      <div class="sv-plan-grid">
        <div class="sv-plan">
          <h3>Grátis</h3>
          <ul>
            <li>10 casos clínicos completos (2 por grupo)</li>
            <li>10 fichas de prescrição e fluxos</li>
            <li>Calculadoras BIC, Pediatria e 9 Escores</li>
            <li>Áreas Amarela/Verde/Azul + Prontuário</li>
          </ul>
        </div>
        <div class="sv-plan pro">
          <span class="tag r">Acesso completo</span>
          <h3>${esc(state.cfg.planTitle || 'Médico Blindado PRO')}</h3>
          <ul>
            <li><b>1.000 casos clínicos</b> (200 por grupo: Adulto, Idoso, Pediatria, Gestante e Puérpera)</li>
            <li><b>195 fichas e fluxos</b> com cálculo de doses por peso</li>
            <li><b>37 protocolos completos</b> de Atenção Primária (UBS)</li>
            <li>Liberação automática via <b>${esc(state.cfg.paymentProvider || 'Mercado Pago')}</b></li>
          </ul>
        </div>
      </div>
      <div class="sv-msg" id="svAuthMsg" hidden></div>
      ${pro
        ? `<div class="sv-msg ok">Sua assinatura PRO já está ativa!</div>`
        : `<div class="sv-pay-actions">
            ${cur.modes.map(m => `<button type="button" class="btn${m.primary ? '' : ' sec'}" data-checkout="${m.id}" ${!enabled ? 'disabled' : ''}>${esc(m.label)}</button>`).join('')}
          </div>
          ${enabled && !state.user ? `<p style="font-size:14px;color:var(--mute);margin:8px 0 0">Você precisa <a href="#" id="svNeedLogin">entrar ou criar uma conta grátis</a> antes de finalizar o pagamento.</p>` : ''}`
      }
    `;
  }

  function renderModal(tab, reasonText) {
    const body = document.getElementById('svAuthBody');
    const title = document.getElementById('svAuthTitle');
    if (!body) return;

    const priceStr = brl(state.cfg.planPriceBRL || 29.9);
    const period = state.cfg.planPeriodLabel || 'mês';
    const enabled = !!state.cfg.authEnabled;

    const tabs = state.user
      ? [['conta', 'Minha conta'], ['pro', 'Planos PRO']]
      : [['entrar', 'Entrar'], ['cadastro', 'Criar conta'], ['pro', 'Planos PRO']];

    if (tab === 'pro') title.textContent = state.cfg.planTitle || 'Médico Blindado PRO';
    else if (tab === 'cadastro') title.textContent = 'Criar conta gratuita';
    else if (tab === 'conta') title.textContent = 'Minha conta';
    else title.textContent = 'Entrar na sua conta';

    const tabsHTML = `<div class="sv-tabs">${tabs.map(([k, l]) =>
      `<button type="button" data-atab="${k}" aria-pressed="${tab === k}">${l}</button>`
    ).join('')}</div>`;

    const reasonHTML = reasonText
      ? `<div class="notice-bar" style="margin-bottom:12px">${esc(reasonText)}</div>`
      : '';

    const demoBanner = !enabled ? `<div class="sv-demo-box">
      <b>Modo demonstração (hospedagem estática)</b>
      <p style="margin:4px 0 8px">Para ativar contas reais e pagamentos por Pix/Cartão no Mercado Pago, publique na Vercel + Supabase seguindo <code>SETUP_MONETIZACAO.md</code>.</p>
      <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-weight:600">
        <input type="checkbox" id="svDemoLock" ${state.demoLocked ? 'checked' : ''}>
        Simular visão de usuário Grátis (bloqueia casos/fichas/UBS PRO para teste)
      </label>
    </div>` : '';

    let content = '';
    if (tab === 'entrar') {
      content = `${reasonHTML}${demoBanner}
      <form id="svLoginForm" class="sv-form">
        <label>E-mail<input type="email" id="svEmail" required autocomplete="email" placeholder="seu@email.com"></label>
        <label>Senha<input type="password" id="svPass" required autocomplete="current-password" placeholder="••••••••"></label>
        <div class="sv-msg" id="svAuthMsg" hidden></div>
        <button type="submit" class="btn" ${!enabled ? 'disabled' : ''}>Entrar</button>
        <button type="button" class="btn sec" id="svForgotBtn" ${!enabled ? 'disabled' : ''}>Esqueci minha senha</button>
      </form>`;
    } else if (tab === 'cadastro') {
      content = `${reasonHTML}${demoBanner}
      <form id="svSignUpForm" class="sv-form">
        <label>Nome completo<input type="text" id="svName" required autocomplete="name" placeholder="Dr(a). Seu Nome"></label>
        <label>E-mail<input type="email" id="svEmail" required autocomplete="email" placeholder="seu@email.com"></label>
        <label>Senha (mínimo 6 caracteres)<input type="password" id="svPass" required minlength="6" autocomplete="new-password" placeholder="Crie uma senha"></label>
        <div class="sv-msg" id="svAuthMsg" hidden></div>
        <button type="submit" class="btn" ${!enabled ? 'disabled' : ''}>Criar conta grátis</button>
      </form>`;
    } else if (tab === 'conta') {
      const pro = isPro();
      const validUntil = state.profile && state.profile.current_period_end
        ? new Date(state.profile.current_period_end).toLocaleDateString('pt-BR')
        : '—';
      const planLabel = (state.profile && state.profile.plan) || (pro ? 'pro' : 'free');
      content = `${reasonHTML}
      <div class="sv-acct-card">
        <div><b>Nome:</b> ${esc((state.profile && state.profile.full_name) || state.user?.user_metadata?.full_name || '—')}</div>
        <div><b>E-mail:</b> ${esc(state.user?.email || '—')}</div>
        <div><b>Status:</b> <span class="tag" style="${pro ? 'background:var(--okbg);color:var(--ok)' : ''}">${pro ? 'PRO Ativo ★' : 'Gratuito'}</span></div>
        <div><b>Plano:</b> ${esc(planLabel)}</div>
        ${pro ? `<div><b>Válido até:</b> ${esc(validUntil)}</div>` : ''}
      </div>
      <div class="sv-msg" id="svAuthMsg" hidden></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
        ${!pro ? `<button type="button" class="btn" id="svGoProBtn">Assinar PRO (a partir de ${esc(priceStr)}/${esc(period)})</button>` : `<button type="button" class="btn sec" id="svGoProBtn">Renovar / Estender período</button>`}
        <button type="button" class="btn sec" id="svRefreshSub">Atualizar status</button>
        <button type="button" class="btn sec" id="svLogoutBtn">Sair</button>
      </div>`;
    } else if (tab === 'pro') {
      content = `${reasonHTML}${demoBanner}${planSelectorHTML(enabled)}`;
    }

    body.innerHTML = tabsHTML + content;

    body.querySelectorAll('[data-atab]').forEach(b => {
      b.onclick = () => renderModal(b.dataset.atab, '');
    });
    body.querySelectorAll('[data-pick-plan]').forEach(b => {
      b.onclick = () => { state.selectedPlan = b.dataset.pickPlan; renderModal('pro', reasonText); };
    });

    const demoCb = body.querySelector('#svDemoLock');
    if (demoCb) {
      demoCb.onchange = () => {
        state.demoLocked = demoCb.checked;
        notify();
      };
    }

    const msgEl = body.querySelector('#svAuthMsg');

    body.querySelectorAll('[data-checkout]').forEach(b => {
      b.onclick = () => startCheckout(b.dataset.checkout, msgEl);
    });

    const loginForm = body.querySelector('#svLoginForm');
    if (loginForm) {
      loginForm.onsubmit = async e => {
        e.preventDefault();
        if (!state.sb) return;
        setMsg(msgEl, 'Entrando…', '');
        const email = body.querySelector('#svEmail').value.trim();
        const password = body.querySelector('#svPass').value;
        const { data, error } = await state.sb.auth.signInWithPassword({ email, password });
        if (error) return setMsg(msgEl, error.message || 'E-mail ou senha inválidos.', 'err');
        state.session = data.session;
        state.user = data.user;
        await refreshProfile();
        notify();
        closeModal();
      };
    }

    const forgotBtn = body.querySelector('#svForgotBtn');
    if (forgotBtn) {
      forgotBtn.onclick = async () => {
        if (!state.sb) return;
        const email = (body.querySelector('#svEmail')?.value || '').trim();
        if (!email) return setMsg(msgEl, 'Digite seu e-mail acima para receber o link de redefinição.', 'err');
        setMsg(msgEl, 'Enviando link…', '');
        const { error } = await state.sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
        if (error) return setMsg(msgEl, error.message, 'err');
        setMsg(msgEl, 'Enviamos um link de recuperação para ' + email + '.', 'ok');
      };
    }

    const signUpForm = body.querySelector('#svSignUpForm');
    if (signUpForm) {
      signUpForm.onsubmit = async e => {
        e.preventDefault();
        if (!state.sb) return;
        setMsg(msgEl, 'Criando conta…', '');
        const full_name = body.querySelector('#svName').value.trim();
        const email = body.querySelector('#svEmail').value.trim();
        const password = body.querySelector('#svPass').value;
        const { data, error } = await state.sb.auth.signUp({
          email,
          password,
          options: { data: { full_name } }
        });
        if (error) return setMsg(msgEl, error.message || 'Não foi possível criar a conta.', 'err');
        if (data.session) {
          state.session = data.session;
          state.user = data.user;
          await refreshProfile();
          notify();
          renderModal('conta', 'Conta criada com sucesso!');
        } else {
          setMsg(msgEl, 'Conta criada! Confira seu e-mail para confirmar o cadastro e depois faça login.', 'ok');
        }
      };
    }

    const goProBtn = body.querySelector('#svGoProBtn');
    if (goProBtn) goProBtn.onclick = () => renderModal('pro', '');

    const needLogin = body.querySelector('#svNeedLogin');
    if (needLogin) needLogin.onclick = e => { e.preventDefault(); renderModal('cadastro', 'Crie sua conta grátis em segundos para vincular sua assinatura PRO.'); };

    const refreshBtn = body.querySelector('#svRefreshSub');
    if (refreshBtn) {
      refreshBtn.onclick = async () => {
        setMsg(msgEl, 'Verificando status…', '');
        await refreshProfile();
        notify();
        renderModal('conta', isPro() ? 'Assinatura PRO confirmada!' : 'Assinatura ainda consta como gratuita.');
      };
    }

    const logoutBtn = body.querySelector('#svLogoutBtn');
    if (logoutBtn) {
      logoutBtn.onclick = async () => {
        if (state.sb) await state.sb.auth.signOut();
        state.session = null;
        state.user = null;
        state.profile = null;
        notify();
        closeModal();
      };
    }
  }

  function showPaymentReturnBanner() {
    const p = new URLSearchParams(location.search).get('pagamento');
    if (!p) return;
    const msgs = {
      sucesso: 'Pagamento recebido! Assim que o Mercado Pago confirmar (segundos no Pix/Cartão), seu acesso PRO será liberado automaticamente.',
      pendente: 'Pagamento pendente de confirmação. Assim que compensar, seu acesso PRO será ativado automaticamente.',
      erro: 'O pagamento não foi concluído. Você pode tentar novamente quando quiser.'
    };
    if (msgs[p]) {
      setTimeout(() => {
        openModal(state.user ? 'conta' : 'pro', msgs[p]);
      }, 300);
      try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
    }
  }

  async function init(onChange) {
    state.onChange = onChange;
    await fetchRuntimeConfig();
    if (state.cfg.authEnabled && state.cfg.supabaseUrl && state.cfg.supabaseAnonKey) {
      try {
        await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js');
        state.sb = window.supabase.createClient(state.cfg.supabaseUrl, state.cfg.supabaseAnonKey);
        const { data } = await state.sb.auth.getSession();
        state.session = data.session || null;
        state.user = data.session ? data.session.user : null;
        if (state.session) await refreshProfile();
        state.sb.auth.onAuthStateChange(async (_ev, sess) => {
          state.session = sess || null;
          state.user = sess ? sess.user : null;
          await refreshProfile();
          notify();
        });
      } catch (e) {
        console.warn('Auth init warning:', e);
      }
    }
    state.ready = true;
    updateHeaderBtn();
    const btn = document.getElementById('authBtn');
    if (btn) btn.onclick = () => openModal();
    showPaymentReturnBanner();
    return state;
  }

  window.SVAuth = {
    init,
    openModal,
    closeModal,
    isPro,
    isGatingActive,
    canAccessItem,
    getAccessToken,
    refreshProfile,
    getPlans,
    startCheckout,
    get config() { return state.cfg; },
    get user() { return state.user; }
  };
})();
