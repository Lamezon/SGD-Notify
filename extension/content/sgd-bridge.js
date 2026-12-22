(() => {
  if (globalThis.__sgdMonitorBridgeLoaded) return;
  globalThis.__sgdMonitorBridgeLoaded = true;

  const FRAME_ID = '__sgd_monitor_hidden_frame';
  const TOAST_HOST_ID = '__sgd_monitor_toast_host';
  const FAB_HOST_ID = '__sgd_monitor_fab_host';
  const MAX_VISIBLE_TOASTS = 3;

  let rules = null;
  let rulesPromise = null;
  let toastStackEl = null;
  let toastTimers = new Map();
  let dndExpiryTimer = null;

  async function ensureRules() {
    if (rules) return rules;
    if (!rulesPromise) {
      rulesPromise = import(chrome.runtime.getURL('lib/constants.js')).then((mod) => {
        rules = mod;
        return mod;
      });
    }
    return await rulesPromise;
  }

  function scheduleDndExpiryRefresh() {
    if (dndExpiryTimer) {
      clearTimeout(dndExpiryTimer);
      dndExpiryTimer = null;
    }
    const until = Number(uiState.settings?.dndUntil || 0);
    const remainingMs = until - Date.now();
    if (remainingMs > 0) {
      // Cap at 24h for setTimeout safety
      const waitMs = Math.min(remainingMs + 250, 24 * 60 * 60 * 1000);
      dndExpiryTimer = setTimeout(() => {
        dndExpiryTimer = null;
        renderToasts();
        renderFabWidget();
      }, waitMs);
    }
  }

  let uiState = {
    open: false,
    drawerFilter: 'all', // 'all' | 'novos' | 'minhas' | 'unassigned'
    drawerSearch: '',
    alerts: [],
    visibleToasts: [],
    unreadCount: 0,
    status: null,
    loggedUser: null,
    availableOptions: null,
    settings: {
      mostrarBotaoFlutuante: true,
      mostrarToastsLaterais: true,
      toastAutoCloseSec: 0,
      tema: 'auto',
      dndUntil: 0,
    },
    isChecking: false,
  };
  let fabRefs = null;

  // ==================== HIDDEN IFRAME NAVIGATION ====================

  function getOrCreateFrame(initialSrc = null) {
    let frame = document.getElementById(FRAME_ID);
    if (frame) return frame;

    frame = document.createElement('iframe');
    frame.id = FRAME_ID;
    frame.name = FRAME_ID;
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    Object.assign(frame.style, {
      display: 'none',
      width: '0px',
      height: '0px',
      border: '0',
    });
    if (initialSrc) {
      frame.src = initialSrc;
    }
    (document.body || document.documentElement).appendChild(frame);
    return frame;
  }

  function removeFrame() {
    const frame = document.getElementById(FRAME_ID);
    if (frame) frame.remove();
  }

  function waitForFrameLoad(frame, triggerFn, timeoutMs = 25_000) {
    return new Promise((resolve, reject) => {
      let settled = false;

      const cleanup = () => {
        frame.removeEventListener('load', onLoad);
        frame.removeEventListener('error', onError);
        clearTimeout(timer);
      };

      const onError = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('Erro ao carregar página interna do SGD.'));
      };

      const onLoad = () => {
        if (settled) return;
        try {
          const href = frame.contentWindow?.location?.href || '';
          if (!href || href === 'about:blank') return;

          const doc = frame.contentDocument;
          const html = doc?.documentElement?.outerHTML || '';
          settled = true;
          cleanup();
          resolve({
            ok: true,
            status: 200,
            url: href,
            html,
          });
        } catch {
          settled = true;
          cleanup();
          reject(
            new Error(
              'O SGD redirecionou para outra origem (provavelmente tela de login). Faça login na aba do SGD.'
            )
          );
        }
      };

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(
          new Error(`Tempo esgotado (${Math.round(timeoutMs / 1000)}s) aguardando o SGD responder.`)
        );
      }, timeoutMs);

      frame.addEventListener('load', onLoad);
      frame.addEventListener('error', onError);

      try {
        triggerFn();
      } catch (err) {
        if (!settled) {
          settled = true;
          cleanup();
          reject(err);
        }
      }
    });
  }

  async function navigateGet(url, timeoutMs) {
    removeFrame();
    const frame = document.createElement('iframe');
    frame.id = FRAME_ID;
    frame.name = FRAME_ID;
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    Object.assign(frame.style, {
      display: 'none',
      width: '0px',
      height: '0px',
      border: '0',
    });
    return await waitForFrameLoad(
      frame,
      () => {
        frame.src = url;
        (document.body || document.documentElement).appendChild(frame);
      },
      timeoutMs
    );
  }

  async function navigatePost(url, entries, timeoutMs) {
    const frame = getOrCreateFrame();
    const doc = frame.contentDocument;
    if (!doc || !doc.body) {
      throw new Error('Iframe interno do SGD não está pronto para enviar o formulário.');
    }

    const form = doc.createElement('form');
    form.method = 'POST';
    form.action = url;
    form.enctype = 'application/x-www-form-urlencoded';
    form.style.display = 'none';

    for (const [name, value] of entries || []) {
      const input = doc.createElement('input');
      input.type = 'hidden';
      input.name = String(name);
      input.value = String(value ?? '');
      form.appendChild(input);
    }

    doc.body.appendChild(form);

    return await waitForFrameLoad(
      frame,
      () => {
        HTMLFormElement.prototype.submit.call(form);
      },
      timeoutMs
    );
  }

  // ==================== SHARED HELPERS ====================

  function resolveLoggedUser() {
    if (uiState.loggedUser?.nome) return uiState.loggedUser;
    const nonAll = (uiState.availableOptions?.responsavel || []).filter(
      (r) => String(r.value) !== '0' && r.label
    );
    if (nonAll.length === 1) {
      return { id: String(nonAll[0].value), nome: nonAll[0].label };
    }
    return null;
  }

  function isDarkTheme() {
    const tema = uiState.settings?.tema || 'auto';
    if (tema === 'dark') return true;
    if (tema === 'light') return false;
    return Boolean(globalThis.matchMedia?.('(prefers-color-scheme: dark)')?.matches);
  }

  function isDndActive() {
    return Number(uiState.settings?.dndUntil || 0) > Date.now();
  }

  function formatModTime(ms) {
    if (!ms) return '—';
    const d = new Date(ms);
    const now = new Date();
    const sameDay =
      d.getDate() === now.getDate() &&
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear();

    const hm = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    if (sameDay) return `Hoje ${hm}`;
    const dm = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    return `${dm} ${hm}`;
  }

  async function openSscUrl(url) {
    if (!url) return;
    try {
      await chrome.runtime.sendMessage({ type: 'OPEN_URL', url });
    } catch {
      window.open(url, '_blank', 'noopener');
    }
  }

  // ==================== RIGHT-SIDE TOAST POPUP (MAX 3) ====================

  function clearToastTimers() {
    for (const timer of toastTimers.values()) {
      clearTimeout(timer);
    }
    toastTimers.clear();
  }

  function ensureToastStack() {
    if (toastStackEl && document.getElementById(TOAST_HOST_ID)) {
      toastStackEl.classList.toggle('dark', isDarkTheme());
      return toastStackEl;
    }

    let host = document.getElementById(TOAST_HOST_ID);
    if (!host) {
      host = document.createElement('div');
      host.id = TOAST_HOST_ID;
      host.style.setProperty('position', 'fixed', 'important');
      host.style.setProperty('top', '66px', 'important');
      host.style.setProperty('right', '18px', 'important');
      host.style.setProperty('z-index', '2147483647', 'important');
      host.style.setProperty('display', 'block', 'important');
      host.style.setProperty('pointer-events', 'none', 'important');
      (document.body || document.documentElement).appendChild(host);
    }

    const shadow = host.shadowRoot || host.attachShadow({ mode: 'open' });
    shadow.replaceChildren();

    const style = document.createElement('style');
    style.textContent = `
      .stack {
        all: initial;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
        position: fixed;
        top: 66px;
        right: 18px;
        z-index: 2147483647;
        display: flex;
        flex-direction: column;
        gap: 8px;
        width: 348px;
        max-width: calc(100vw - 32px);
        pointer-events: none;
        -webkit-font-smoothing: antialiased;
        --bg: #ffffff;
        --border: #e2e8f0;
        --border-strong: #cbd5e1;
        --text: #0f172a;
        --text-sec: #475569;
        --muted: #64748b;
        --subtle: #eef2f6;
        --warn-fg: #92400e;
        --shadow: 0 12px 28px rgba(15, 23, 42, 0.16), 0 2px 6px rgba(15, 23, 42, 0.06);
      }
      .stack.dark {
        --bg: #111827;
        --border: #1f2937;
        --border-strong: #334155;
        --text: #f1f5f9;
        --text-sec: #cbd5e1;
        --muted: #8b9bb4;
        --subtle: #1e293b;
        --warn-fg: #fde68a;
        --shadow: 0 14px 32px rgba(0, 0, 0, 0.48), 0 2px 6px rgba(0, 0, 0, 0.3);
      }
      .dismiss-all-row {
        display: flex;
        justify-content: flex-end;
        pointer-events: none;
      }
      .dismiss-all-btn {
        pointer-events: auto;
        border: 1px solid var(--border-strong);
        background: var(--bg);
        color: var(--text-sec);
        border-radius: 999px;
        padding: 4px 11px;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
        box-shadow: var(--shadow);
        transition: background 0.14s, color 0.14s;
      }
      .dismiss-all-btn:hover { background: var(--subtle); color: var(--text); }

      .toast {
        box-sizing: border-box;
        pointer-events: auto;
        background: var(--bg);
        color: var(--text);
        border: 1px solid var(--border-strong);
        border-radius: 10px;
        box-shadow: var(--shadow);
        padding: 11px 12px;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        gap: 6px;
        transition: transform 0.15s ease, border-color 0.15s ease;
        animation: sgdSlideIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .toast:hover { transform: translateY(-1px); border-color: var(--muted); }

      @keyframes sgdSlideIn {
        from { opacity: 0; transform: translateX(20px); }
        to { opacity: 1; transform: translateX(0); }
      }

      .top { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
      .title-wrap { display: flex; align-items: flex-start; gap: 8px; min-width: 0; flex: 1; }
      .cat-dot { width: 8px; height: 8px; border-radius: 50%; margin-top: 5px; flex-shrink: 0; background: #64748b; }
      .cat-dot.funcional { background: #16a34a; }
      .cat-dot.tecnica { background: #4f46e5; }
      .cat-dot.relatorio { background: #2563eb; }
      .cat-dot.conversao { background: #9333ea; }
      .cat-dot.secundarios { background: #64748b; }
      .cat-dot.performance { background: #e11d48; }
      .cat-dot.externo { background: #d97706; }

      .title {
        font-size: 12.5px;
        font-weight: 600;
        color: var(--text);
        line-height: 1.35;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }

      .close-btn {
        width: 22px;
        height: 22px;
        border: none;
        border-radius: 6px;
        background: transparent;
        color: var(--muted);
        font-size: 16px;
        line-height: 1;
        font-weight: 600;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        padding: 0;
      }
      .close-btn:hover { background: var(--subtle); color: var(--text); }

      .meta {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 5px;
        padding-left: 16px;
        font-size: 11px;
        color: var(--muted);
      }
      .num { font-weight: 600; color: var(--text-sec); font-variant-numeric: tabular-nums; }
      .sep { opacity: 0.45; }
      .unassigned { color: var(--warn-fg); font-weight: 600; }
      .tag {
        font-size: 10px;
        font-weight: 600;
        padding: 1px 6px;
        border-radius: 4px;
        background: var(--subtle);
        color: var(--text-sec);
      }
      .tag.novo { background: #059669; color: #ffffff; font-weight: 700; }
      .tag.assigned { background: #0f766e; color: #ffffff; font-weight: 700; }
      .tag.moved { background: rgba(79, 70, 229, 0.16); color: #4f46e5; }
      .stack.dark .tag.moved { color: #a5b4fc; }
      .tag.updated { background: rgba(37, 99, 235, 0.16); color: #2563eb; }
      .stack.dark .tag.updated { color: #93c5fd; }

      .change-detail {
        padding-left: 16px;
        font-size: 11px;
        font-weight: 500;
        color: var(--text-sec);
        line-height: 1.3;
      }

      .hint {
        padding-left: 16px;
        font-size: 10.5px;
        color: var(--muted);
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
    `;

    const stack = document.createElement('div');
    stack.className = `stack${isDarkTheme() ? ' dark' : ''}`;
    shadow.append(style, stack);
    toastStackEl = stack;
    return stack;
  }

  function renderToasts() {
    clearToastTimers();
    if (!rules) {
      ensureRules().then(() => renderToasts()).catch(() => {});
      return;
    }

    const enabled = uiState.settings?.mostrarToastsLaterais !== false && !isDndActive();
    const list = enabled ? (uiState.visibleToasts || []).slice(0, MAX_VISIBLE_TOASTS) : [];

    if (list.length === 0) {
      const host = document.getElementById(TOAST_HOST_ID);
      if (host) host.remove();
      toastStackEl = null;
      return;
    }

    const stack = ensureToastStack();
    stack.replaceChildren();

    if (list.length >= 2) {
      const bar = document.createElement('div');
      bar.className = 'dismiss-all-row';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dismiss-all-btn';
      btn.textContent = `Fechar todas (${list.length})`;
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        try {
          await chrome.runtime.sendMessage({ type: 'DISMISS_ALL_TOASTS' });
        } catch {
          uiState.visibleToasts = [];
          renderToasts();
        }
      });
      bar.appendChild(btn);
      stack.appendChild(bar);
    }

    const autoCloseSec = Number(uiState.settings?.toastAutoCloseSec) || 0;

    for (const ev of list) {
      const tone = rules.getClassificacaoTone(ev.classificacaoId, ev.classificacaoNome);
      const card = document.createElement('div');
      card.className = 'toast';
      card.setAttribute('role', 'alert');

      card.addEventListener('click', async () => {
        try {
          await chrome.runtime.sendMessage({
            type: 'TOAST_CLICKED',
            alertId: ev.id,
            url: ev.url,
          });
        } catch {
          if (ev.url) window.open(ev.url, '_blank', 'noopener');
        }
      });

      const top = document.createElement('div');
      top.className = 'top';

      const titleWrap = document.createElement('div');
      titleWrap.className = 'title-wrap';
      const dot = document.createElement('span');
      dot.className = `cat-dot ${tone}`;
      const title = document.createElement('div');
      title.className = 'title';
      title.textContent = ev.assunto || 'Nova solicitação detectada';
      titleWrap.append(dot, title);

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'close-btn';
      closeBtn.textContent = '×';
      closeBtn.title = 'Fechar notificação';
      closeBtn.setAttribute('aria-label', 'Fechar notificação');
      closeBtn.addEventListener('click', async (event) => {
        event.stopPropagation();
        try {
          await chrome.runtime.sendMessage({
            type: 'TOAST_DISMISSED',
            alertId: ev.id,
          });
        } catch {
          uiState.visibleToasts = uiState.visibleToasts.filter((t) => t.id !== ev.id);
          renderToasts();
        }
      });

      top.append(titleWrap, closeBtn);

      const meta = document.createElement('div');
      meta.className = 'meta';

      const num = document.createElement('span');
      num.className = 'num';
      num.textContent = ev.numero ? `#${ev.numero}` : 'SGD';
      meta.appendChild(num);

      if (ev.kind === 'assigned') {
        const tag = document.createElement('span');
        tag.className = 'tag assigned';
        tag.textContent = 'Atribuída a você';
        meta.appendChild(tag);
      } else if (ev.kind === 'moved') {
        const tag = document.createElement('span');
        tag.className = 'tag moved';
        tag.textContent = `${ev.fromClassificacaoNome || '?'} → ${ev.classificacaoNome}`;
        meta.appendChild(tag);
      } else if (ev.kind === 'updated') {
        const tag = document.createElement('span');
        tag.className = 'tag updated';
        tag.textContent = `Atualizada · ${ev.classificacaoNome || ''}`.trim();
        meta.appendChild(tag);
      } else if (ev.classificacaoNome) {
        const tag = document.createElement('span');
        tag.className = 'tag';
        tag.textContent = ev.classificacaoNome;
        meta.appendChild(tag);
      }

      if (rules.isSolicitacaoNova(ev)) {
        const novoTag = document.createElement('span');
        novoTag.className = 'tag novo';
        novoTag.textContent = 'Novo';
        meta.appendChild(novoTag);
      }

      const details = [ev.situacao, ev.modulo].filter(Boolean);
      for (const part of details) {
        const sep = document.createElement('span');
        sep.className = 'sep';
        sep.textContent = '·';
        const txt = document.createElement('span');
        txt.textContent = part;
        meta.append(sep, txt);
      }

      const respSep = document.createElement('span');
      respSep.className = 'sep';
      respSep.textContent = '·';
      const resp = document.createElement('span');
      if (ev.responsavel) {
        resp.textContent = ev.responsavel;
      } else {
        resp.className = 'unassigned';
        resp.textContent = 'Sem responsável';
      }
      meta.append(respSep, resp);

      const hint = document.createElement('div');
      hint.className = 'hint';
      const actionHint = document.createElement('span');
      actionHint.textContent = 'Clique para abrir no SGD';
      const timeHint = document.createElement('span');
      timeHint.textContent = new Date(ev.detectedAt || Date.now()).toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      });
      hint.append(actionHint, timeHint);

      card.append(top, meta);
      if (ev.changeDetail) {
        const detail = document.createElement('div');
        detail.className = 'change-detail';
        detail.textContent = ev.changeDetail;
        card.appendChild(detail);
      }
      card.appendChild(hint);
      stack.appendChild(card);

      if (autoCloseSec > 0) {
        const elapsed = Date.now() - Number(ev.detectedAt || Date.now());
        const remaining = Math.max(1000, autoCloseSec * 1000 - Math.max(0, elapsed));
        const tId = setTimeout(async () => {
          try {
            await chrome.runtime.sendMessage({ type: 'TOAST_DISMISSED', alertId: ev.id });
          } catch {
            // Ignore
          }
        }, remaining);
        toastTimers.set(ev.id, tId);
      }
    }
  }

  // ==================== FLOATING QUICK-LIST BUTTON ABOVE ROBOZINHO ====================

  function removeFabWidget() {
    const host = document.getElementById(FAB_HOST_ID);
    if (host) host.remove();
    fabRefs = null;
  }

  function ensureFabWidget() {
    if (fabRefs && document.getElementById(FAB_HOST_ID)) {
      fabRefs.wrap.classList.toggle('dark', isDarkTheme());
      return fabRefs;
    }

    let host = document.getElementById(FAB_HOST_ID);
    if (!host) {
      host = document.createElement('div');
      host.id = FAB_HOST_ID;
      host.style.setProperty('position', 'fixed', 'important');
      host.style.setProperty('bottom', '82px', 'important');
      host.style.setProperty('right', '20px', 'important');
      host.style.setProperty('z-index', '2147483646', 'important');
      host.style.setProperty('display', 'block', 'important');
      host.style.setProperty('pointer-events', 'none', 'important');
      (document.body || document.documentElement).appendChild(host);
    }

    const shadow = host.shadowRoot || host.attachShadow({ mode: 'open' });
    shadow.replaceChildren();

    const style = document.createElement('style');
    style.textContent = `
      .wrap {
        all: initial;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
        position: fixed;
        bottom: 82px;
        right: 20px;
        z-index: 2147483646;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 10px;
        pointer-events: none;
        -webkit-font-smoothing: antialiased;
        --bg: #f6f8fa;
        --surface: #ffffff;
        --hover: #f8fafc;
        --subtle: #eef2f6;
        --border: #e2e8f0;
        --border-strong: #cbd5e1;
        --text: #0f172a;
        --text-sec: #475569;
        --muted: #64748b;
        --accent: #0f766e;
        --accent-soft: #e6f7f5;
        --novo-bg: #ecfdf5;
        --warn-fg: #92400e;
        --shadow: 0 16px 40px rgba(15, 23, 42, 0.2), 0 4px 12px rgba(15, 23, 42, 0.08);
      }
      .wrap.dark {
        --bg: #0b1120;
        --surface: #111827;
        --hover: #182235;
        --subtle: #1e293b;
        --border: #1f2937;
        --border-strong: #334155;
        --text: #f1f5f9;
        --text-sec: #cbd5e1;
        --muted: #8b9bb4;
        --accent: #14b8a6;
        --accent-soft: rgba(20, 184, 166, 0.14);
        --novo-bg: rgba(16, 185, 129, 0.12);
        --warn-fg: #fde68a;
        --shadow: 0 18px 44px rgba(0, 0, 0, 0.52);
      }

      .fab {
        pointer-events: auto;
        position: relative;
        width: 44px;
        height: 44px;
        border-radius: 50%;
        border: 2px solid rgba(255, 255, 255, 0.9);
        background: linear-gradient(145deg, #0d9488, #0f4c5c);
        color: #ffffff;
        box-shadow: 0 6px 18px rgba(15, 23, 42, 0.28);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0;
        transition: transform 0.16s ease, box-shadow 0.16s ease;
      }
      .fab:hover { transform: translateY(-2px) scale(1.03); }
      .fab.dnd { background: linear-gradient(145deg, #475569, #334155); }

      .fab-badge {
        position: absolute;
        top: -5px;
        right: -5px;
        min-width: 18px;
        height: 18px;
        padding: 0 5px;
        border-radius: 999px;
        background: #0f172a;
        color: #ffffff;
        font-size: 10px;
        font-weight: 800;
        line-height: 18px;
        text-align: center;
        border: 1.5px solid #ffffff;
        font-variant-numeric: tabular-nums;
      }
      .fab-badge.unread { background: #dc2626; }
      .fab-badge.zero { background: #475569; }
      .fab-badge.dnd { background: #64748b; }
      .fab-badge.hidden { display: none; }

      .drawer {
        pointer-events: auto;
        width: 396px;
        max-width: calc(100vw - 32px);
        max-height: min(560px, calc(100vh - 165px));
        background: var(--surface);
        color: var(--text);
        border: 1px solid var(--border-strong);
        border-radius: 12px;
        box-shadow: var(--shadow);
        display: flex;
        flex-direction: column;
        overflow: hidden;
        animation: sgdPopUp 0.18s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .drawer.hidden { display: none; }

      @keyframes sgdPopUp {
        from { opacity: 0; transform: translateY(8px) scale(0.985); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }

      .drawer-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 11px 13px;
        background: var(--surface);
        border-bottom: 1px solid var(--border);
      }
      .drawer-title-wrap { min-width: 0; }
      .drawer-title { font-size: 13px; font-weight: 700; color: var(--text); letter-spacing: -0.01em; line-height: 1.2; }
      .drawer-sub { font-size: 11px; color: var(--muted); margin-top: 2px; }
      .drawer-actions { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }

      .text-btn {
        height: 26px;
        padding: 0 9px;
        border: 1px solid var(--border);
        border-radius: 6px;
        background: var(--bg);
        color: var(--text-sec);
        cursor: pointer;
        font-size: 11px;
        font-weight: 600;
        display: inline-flex;
        align-items: center;
        white-space: nowrap;
        transition: background 0.12s, color 0.12s;
      }
      .text-btn:hover { background: var(--subtle); color: var(--text); }
      .text-btn:disabled { opacity: 0.45; cursor: default; }

      .icon-btn {
        width: 26px;
        height: 26px;
        border: 1px solid transparent;
        border-radius: 6px;
        background: transparent;
        color: var(--muted);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0;
        font-size: 16px;
        font-weight: 600;
        line-height: 1;
        transition: background 0.12s, color 0.12s;
      }
      .icon-btn:hover { background: var(--subtle); color: var(--text); }
      .icon-btn.active { background: rgba(251, 191, 36, 0.16); border-color: #d97706; color: #d97706; }
      .icon-btn.spinning svg { animation: sgdSpin 0.8s linear infinite; }
      @keyframes sgdSpin { to { transform: rotate(360deg); } }

      .drawer-controls {
        padding: 9px 12px;
        background: var(--bg);
        border-bottom: 1px solid var(--border);
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .drawer-pills { display: flex; gap: 4px; }
      .dpill {
        flex: 1;
        border: 1px solid transparent;
        background: transparent;
        color: var(--muted);
        border-radius: 6px;
        height: 25px;
        padding: 0 6px;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        transition: all 0.12s;
      }
      .dpill:hover { color: var(--text); }
      .dpill.active {
        background: var(--surface);
        border-color: var(--border);
        color: var(--accent);
        box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);
      }

      .drawer-search {
        width: 100%;
        box-sizing: border-box;
        height: 30px;
        padding: 0 10px;
        border: 1px solid var(--border);
        border-radius: 7px;
        background: var(--surface);
        color: var(--text);
        font-size: 11.5px;
        outline: none;
      }
      .drawer-search:focus { border-color: var(--accent); }

      .drawer-list {
        overflow-y: auto;
        display: flex;
        flex-direction: column;
      }

      .item {
        box-sizing: border-box;
        background: var(--surface);
        border-bottom: 1px solid var(--border);
        padding: 9px 13px;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        gap: 4px;
        transition: background 0.12s;
      }
      .item:last-child { border-bottom: none; }
      .item:hover { background: var(--hover); }
      .item.is-unread { background: var(--accent-soft); }
      .item.is-novo { background: var(--novo-bg); }

      .item-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
      .item-title-wrap { display: flex; align-items: flex-start; gap: 8px; min-width: 0; flex: 1; }
      .cat-dot { width: 8px; height: 8px; border-radius: 50%; margin-top: 4px; flex-shrink: 0; background: #64748b; }
      .cat-dot.funcional { background: #16a34a; }
      .cat-dot.tecnica { background: #4f46e5; }
      .cat-dot.relatorio { background: #2563eb; }
      .cat-dot.conversao { background: #9333ea; }
      .cat-dot.secundarios { background: #64748b; }
      .cat-dot.performance { background: #e11d48; }
      .cat-dot.externo { background: #d97706; }

      .item-title {
        font-size: 12px;
        font-weight: 600;
        color: var(--text);
        line-height: 1.32;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .item-top-right {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }
      .time { font-size: 10.5px; color: var(--muted); white-space: nowrap; font-variant-numeric: tabular-nums; margin-top: 1px; }
      .item-dismiss {
        width: 18px;
        height: 18px;
        border: none;
        border-radius: 4px;
        background: transparent;
        color: var(--muted);
        font-size: 14px;
        line-height: 1;
        font-weight: 600;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 0;
        opacity: 0.55;
        transition: opacity 0.12s, background 0.12s, color 0.12s;
      }
      .item:hover .item-dismiss,
      .item-dismiss:focus-visible { opacity: 1; }
      .item-dismiss:hover { background: var(--subtle); color: var(--text); }

      .item-meta {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 5px;
        padding-left: 16px;
        font-size: 10.5px;
        color: var(--muted);
      }
      .num { font-weight: 600; color: var(--text-sec); font-variant-numeric: tabular-nums; }
      .sep { opacity: 0.45; }
      .unassigned { color: var(--warn-fg); font-weight: 600; }
      .tag {
        font-size: 9.5px;
        font-weight: 600;
        padding: 1px 5px;
        border-radius: 4px;
        background: var(--subtle);
        color: var(--text-sec);
      }
      .tag.novo { background: #059669; color: #ffffff; font-weight: 700; }
      .tag.assigned { background: #0f766e; color: #ffffff; font-weight: 700; }
      .tag.moved { background: rgba(79, 70, 229, 0.16); color: #4f46e5; }
      .wrap.dark .tag.moved { color: #a5b4fc; }
      .tag.updated { background: rgba(37, 99, 235, 0.16); color: #2563eb; }
      .wrap.dark .tag.updated { color: #93c5fd; }
      .tag.crit { background: rgba(220, 38, 38, 0.14); color: #dc2626; font-weight: 700; }

      .change-detail {
        padding-left: 16px;
        font-size: 10.5px;
        font-weight: 500;
        color: var(--text-sec);
        line-height: 1.3;
      }

      .empty {
        text-align: center;
        padding: 28px 18px;
        color: var(--muted);
        font-size: 12px;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .empty strong { color: var(--text-sec); font-size: 12.5px; font-weight: 600; }
    `;

    const wrap = document.createElement('div');
    wrap.className = `wrap${isDarkTheme() ? ' dark' : ''}`;

    const drawer = document.createElement('div');
    drawer.className = 'drawer hidden';
    drawer.setAttribute('role', 'dialog');
    drawer.setAttribute('aria-label', 'Notificações do SGD');

    const head = document.createElement('div');
    head.className = 'drawer-head';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'drawer-title-wrap';
    const titleEl = document.createElement('div');
    titleEl.className = 'drawer-title';
    titleEl.textContent = 'Notificações';
    const subEl = document.createElement('div');
    subEl.className = 'drawer-sub';
    subEl.textContent = 'Carregando…';
    titleWrap.append(titleEl, subEl);

    const actions = document.createElement('div');
    actions.className = 'drawer-actions';

    const clearNotifBtn = document.createElement('button');
    clearNotifBtn.type = 'button';
    clearNotifBtn.className = 'text-btn';
    clearNotifBtn.textContent = 'Limpar';
    clearNotifBtn.title = 'Apagar lista de notificações e zerar o contador';
    clearNotifBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        await chrome.runtime.sendMessage({ type: 'CLEAR_ALERTS' });
      } catch {
        uiState.alerts = [];
        uiState.visibleToasts = [];
        uiState.unreadCount = 0;
        renderToasts();
        renderFabWidget();
      }
    });

    const dndBtn = document.createElement('button');
    dndBtn.type = 'button';
    dndBtn.className = 'icon-btn';
    dndBtn.title = 'Silenciar alertas por 1 hora (Não Perturbe)';
    dndBtn.setAttribute('aria-label', 'Alternar Não Perturbe');
    dndBtn.innerHTML =
      '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M13.73 21a2 2 0 0 1-3.46 0"/><path d="M18.63 13A17.89 17.89 0 0 1 18 8"/><path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14"/><path d="M18 8a6 6 0 0 0-9.33-5"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
    dndBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        await chrome.runtime.sendMessage({
          type: 'SET_DND',
          mode: isDndActive() ? 0 : 60,
        });
      } catch {
        // Ignore
      }
    });

    const refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.className = 'icon-btn';
    refreshBtn.title = 'Atualizar agora';
    refreshBtn.setAttribute('aria-label', 'Atualizar agora');
    refreshBtn.innerHTML =
      '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>';
    refreshBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        await chrome.runtime.sendMessage({ type: 'CHECK_NOW' });
      } catch {
        // Ignore
      }
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'icon-btn';
    closeBtn.textContent = '×';
    closeBtn.title = 'Fechar';
    closeBtn.setAttribute('aria-label', 'Fechar');
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setDrawerOpen(false);
    });

    actions.append(clearNotifBtn, dndBtn, refreshBtn, closeBtn);
    head.append(titleWrap, actions);

    const controls = document.createElement('div');
    controls.className = 'drawer-controls';

    const pillsEl = document.createElement('div');
    pillsEl.className = 'drawer-pills';

    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'drawer-search';
    searchInput.placeholder = 'Buscar número, assunto, módulo…';
    searchInput.addEventListener('input', () => {
      uiState.drawerSearch = searchInput.value;
      renderFabWidget();
    });

    controls.append(pillsEl, searchInput);

    const listEl = document.createElement('div');
    listEl.className = 'drawer-list';

    drawer.append(head, controls, listEl);

    const fab = document.createElement('button');
    fab.type = 'button';
    fab.className = 'fab';
    fab.title = 'SGD Monitor — Notificações';
    fab.setAttribute('aria-label', 'Abrir notificações do SGD');
    fab.innerHTML =
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';

    const fabBadge = document.createElement('span');
    fabBadge.className = 'fab-badge hidden';
    fab.appendChild(fabBadge);

    fab.addEventListener('click', (e) => {
      e.stopPropagation();
      setDrawerOpen(!uiState.open);
    });

    wrap.append(drawer, fab);
    shadow.append(style, wrap);

    fabRefs = { wrap, drawer, subEl, clearNotifBtn, dndBtn, refreshBtn, pillsEl, searchInput, listEl, fab, fabBadge };
    return fabRefs;
  }

  function setDrawerOpen(open) {
    uiState.open = Boolean(open);
    const refs = ensureFabWidget();
    refs.drawer.classList.toggle('hidden', !uiState.open);
    if (uiState.open) {
      renderFabWidget();
    }
  }

  function renderFabWidget() {
    if (uiState.settings?.mostrarBotaoFlutuante === false) {
      removeFabWidget();
      return;
    }
    if (!rules) {
      ensureRules().then(() => renderFabWidget()).catch(() => {});
      return;
    }

    const refs = ensureFabWidget();
    const dnd = isDndActive();
    const alerts = uiState.alerts || [];
    const total = alerts.length;

    refs.fab.classList.toggle('dnd', dnd);
    refs.dndBtn.classList.toggle('active', dnd);
    refs.dndBtn.title = dnd
      ? `Silenciado até ${new Date(uiState.settings.dndUntil).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} — clique para reativar`
      : 'Silenciar alertas por 1 hora (Não Perturbe)';

    if (dnd) {
      refs.fabBadge.textContent = 'SIL';
      refs.fabBadge.className = 'fab-badge dnd';
    } else if (uiState.unreadCount > 0) {
      refs.fabBadge.textContent = uiState.unreadCount > 99 ? '99+' : String(uiState.unreadCount);
      refs.fabBadge.className = 'fab-badge unread';
    } else {
      refs.fabBadge.textContent = '0';
      refs.fabBadge.className = 'fab-badge zero';
    }

    const hasNotifs = total > 0 || uiState.unreadCount > 0 || (uiState.visibleToasts || []).length > 0;
    refs.clearNotifBtn.disabled = !hasNotifs;
    refs.clearNotifBtn.textContent = total > 0 ? `Limpar (${total})` : 'Limpar';

    refs.refreshBtn.classList.toggle('spinning', Boolean(uiState.isChecking));

    if (!uiState.open) return;

    const loggedUser = resolveLoggedUser();
    const novosCount = alerts.filter((i) => rules.isSolicitacaoNova(i)).length;
    const minhasCount = loggedUser
      ? alerts.filter((i) => rules.isMinhaSolicitacao(i, loggedUser)).length
      : 0;
    const unassignedCount = alerts.filter((i) => !i.responsavel).length;

    const filterDefs = [
      { id: 'all', label: 'Todas', count: total },
      { id: 'novos', label: 'Novos', count: novosCount },
      { id: 'minhas', label: 'Minhas', count: minhasCount },
      { id: 'unassigned', label: 'Sem resp.', count: unassignedCount },
    ];

    refs.pillsEl.replaceChildren();
    for (const def of filterDefs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `dpill${uiState.drawerFilter === def.id ? ' active' : ''}`;
      btn.textContent = `${def.label} ${def.count}`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        uiState.drawerFilter = def.id;
        renderFabWidget();
      });
      refs.pillsEl.appendChild(btn);
    }

    const q = rules.normalizeText(uiState.drawerSearch);
    const filtered = alerts.filter((ev) => {
      if (uiState.drawerFilter === 'novos' && !rules.isSolicitacaoNova(ev)) return false;
      if (uiState.drawerFilter === 'minhas' && (!loggedUser || !rules.isMinhaSolicitacao(ev, loggedUser))) return false;
      if (uiState.drawerFilter === 'unassigned' && ev.responsavel) return false;
      if (q) {
        const hay = rules.normalizeText(
          `${ev.numero} ${ev.assunto} ${ev.modulo} ${ev.responsavel} ${ev.situacao} ${ev.classificacaoNome}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sortedAlerts = [...filtered].sort((a, b) => {
      const tA = Number(a.detectedAt || a.ultimoTramiteMs || a.entradaMs || 0);
      const tB = Number(b.detectedAt || b.ultimoTramiteMs || b.entradaMs || 0);
      return tB - tA;
    });

    const lastTime = uiState.status?.lastSuccessAt
      ? new Date(uiState.status.lastSuccessAt).toLocaleTimeString('pt-BR', {
          hour: '2-digit',
          minute: '2-digit',
        })
      : null;

    refs.subEl.textContent = dnd
      ? `Silenciado até ${new Date(uiState.settings.dndUntil).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
      : total > 0
        ? `${filtered.length} de ${total} notificação(ões)${lastTime ? ` · ${lastTime}` : ''}`
        : lastTime
          ? `Nenhuma notificação · ${lastTime}`
          : 'Aguardando verificação…';

    refs.listEl.replaceChildren();

    if (sortedAlerts.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      const strong = document.createElement('strong');
      strong.textContent = total === 0 ? 'Nenhuma notificação' : 'Nenhuma notificação neste filtro';
      const hint = document.createElement('span');
      hint.textContent =
        total === 0
          ? 'Novas solicitações e atualizações aparecerão aqui.'
          : 'Ajuste a busca ou selecione outra aba acima.';
      empty.append(strong, hint);
      refs.listEl.appendChild(empty);
      return;
    }

    for (const ev of sortedAlerts) {
      const tone = rules.getClassificacaoTone(ev.classificacaoId, ev.classificacaoNome);
      const isNovo = rules.isSolicitacaoNova(ev);

      const row = document.createElement('div');
      row.className = `item${!ev.read ? ' is-unread' : ''}${isNovo ? ' is-novo' : ''}`;
      row.addEventListener('click', async () => {
        if (!ev.read && ev.id) {
          try {
            await chrome.runtime.sendMessage({ type: 'MARK_ALERTS_READ', alertId: ev.id });
          } catch {
            // Ignore
          }
        }
        await openSscUrl(ev.url);
      });

      const top = document.createElement('div');
      top.className = 'item-top';

      const titleWrap = document.createElement('div');
      titleWrap.className = 'item-title-wrap';
      const dot = document.createElement('span');
      dot.className = `cat-dot ${tone}`;
      const title = document.createElement('div');
      title.className = 'item-title';
      title.textContent = ev.assunto || '(Sem assunto)';
      titleWrap.append(dot, title);

      const topRight = document.createElement('div');
      topRight.className = 'item-top-right';

      const time = document.createElement('span');
      time.className = 'time';
      time.textContent = formatModTime(ev.detectedAt || ev.ultimoTramiteMs || ev.entradaMs);

      const dismissBtn = document.createElement('button');
      dismissBtn.type = 'button';
      dismissBtn.className = 'item-dismiss';
      dismissBtn.textContent = '×';
      dismissBtn.title = 'Descartar notificação';
      dismissBtn.setAttribute('aria-label', 'Descartar notificação');
      dismissBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        try {
          await chrome.runtime.sendMessage({ type: 'REMOVE_ALERT', alertId: ev.id });
        } catch {
          uiState.alerts = uiState.alerts.filter((a) => String(a.id) !== String(ev.id));
          uiState.unreadCount = uiState.alerts.filter((a) => !a.read).length;
          renderFabWidget();
        }
      });

      topRight.append(time, dismissBtn);
      top.append(titleWrap, topRight);

      const meta = document.createElement('div');
      meta.className = 'item-meta';

      const num = document.createElement('span');
      num.className = 'num';
      num.textContent = `#${ev.numero || ev.sscId}`;
      meta.appendChild(num);

      if (ev.kind === 'assigned') {
        const tag = document.createElement('span');
        tag.className = 'tag assigned';
        tag.textContent = 'Atribuída a você';
        meta.appendChild(tag);
      } else if (ev.kind === 'moved') {
        const tag = document.createElement('span');
        tag.className = 'tag moved';
        tag.textContent = `${ev.fromClassificacaoNome || '?'} → ${ev.classificacaoNome}`;
        meta.appendChild(tag);
      } else if (ev.kind === 'updated') {
        const tag = document.createElement('span');
        tag.className = 'tag updated';
        tag.textContent = `Atualizada · ${ev.classificacaoNome || ''}`.trim();
        meta.appendChild(tag);
      } else if (ev.classificacaoNome) {
        const tag = document.createElement('span');
        tag.className = 'tag';
        tag.textContent = `Nova · ${ev.classificacaoNome}`;
        meta.appendChild(tag);
      }

      if (isNovo) {
        const novoTag = document.createElement('span');
        novoTag.className = 'tag novo';
        novoTag.textContent = 'Novo';
        meta.appendChild(novoTag);
      }

      if (ev.critical) {
        const critTag = document.createElement('span');
        critTag.className = 'tag crit';
        critTag.textContent = 'Crítica';
        meta.appendChild(critTag);
      }

      const details = [ev.situacao, ev.modulo].filter(Boolean);
      for (const part of details) {
        const sep = document.createElement('span');
        sep.className = 'sep';
        sep.textContent = '·';
        const txt = document.createElement('span');
        txt.textContent = part;
        meta.append(sep, txt);
      }

      const respSep = document.createElement('span');
      respSep.className = 'sep';
      respSep.textContent = '·';
      const resp = document.createElement('span');
      if (ev.responsavel) {
        resp.textContent = ev.responsavel;
      } else {
        resp.className = 'unassigned';
        resp.textContent = 'Sem responsável';
      }
      meta.append(respSep, resp);

      row.append(top, meta);
      if (ev.changeDetail) {
        const detail = document.createElement('div');
        detail.className = 'change-detail';
        detail.textContent = ev.changeDetail;
        row.appendChild(detail);
      }
      refs.listEl.appendChild(row);
    }
  }

  // ==================== STORAGE SYNC ====================

  async function syncUiFromStorage() {
    try {
      await ensureRules();
      const local = await chrome.storage.local.get({
        visibleToasts: [],
        alerts: [],
        unreadCount: 0,
        status: null,
        loggedUser: null,
        availableOptions: null,
        settings: uiState.settings,
      });

      uiState.visibleToasts = Array.isArray(local.visibleToasts) ? local.visibleToasts : [];
      uiState.alerts = Array.isArray(local.alerts) ? local.alerts : [];
      uiState.unreadCount = Number(local.unreadCount) || 0;
      uiState.status = local.status || null;
      uiState.loggedUser = local.loggedUser || null;
      uiState.availableOptions = local.availableOptions || null;
      uiState.settings = { ...uiState.settings, ...(local.settings || {}) };
      uiState.isChecking = local.status?.state === 'checking';

      scheduleDndExpiryRefresh();
      renderToasts();
      renderFabWidget();
    } catch {
      // Ignore if context invalidated after extension reload
    }
  }

  document.addEventListener('click', (e) => {
    if (!uiState.open) return;
    const host = document.getElementById(FAB_HOST_ID);
    if (host && (e.target === host || host.contains(e.target))) return;
    setDrawerOpen(false);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && uiState.open) {
      setDrawerOpen(false);
    }
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    let toastsDirty = false;
    let fabDirty = false;

    if ('visibleToasts' in changes) {
      uiState.visibleToasts = Array.isArray(changes.visibleToasts.newValue)
        ? changes.visibleToasts.newValue
        : [];
      toastsDirty = true;
      fabDirty = true;
    }
    if ('settings' in changes) {
      uiState.settings = { ...uiState.settings, ...(changes.settings.newValue || {}) };
      scheduleDndExpiryRefresh();
      toastsDirty = true;
      fabDirty = true;
    }
    if ('alerts' in changes) {
      uiState.alerts = Array.isArray(changes.alerts.newValue) ? changes.alerts.newValue : [];
      fabDirty = true;
    }
    if ('unreadCount' in changes) {
      uiState.unreadCount = Number(changes.unreadCount.newValue) || 0;
      fabDirty = true;
    }
    if ('status' in changes) {
      uiState.status = changes.status.newValue || null;
      uiState.isChecking = uiState.status?.state === 'checking';
      fabDirty = true;
    }
    if ('loggedUser' in changes) {
      uiState.loggedUser = changes.loggedUser.newValue || null;
      fabDirty = true;
    }
    if ('availableOptions' in changes) {
      uiState.availableOptions = changes.availableOptions.newValue || null;
      fabDirty = true;
    }

    if (toastsDirty) renderToasts();
    if (fabDirty) renderFabWidget();
  });

  syncUiFromStorage();

  // ==================== MESSAGE BRIDGE ====================

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'SGD_BRIDGE_PING') {
      sendResponse({ ok: true, href: location.href, bridgeVersion: 'iframe-14' });
      return false;
    }

    if (message?.type === 'SGD_BRIDGE_CLEANUP') {
      removeFrame();
      sendResponse({ ok: true });
      return false;
    }

    if (message?.type === 'SGD_SYNC_TOASTS') {
      syncUiFromStorage();
      sendResponse({ ok: true });
      return false;
    }

    if (message?.type === 'SGD_BRIDGE_GET') {
      (async () => {
        try {
          const data = await navigateGet(message.url, message.timeoutMs || 25_000);
          sendResponse({ ok: true, data });
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || String(err) });
        }
      })();
      return true;
    }

    if (message?.type === 'SGD_BRIDGE_POST') {
      (async () => {
        try {
          const data = await navigatePost(
            message.url,
            message.entries || [],
            message.timeoutMs || 25_000
          );
          sendResponse({ ok: true, data });
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || String(err) });
        }
      })();
      return true;
    }

    return false;
  });
})();
