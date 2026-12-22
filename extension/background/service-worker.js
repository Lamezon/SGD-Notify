import {
  AGGREGATE_SITUACOES,
  ALARM_NAME,
  DEFAULT_CLASSIFICACOES,
  DEFAULT_SETTINGS,
  DEFAULT_SITUACOES,
  DEFAULT_UI_PREFS,
  DND_ALARM_NAME,
  MAX_ALERTS,
  SGD_LIST_URL,
  SITUACAO_NAO_CONCLUIDAS,
  UPDATE_ALARM_NAME,
  UPDATE_CHECK_URL,
  compareSemver,
  isConcluidaOuRespondidaCliente,
  isMinhaSolicitacao,
  isPendenteDominio,
  isRetornoAcionavel,
  isSolicitacaoConcluida,
  isWithinSchedule,
  matchesNotifScope,
  normalizeText,
} from '../lib/constants.js';
import {
  buildSearchParams,
  detectPageStatus,
  extractLoggedUser,
  extractPageMessages,
  extractViewState,
  parseRelSscForm,
  parseSolicitacoes,
} from '../lib/sgd-parser.js';

const STORAGE_DEFAULTS = {
  settings: DEFAULT_SETTINGS,
  uiPrefs: DEFAULT_UI_PREFS,
  onboardingDone: false,
  initialized: false,
  snapshot: {},
  items: [],
  alerts: [],
  visibleToasts: [],
  unreadCount: 0,
  mutedKeys: {},
  pinnedKeys: {},
  notesByKey: {},
  savedProfiles: [],
  status: {
    state: 'idle', // idle | checking | ok | auth | waf | waf_challenge | rate_limit | outside_hours | idle_paused | no_tab | empty | error
    message: 'Aguardando primeira verificação.',
    lastAttemptAt: null,
    lastSuccessAt: null,
    totalCount: 0,
  },
  availableOptions: {
    classificacao: DEFAULT_CLASSIFICACOES,
    situacao: DEFAULT_SITUACOES,
    responsavel: [{ value: '0', label: 'Todos' }],
  },
  loggedUser: null,
  pendingBaselineReset: false,
  cooldownUntil: 0,
  consecutiveRateLimits: 0,
  diagnostics: null,
  updateInfo: null,
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function pacingDelayMs() {
  return 1400 + Math.floor(Math.random() * 700);
}

function isDndActive(settings, now = Date.now()) {
  return Number(settings?.dndUntil || 0) > now;
}

function normalizeSituacoesSetting(rawSettings) {
  if (Array.isArray(rawSettings?.situacoes) && rawSettings.situacoes.length > 0) {
    const cleaned = Array.from(new Set(rawSettings.situacoes.map(String).filter(Boolean)));
    if (cleaned.includes('0')) return ['0'];
    if (cleaned.includes(SITUACAO_NAO_CONCLUIDAS)) return [SITUACAO_NAO_CONCLUIDAS];
    return cleaned;
  }
  if (rawSettings?.situacaoId !== undefined && rawSettings?.situacaoId !== null) {
    return [String(rawSettings.situacaoId)];
  }
  return [...DEFAULT_SETTINGS.situacoes];
}

function sanitizeSettings(raw, fallback = DEFAULT_SETTINGS) {
  const merged = { ...fallback, ...(raw || {}) };
  merged.classificacoes = Array.isArray(merged.classificacoes)
    ? Array.from(new Set(merged.classificacoes.map(String).filter(Boolean)))
    : [];
  merged.situacoes = normalizeSituacoesSetting(merged);
  const rawPeriodo = Number(merged.periodoDias);
  merged.periodoDias = [0, 90, 180, 365].includes(rawPeriodo) ? rawPeriodo : 90;
  merged.intervalMinutes = Math.max(1, Math.min(60, Number(merged.intervalMinutes) || 2));
  merged.responsavelId = String(merged.responsavelId ?? '0');
  merged.enabled = Boolean(merged.enabled);
  merged.excluirConcluidas = Boolean(merged.excluirConcluidas);
  merged.excluirPendentesDominio = Boolean(merged.excluirPendentesDominio);
  merged.pausarQuandoOcioso = merged.pausarQuandoOcioso !== false;
  const rawSlaWarn = Number(merged.slaWarnHours ?? 2);
  merged.slaWarnHours = Number.isFinite(rawSlaWarn) ? Math.max(0, Math.min(168, rawSlaWarn)) : 2;
  const rawSlaCrit = Number(merged.slaCritHours ?? 24);
  merged.slaCritHours = Number.isFinite(rawSlaCrit) ? Math.max(0, Math.min(720, rawSlaCrit)) : 24;
  merged.somAtivo = Boolean(merged.somAtivo);
  merged.notificarReclassificacaoInterna = Boolean(merged.notificarReclassificacaoInterna);
  merged.notificarAtribuidaAMim = Boolean(merged.notificarAtribuidaAMim);
  merged.notifScope = ['all', 'unassigned_or_mine', 'mine'].includes(merged.notifScope)
    ? merged.notifScope
    : 'all';
  merged.horarioAtivo = Boolean(merged.horarioAtivo);
  merged.horarioInicio = /^\d{2}:\d{2}$/.test(String(merged.horarioInicio || ''))
    ? String(merged.horarioInicio)
    : '08:00';
  merged.horarioFim = /^\d{2}:\d{2}$/.test(String(merged.horarioFim || ''))
    ? String(merged.horarioFim)
    : '18:00';
  merged.diasSemana = Array.isArray(merged.diasSemana)
    ? Array.from(
        new Set(merged.diasSemana.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))
      ).sort((a, b) => a - b)
    : [1, 2, 3, 4, 5];
  merged.mostrarBotaoFlutuante = merged.mostrarBotaoFlutuante !== false;
  merged.mostrarToastsLaterais = merged.mostrarToastsLaterais !== false;
  merged.toastAutoCloseSec = [0, 10, 20, 30].includes(Number(merged.toastAutoCloseSec))
    ? Number(merged.toastAutoCloseSec)
    : 0;
  merged.tema = ['auto', 'light', 'dark'].includes(merged.tema) ? merged.tema : 'auto';
  merged.dndUntil = Number(merged.dndUntil) || 0;
  return merged;
}

async function getState() {
  const stored = await chrome.storage.local.get(STORAGE_DEFAULTS);
  const settings = sanitizeSettings(stored.settings, DEFAULT_SETTINGS);
  const uiPrefs = { ...DEFAULT_UI_PREFS, ...(stored.uiPrefs || {}) };

  // Existing users who already had classifications configured skip first-run onboarding
  const onboardingDone = Boolean(
    stored.onboardingDone || stored.initialized || settings.classificacoes.length > 0
  );

  return {
    ...stored,
    settings,
    uiPrefs,
    onboardingDone,
    status: { ...STORAGE_DEFAULTS.status, ...(stored.status || {}) },
    availableOptions: {
      ...STORAGE_DEFAULTS.availableOptions,
      ...(stored.availableOptions || {}),
    },
  };
}

function buildSituacaoQueryPlan(selectedSituacoes, situacaoOptions) {
  const unique = Array.from(new Set((selectedSituacoes || ['0']).map(String).filter(Boolean)));
  if (unique.length === 0 || unique.includes('0')) {
    return [{ sgdSituacaoId: '0', allowedLabels: null, excludeClosedAndAnsweredClient: false, label: 'Todas' }];
  }

  if (unique.includes(SITUACAO_NAO_CONCLUIDAS)) {
    return [{
      sgdSituacaoId: '0',
      allowedLabels: null,
      excludeClosedAndAnsweredClient: true,
      label: 'Não Concluídas',
    }];
  }

  const labelByValue = new Map(
    (situacaoOptions || DEFAULT_SITUACOES).map((opt) => [String(opt.value), opt.label])
  );

  if (unique.length === 1) {
    const id = unique[0];
    return [{ sgdSituacaoId: id, allowedLabels: null, excludeClosedAndAnsweredClient: false, label: labelByValue.get(id) || id }];
  }

  const aggregates = unique.filter((id) => AGGREGATE_SITUACOES.has(id));
  const specifics = unique.filter((id) => !AGGREGATE_SITUACOES.has(id));
  const plan = [];

  for (const aggId of aggregates) {
    plan.push({
      sgdSituacaoId: aggId,
      allowedLabels: null,
      excludeClosedAndAnsweredClient: false,
      label: labelByValue.get(aggId) || aggId,
    });
  }

  if (specifics.length === 1) {
    const spId = specifics[0];
    plan.push({
      sgdSituacaoId: spId,
      allowedLabels: null,
      excludeClosedAndAnsweredClient: false,
      label: labelByValue.get(spId) || spId,
    });
  } else if (specifics.length > 1) {
    const allowedLabels = new Set(
      specifics.map((id) => normalizeText(labelByValue.get(id) || '')).filter(Boolean)
    );
    plan.push({
      sgdSituacaoId: '0',
      allowedLabels,
      excludeClosedAndAnsweredClient: false,
      label: `${specifics.length} situações específicas`,
    });
  }

  return plan;
}

async function syncAlarm(settings, cooldownUntil = 0) {
  await chrome.alarms.clear(ALARM_NAME);
  if (!settings.enabled || !settings.classificacoes?.length) return;
  const period = Math.max(1, Number(settings.intervalMinutes) || 2);
  const jitterMinutes = Math.random() * 0.2;
  let delayInMinutes = period + jitterMinutes;

  const remainingMs = Number(cooldownUntil || 0) - Date.now();
  if (remainingMs > 0) {
    delayInMinutes = Math.max(delayInMinutes, remainingMs / 60_000);
  }

  await chrome.alarms.create(ALARM_NAME, {
    delayInMinutes,
    periodInMinutes: period,
  });
}

async function syncDndAlarm(dndUntil = 0) {
  await chrome.alarms.clear(DND_ALARM_NAME);
  const until = Number(dndUntil) || 0;
  if (until > Date.now()) {
    await chrome.alarms.create(DND_ALARM_NAME, { when: until + 1000 });
  }
}

async function syncUpdateAlarm() {
  await chrome.alarms.clear(UPDATE_ALARM_NAME);
  await chrome.alarms.create(UPDATE_ALARM_NAME, {
    delayInMinutes: 1,
    periodInMinutes: 720,
  });
}

async function checkForUpdates({ force = false } = {}) {
  const { updateInfo: prevInfo = null } = await chrome.storage.local.get({ updateInfo: null });
  const now = Date.now();
  if (!force && prevInfo?.checkedAt && now - Number(prevInfo.checkedAt) < 6 * 60 * 60 * 1000) {
    return { ok: true, cached: true, updateInfo: prevInfo };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(UPDATE_CHECK_URL, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}` };
    }
    const data = await res.json();
    const latestVersion = typeof data?.version === 'string' ? data.version.trim() : '';
    if (!/^\d+\.\d+(\.\d+)?$/.test(latestVersion)) {
      return { ok: false, error: 'Formato de versão inválido.' };
    }

    const currentVersion = chrome.runtime.getManifest().version;
    const hasUpdate = compareSemver(latestVersion, currentVersion) > 0;
    const repoFallback = 'https://github.com/Lamezon/SGD-Notify';
    const safeUrl = (u) => (typeof u === 'string' && u.startsWith('https://') ? u : repoFallback);

    const nextInfo = {
      currentVersion,
      latestVersion,
      hasUpdate,
      releasedAt: typeof data?.releasedAt === 'string' ? data.releasedAt : '',
      notes: typeof data?.notes === 'string' ? data.notes.slice(0, 240) : '',
      downloadUrl: safeUrl(data?.downloadUrl),
      notesUrl: safeUrl(data?.notesUrl),
      checkedAt: now,
    };

    await chrome.storage.local.set({ updateInfo: nextInfo });
    return { ok: true, updateInfo: nextInfo };
  } catch (err) {
    return { ok: false, error: err?.message || 'Falha de rede' };
  } finally {
    clearTimeout(timer);
  }
}

function isCheckLockActive(sessionData, now = Date.now()) {
  if (!sessionData?.isChecking) return false;
  const lastTouch = Number(sessionData.checkHeartbeatAt || sessionData.checkStartedAt || 0);
  return now - lastTouch < 75_000;
}

async function applyRateLimitCooldown(state, reason, baseMessage, diagnostics = null) {
  const streak = Math.min((Number(state.consecutiveRateLimits) || 0) + 1, 4);
  const cooldownMinutes = Math.min(15, 3 * Math.pow(2, streak - 1));
  const until = Date.now() + cooldownMinutes * 60_000;
  const untilStr = new Date(until).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const message = `${baseMessage} Próxima tentativa automática às ${untilStr} (${cooldownMinutes} min).`;

  const payload = {
    status: {
      ...state.status,
      state: reason,
      message,
      lastAttemptAt: Date.now(),
    },
    cooldownUntil: until,
    consecutiveRateLimits: streak,
  };
  if (diagnostics) payload.diagnostics = diagnostics;

  await chrome.storage.local.set(payload);
  await syncAlarm(state.settings, until);
  await updateBadge({
    statusState: reason,
    unreadCount: state.unreadCount,
    totalCount: state.items.length,
    enabled: state.settings.enabled,
    dnd: isDndActive(state.settings),
  });

  return { ok: false, reason, message, cooldownUntil: until };
}

async function updateBadge({ statusState, unreadCount, totalCount, enabled, dnd = false }) {
  if (!enabled) {
    await chrome.action.setBadgeText({ text: 'OFF' });
    await chrome.action.setBadgeBackgroundColor({ color: '#64748B' });
    return;
  }

  if (
    statusState === 'auth' ||
    statusState === 'waf' ||
    statusState === 'waf_challenge' ||
    statusState === 'rate_limit' ||
    statusState === 'error' ||
    statusState === 'empty' ||
    statusState === 'no_tab'
  ) {
    await chrome.action.setBadgeText({ text: statusState === 'rate_limit' ? '429' : '!' });
    await chrome.action.setBadgeBackgroundColor({ color: '#D97706' });
    return;
  }

  if (dnd) {
    await chrome.action.setBadgeText({ text: 'SIL' });
    await chrome.action.setBadgeBackgroundColor({ color: '#475569' });
    return;
  }

  if (unreadCount > 0) {
    await chrome.action.setBadgeText({ text: unreadCount > 99 ? '99+' : String(unreadCount) });
    await chrome.action.setBadgeBackgroundColor({ color: '#DC2626' });
    return;
  }

  await chrome.action.setBadgeText({ text: '' });
}

async function clearAllChromeNotifications() {
  try {
    const all = await chrome.notifications.getAll();
    for (const id of Object.keys(all || {})) {
      await chrome.notifications.clear(id);
    }
  } catch {
    // Ignore notification API errors
  }
}

async function ensureOffscreenDocument() {
  const offscreenUrl = chrome.runtime.getURL('offscreen/offscreen.html');
  if (typeof chrome.runtime.getContexts === 'function') {
    const existing = await chrome.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT'],
      documentUrls: [offscreenUrl],
    });
    if (existing.length > 0) return;
  }
  try {
    await chrome.offscreen.createDocument({
      url: 'offscreen/offscreen.html',
      reasons: ['AUDIO_PLAYBACK'],
      justification: 'Reproduzir alerta sonoro quando uma nova solicitação entra nas classificações monitoradas do SGD.',
    });
  } catch (err) {
    if (!String(err?.message || '').includes('Only a single offscreen')) {
      throw err;
    }
  }
}

async function playChimeIfEnabled(settings) {
  if (!settings.somAtivo || isDndActive(settings)) return;
  try {
    await ensureOffscreenDocument();
    await chrome.runtime.sendMessage({ type: 'PLAY_CHIME' });
  } catch (err) {
    console.warn('[SGD Monitor] Falha ao tocar som:', err);
  }
}

async function pushVisibleToasts(newEvents) {
  if (!Array.isArray(newEvents) || newEvents.length === 0) return;
  const { visibleToasts = [] } = await chrome.storage.local.get({ visibleToasts: [] });
  let next = [...visibleToasts];
  for (const ev of [...newEvents].reverse()) {
    const id = String(ev.id || `${Date.now()}-${ev.key || Math.random()}`);
    next = next.filter((t) => t.id !== id && (!ev.key || t.key !== ev.key));
    next.unshift({ ...ev, id });
  }
  next = next.slice(0, 3);
  await chrome.storage.local.set({ visibleToasts: next });
}

async function dismissVisibleToast(alertId) {
  const { visibleToasts = [] } = await chrome.storage.local.get({ visibleToasts: [] });
  const next = visibleToasts.filter((t) => String(t.id) !== String(alertId));
  await chrome.storage.local.set({ visibleToasts: next });
}

async function emitNotifications(newEvents, settings) {
  if (!newEvents.length) return;
  if (isDndActive(settings)) return;

  const iconUrl = chrome.runtime.getURL('icons/icon-128.png');
  const { notifUrls = {} } = await chrome.storage.local.get({ notifUrls: {} });

  if (newEvents.length <= 3) {
    for (const ev of newEvents) {
      const notifId = `sgd-ev-${ev.id}`;
      const title =
        ev.kind === 'assigned'
          ? `SGD: Atribuída a você (${ev.classificacaoNome})`
          : ev.kind === 'moved'
            ? `SGD: Reclassificada → ${ev.classificacaoNome}`
            : ev.kind === 'updated'
              ? `SGD: Atualizada em ${ev.classificacaoNome}`
              : `SGD: Nova em ${ev.classificacaoNome}`;

      const parts = [
        `#${ev.numero} — ${ev.assunto}`,
        [ev.modulo, ev.situacao, ev.responsavel || 'Sem responsável'].filter(Boolean).join(' · '),
      ];
      if (ev.changeDetail) {
        parts.push(ev.changeDetail);
      }

      notifUrls[notifId] = { url: ev.url, alertId: ev.id };

      try {
        await chrome.notifications.create(notifId, {
          type: 'basic',
          iconUrl,
          title,
          message: parts.join('\n'),
          priority: 2,
        });
      } catch (err) {
        console.warn('[SGD Monitor] Falha na notificação nativa:', err);
      }
    }
  } else {
    const notifId = `sgd-batch-${Date.now()}`;
    const byClass = {};
    for (const ev of newEvents) {
      byClass[ev.classificacaoNome] = (byClass[ev.classificacaoNome] || 0) + 1;
    }
    const summary = Object.entries(byClass)
      .map(([nome, count]) => `${count} em ${nome}`)
      .join(', ');
    const preview = newEvents
      .slice(0, 3)
      .map((ev) => `#${ev.numero} ${ev.assunto}`)
      .join('\n');

    notifUrls[notifId] = { url: SGD_LIST_URL, alertId: null };

    try {
      await chrome.notifications.create(notifId, {
        type: 'basic',
        iconUrl,
        title: `SGD: ${newEvents.length} novas movimentações`,
        message: `${summary}\n${preview}`,
        priority: 2,
      });
    } catch (err) {
      console.warn('[SGD Monitor] Falha na notificação agrupada:', err);
    }
  }

  const keys = Object.keys(notifUrls);
  if (keys.length > 100) {
    for (const oldKey of keys.slice(0, keys.length - 100)) {
      delete notifUrls[oldKey];
    }
  }
  await chrome.storage.local.set({ notifUrls });

  if (settings.mostrarToastsLaterais !== false) {
    await pushVisibleToasts(newEvents.slice(0, 3));
    await syncBridgeOnAllSgdTabs();
  }
  await playChimeIfEnabled(settings);
}

async function notifySessionProblemOnce(
  reason,
  message,
  settings,
  { minIntervalMs = 30 * 60_000 } = {}
) {
  if (isDndActive(settings)) return;
  const now = Date.now();
  const { lastErrorNotifiedReason = '', lastErrorNotifiedAt = 0 } = await chrome.storage.session.get({
    lastErrorNotifiedReason: '',
    lastErrorNotifiedAt: 0,
  });
  if (lastErrorNotifiedReason === reason) return;
  if (lastErrorNotifiedAt && now - Number(lastErrorNotifiedAt) < minIntervalMs) return;

  await chrome.storage.session.set({
    lastErrorNotifiedReason: reason,
    lastErrorNotifiedAt: now,
  });

  const iconUrl = chrome.runtime.getURL('icons/icon-128.png');
  const notifId = `sgd-session-${Date.now()}`;
  const { notifUrls = {} } = await chrome.storage.local.get({ notifUrls: {} });
  notifUrls[notifId] = { url: SGD_LIST_URL, alertId: null };
  await chrome.storage.local.set({ notifUrls });

  try {
    await chrome.notifications.create(notifId, {
      type: 'basic',
      iconUrl,
      title: 'SGD Monitor: ação necessária',
      message,
      priority: 1,
    });
  } catch {
    // Ignore notification errors
  }
}

async function findSgdTab() {
  const tabs = (await chrome.tabs.query({ url: 'https://sgd.dominiosistemas.com.br/*' })).filter(
    (t) => t.id !== undefined
  );
  if (!tabs.length) return null;

  const isSscs = (t) => Boolean(t.url && t.url.includes('/sgsc/faces/sscs.html'));
  return (
    tabs.find((t) => t.status === 'complete' && !t.active && isSscs(t)) ||
    tabs.find((t) => t.status === 'complete' && !t.active) ||
    tabs.find((t) => t.status === 'complete' && isSscs(t)) ||
    tabs.find((t) => t.status === 'complete') ||
    tabs[0]
  );
}

async function openOrFocusSscTab(url) {
  const targetUrl = url || SGD_LIST_URL;
  const sscMatch = String(targetUrl).match(/[?&]ssc=(\d+)/i);
  const sscId = sscMatch ? sscMatch[1] : null;
  const normalizedTarget = String(targetUrl).split('#')[0];

  const tabs = (await chrome.tabs.query({ url: 'https://sgd.dominiosistemas.com.br/*' })).filter(
    (t) => t.id !== undefined && t.url
  );
  const existing = tabs.find((t) =>
    sscId
      ? new RegExp(`[?&]ssc=${sscId}(?:&|#|$)`, 'i').test(t.url)
      : t.url.split('#')[0] === normalizedTarget
  );

  if (existing) {
    if (existing.windowId !== undefined) {
      await chrome.windows.update(existing.windowId, { focused: true });
    }
    await chrome.tabs.update(existing.id, { active: true });
    return existing;
  }
  return await chrome.tabs.create({ url: targetUrl });
}

async function ensureBridgeReady(tabId) {
  try {
    const pong = await chrome.tabs.sendMessage(tabId, { type: 'SGD_BRIDGE_PING' });
    if (pong?.ok && pong.bridgeVersion === 'iframe-14') return;
  } catch {
    // Content script not yet injected
  }

  await chrome.scripting.executeScript({
    target: { tabId },
    files: ['content/sgd-bridge.js'],
  });
}

async function syncBridgeOnAllSgdTabs() {
  const tabs = await chrome.tabs.query({ url: 'https://sgd.dominiosistemas.com.br/*' });
  let synced = 0;
  for (const tab of tabs) {
    if (tab.id === undefined) continue;
    try {
      await ensureBridgeReady(tab.id);
      await chrome.tabs.sendMessage(tab.id, { type: 'SGD_SYNC_TOASTS' });
      synced++;
    } catch {
      // Ignore tabs that cannot receive messages
    }
  }
  return synced;
}

async function getSgdViaTab(tabId, url, timeoutMs = 25_000) {
  const res = await chrome.tabs.sendMessage(tabId, {
    type: 'SGD_BRIDGE_GET',
    url,
    timeoutMs,
  });
  if (!res?.ok) {
    throw new Error(res?.error || 'Falha ao carregar página do SGD na aba.');
  }
  return res.data;
}

async function postSgdViaTab(tabId, url, params, timeoutMs = 25_000) {
  const res = await chrome.tabs.sendMessage(tabId, {
    type: 'SGD_BRIDGE_POST',
    url,
    entries: Array.from(params.entries()),
    timeoutMs,
  });
  if (!res?.ok) {
    throw new Error(res?.error || 'Falha ao enviar consulta ao SGD na aba.');
  }
  return res.data;
}

async function cleanupTabBridge(tabId) {
  if (tabId === undefined || tabId === null) return;
  try {
    await chrome.tabs.sendMessage(tabId, { type: 'SGD_BRIDGE_CLEANUP' });
  } catch {
    // Tab may have been closed
  }
}

async function setCheckingStatus(prevStatus, message) {
  await chrome.storage.local.set({
    status: {
      ...prevStatus,
      state: 'checking',
      message,
      lastAttemptAt: Date.now(),
    },
  });
}

async function runCheck({ manual = false, resetBaseline = false } = {}) {
  const now = Date.now();
  const sessionData = await chrome.storage.session.get({
    isChecking: false,
    checkStartedAt: 0,
    checkHeartbeatAt: 0,
  });

  if (isCheckLockActive(sessionData, now)) {
    return { skipped: true, reason: 'already-running' };
  }

  await chrome.storage.session.set({
    isChecking: true,
    checkStartedAt: now,
    checkHeartbeatAt: now,
  });

  let activeTabId = null;

  try {
    const state = await getState();
    const { settings } = state;
    const effectiveResetBaseline = Boolean(resetBaseline || state.pendingBaselineReset);

    if (!manual && state.cooldownUntil && now < state.cooldownUntil) {
      return { skipped: true, reason: 'cooldown' };
    }

    if (!settings.enabled && !manual && !effectiveResetBaseline) {
      await updateBadge({
        statusState: state.status.state,
        unreadCount: state.unreadCount,
        totalCount: state.items.length,
        enabled: false,
        dnd: isDndActive(settings, now),
      });
      return { skipped: true, reason: 'disabled' };
    }

    if (!manual && !isWithinSchedule(settings, new Date(now))) {
      await chrome.storage.local.set({
        status: {
          ...state.status,
          state: 'outside_hours',
          message: `Fora do horário configurado (${settings.horarioInicio}–${settings.horarioFim}).`,
          lastAttemptAt: now,
        },
      });
      await updateBadge({
        statusState: 'outside_hours',
        unreadCount: state.unreadCount,
        totalCount: state.items.length,
        enabled: settings.enabled,
        dnd: isDndActive(settings, now),
      });
      return { skipped: true, reason: 'outside_hours' };
    }

    if (!manual && settings.pausarQuandoOcioso && typeof chrome.idle?.queryState === 'function') {
      const idleState = await chrome.idle.queryState(300);
      if (idleState !== 'active') {
        await chrome.storage.local.set({
          status: {
            ...state.status,
            state: 'idle_paused',
            message: 'Pausado automaticamente (computador ocioso ou bloqueado).',
            lastAttemptAt: now,
          },
        });
        await updateBadge({
          statusState: 'idle_paused',
          unreadCount: state.unreadCount,
          totalCount: state.items.length,
          enabled: settings.enabled,
          dnd: isDndActive(settings, now),
        });
        return { skipped: true, reason: 'idle_paused' };
      }
    }

    const selectedIds = Array.isArray(settings.classificacoes)
      ? settings.classificacoes.map(String).filter(Boolean)
      : [];

    if (selectedIds.length === 0) {
      const nextStatus = {
        ...state.status,
        state: 'idle',
        message: 'Selecione as classificações do seu setor para iniciar.',
        lastAttemptAt: now,
        totalCount: 0,
      };
      await chrome.storage.local.set({
        status: nextStatus,
        items: [],
        pendingBaselineReset: false,
      });
      await updateBadge({
        statusState: 'idle',
        unreadCount: state.unreadCount,
        totalCount: 0,
        enabled: settings.enabled,
        dnd: isDndActive(settings, now),
      });
      return { ok: true, count: 0 };
    }

    const sgdTab = await findSgdTab();
    if (!sgdTab || sgdTab.id === undefined) {
      const noTabMsg = 'Mantenha uma aba do SGD aberta no navegador para o monitoramento consultar suas solicitações.';
      await chrome.storage.local.set({
        status: {
          ...state.status,
          state: 'no_tab',
          message: noTabMsg,
          lastAttemptAt: now,
        },
        diagnostics: {
          at: now,
          via: 'nenhuma aba aberta',
          getStatus: 0,
          getUrl: SGD_LIST_URL,
          getHtmlLen: 0,
          sistemasCount: 0,
          unidadesCount: 0,
          viewStateLen: 0,
          situacaoSent: (settings.situacoes || ['0']).join(','),
          responsavelSent: String(settings.responsavelId),
          perClass: [{ id: '-', nome: 'Aba SGD', httpStatus: 0, error: noTabMsg }],
        },
      });
      await updateBadge({
        statusState: 'no_tab',
        unreadCount: state.unreadCount,
        totalCount: state.items.length,
        enabled: settings.enabled,
        dnd: isDndActive(settings, now),
      });
      return { ok: false, reason: 'no_tab', message: noTabMsg };
    }

    activeTabId = sgdTab.id;
    await setCheckingStatus(state.status, 'Conectando via aba do SGD…');
    await ensureBridgeReady(sgdTab.id);

    const getRes = await getSgdViaTab(sgdTab.id, '/sgsc/faces/sscs.html');
    const getCheck = detectPageStatus(getRes.html);

    if (!getCheck.ok) {
      const failDiag = {
        at: now,
        via: `tab:${sgdTab.id}`,
        getStatus: getRes.status,
        getUrl: getRes.url,
        getHtmlLen: getRes.html.length,
        sistemasCount: 0,
        unidadesCount: 0,
        viewStateLen: 0,
        situacaoSent: (settings.situacoes || ['0']).join(','),
        responsavelSent: String(settings.responsavelId),
        perClass: [
          {
            id: '-',
            nome: 'GET sscs.html',
            httpStatus: getRes.status,
            error: `${getCheck.reason}: ${getCheck.message}`,
          },
        ],
      };

      if (
        getCheck.reason === 'rate_limit' ||
        getCheck.reason === 'waf' ||
        getCheck.reason === 'waf_challenge'
      ) {
        if (
          !manual &&
          (getCheck.reason === 'waf' || Number(state.consecutiveRateLimits || 0) >= 2)
        ) {
          await notifySessionProblemOnce(getCheck.reason, getCheck.message, settings);
        }
        return await applyRateLimitCooldown(state, getCheck.reason, getCheck.message, failDiag);
      }

      const nextStatus = {
        ...state.status,
        state: getCheck.reason,
        message: getCheck.message,
        lastAttemptAt: now,
      };
      await chrome.storage.local.set({ status: nextStatus, diagnostics: failDiag });
      await updateBadge({
        statusState: getCheck.reason,
        unreadCount: state.unreadCount,
        totalCount: state.items.length,
        enabled: settings.enabled,
        dnd: isDndActive(settings, now),
      });
      if (!manual && getCheck.reason === 'auth') {
        await notifySessionProblemOnce(getCheck.reason, getCheck.message, settings);
      }
      return { ok: false, reason: getCheck.reason, message: getCheck.message };
    }

    const parsedForm = parseRelSscForm(getRes.html);
    if (!parsedForm.viewState) {
      throw new Error('ViewState do formulário JSF não encontrado na página do SGD.');
    }

    const availableOptions = {
      classificacao:
        parsedForm.options.classificacao.length > 0
          ? parsedForm.options.classificacao
          : state.availableOptions.classificacao,
      situacao:
        parsedForm.options.situacao.length > 0
          ? parsedForm.options.situacao
          : state.availableOptions.situacao,
      responsavel:
        parsedForm.options.responsavel.length > 0
          ? parsedForm.options.responsavel
          : state.availableOptions.responsavel,
    };

    const loggedUser =
      extractLoggedUser(getRes.html, availableOptions.responsavel) || state.loggedUser;

    const classLabelMap = new Map(
      availableOptions.classificacao.map((opt) => [String(opt.value), opt.label])
    );

    let currentViewState = parsedForm.viewState;
    const mergedByKey = new Map();
    const queryPlan = buildSituacaoQueryPlan(settings.situacoes, availableOptions.situacao);
    const totalSteps = selectedIds.length * queryPlan.length;
    let stepIndex = 0;

    const diagnostics = {
      at: now,
      via: `tab:${sgdTab.id}`,
      getStatus: getRes.status,
      getUrl: getRes.url,
      getHtmlLen: getRes.html.length,
      sistemasCount: (parsedForm.allCheckboxValues?.['relSscForm:sistemas'] || []).length,
      unidadesCount: (parsedForm.allCheckboxValues?.['relSscForm:unidades'] || []).length,
      viewStateLen: parsedForm.viewState.length,
      situacaoSent: (settings.situacoes || ['0']).join(','),
      periodoDias: settings.periodoDias,
      responsavelSent: String(settings.responsavelId),
      perClass: [],
    };

    for (let i = 0; i < selectedIds.length; i++) {
      const classId = selectedIds[i];
      const classNome = classLabelMap.get(classId) || `Classificação ${classId}`;

      for (let j = 0; j < queryPlan.length; j++) {
        stepIndex++;
        const step = queryPlan[j];
        const stepLabel = queryPlan.length > 1 ? `${classNome} · ${step.label}` : classNome;

        await chrome.storage.session.set({ checkHeartbeatAt: Date.now() });
        await setCheckingStatus(
          state.status,
          `Consultando ${stepLabel} (${stepIndex}/${totalSteps})…`
        );

        const body = buildSearchParams(parsedForm, {
          classificacaoId: classId,
          situacaoId: step.sgdSituacaoId,
          responsavelId: settings.responsavelId,
          periodoDias: settings.periodoDias,
          viewState: currentViewState,
        });

        const postRes = await postSgdViaTab(sgdTab.id, '/sgsc/faces/sscs.html', body);
        const postCheck = detectPageStatus(postRes.html);
        if (!postCheck.ok) {
          diagnostics.perClass.push({
            id: `${classId}:${step.sgdSituacaoId}`,
            nome: stepLabel,
            httpStatus: postRes.status,
            htmlLen: postRes.html.length,
            error: `${postCheck.reason}: ${postCheck.message}`,
          });
          if (
            postCheck.reason === 'rate_limit' ||
            postCheck.reason === 'waf' ||
            postCheck.reason === 'waf_challenge'
          ) {
            await chrome.storage.local.set({ availableOptions, loggedUser });
            return await applyRateLimitCooldown(
              state,
              postCheck.reason,
              postCheck.message,
              diagnostics
            );
          }
          const nextStatus = {
            ...state.status,
            state: postCheck.reason,
            message: postCheck.message,
            lastAttemptAt: now,
          };
          await chrome.storage.local.set({ status: nextStatus, availableOptions, loggedUser, diagnostics });
          await updateBadge({
            statusState: postCheck.reason,
            unreadCount: state.unreadCount,
            totalCount: state.items.length,
            enabled: settings.enabled,
            dnd: isDndActive(settings, now),
          });
          return { ok: false, reason: postCheck.reason, message: postCheck.message };
        }

        const nextViewState = extractViewState(postRes.html);
        if (nextViewState) {
          currentViewState = nextViewState;
        }

        const parsed = parseSolicitacoes(postRes.html, { id: classId, nome: classNome });
        let keptCount = 0;
        for (const item of parsed.items) {
          if (step.excludeClosedAndAnsweredClient && isConcluidaOuRespondidaCliente(item)) {
            continue;
          }
          if (step.allowedLabels && !step.allowedLabels.has(normalizeText(item.situacao))) {
            continue;
          }
          if (settings.excluirConcluidas && isSolicitacaoConcluida(item)) {
            continue;
          }
          if (settings.excluirPendentesDominio && isPendenteDominio(item)) {
            continue;
          }
          keptCount++;
          mergedByKey.set(item.key, item);
        }

        diagnostics.perClass.push({
          id: `${classId}:${step.sgdSituacaoId}`,
          nome: stepLabel,
          httpStatus: postRes.status,
          htmlLen: postRes.html.length,
          totalListed: parsed.totalListed,
          hasTableSorter: parsed.hasTableSorter,
          hasItensLabel: parsed.hasItensLabel,
          parsed: parsed.items.length,
          kept: keptCount,
          pageMessages: extractPageMessages(postRes.html),
        });

        if (stepIndex < totalSteps) {
          await sleep(pacingDelayMs());
        }
      }
    }

    await chrome.storage.session.set({ lastErrorNotifiedReason: '' });

    const currentItems = Array.from(mergedByKey.values()).sort((a, b) => {
      const timeA = a.ultimoTramiteMs || a.entradaMs || 0;
      const timeB = b.ultimoTramiteMs || b.entradaMs || 0;
      return timeB - timeA;
    });

    const latestState = await getState();
    const latestSettings = latestState.settings;
    const prevSnapshot = latestState.snapshot || {};
    const shouldNotify = latestState.initialized && !effectiveResetBaseline;
    const newEvents = [];
    const nextSnapshot = {};

    for (const item of currentItems) {
      const prev = prevSnapshot[item.key];
      const firstSeenAt = prev?.firstSeenAt || now;

      nextSnapshot[item.key] = {
        key: item.key,
        numero: item.numero,
        sscId: item.sscId,
        classificacaoId: item.classificacaoId,
        classificacaoNome: item.classificacaoNome,
        situacao: item.situacao,
        responsavel: item.responsavel,
        ultimoTramiteMs: item.ultimoTramiteMs || 0,
        qndTramites: item.qndTramites ?? 0,
        firstSeenAt,
      };

      if (shouldNotify && !latestState.mutedKeys?.[item.key]) {
        const withinScope = matchesNotifScope(item, latestSettings.notifScope, loggedUser);
        const hasNewTramite = Boolean(
          prev &&
          (
            (item.ultimoTramiteMs && prev.ultimoTramiteMs && item.ultimoTramiteMs > prev.ultimoTramiteMs) ||
            (Number.isFinite(item.qndTramites) && Number.isFinite(prev.qndTramites) && item.qndTramites > prev.qndTramites)
          )
        );

        const sitChanged = Boolean(
          prev && normalizeText(prev.situacao) !== normalizeText(item.situacao)
        );
        const sitChangedToActionable = Boolean(sitChanged && isRetornoAcionavel(item));

        if (!prev) {
          if (withinScope) {
            const changeDetail = item.situacao
              ? `Entrou como ${item.situacao}`
              : 'Nova solicitação na fila';
            newEvents.push({
              id: `${now}-${item.key}`,
              kind: 'entered',
              detectedAt: now,
              read: false,
              key: item.key,
              numero: item.numero,
              sscId: item.sscId,
              assunto: item.assunto,
              modulo: item.modulo,
              responsavel: item.responsavel,
              situacao: item.situacao,
              classificacaoId: item.classificacaoId,
              classificacaoNome: item.classificacaoNome,
              fromClassificacaoNome: null,
              changeDetail,
              critical: Boolean(item.critical),
              entradaMs: item.entradaMs,
              ultimoTramiteMs: item.ultimoTramiteMs,
              url: item.url,
            });
          }
        } else if (
          latestSettings.notificarAtribuidaAMim &&
          loggedUser &&
          !isMinhaSolicitacao(prev, loggedUser) &&
          isMinhaSolicitacao(item, loggedUser)
        ) {
          const changeDetail = prev.responsavel
            ? `De ${prev.responsavel} → você`
            : 'Sem responsável → você';
          newEvents.push({
            id: `${now}-${item.key}-assigned`,
            kind: 'assigned',
            detectedAt: now,
            read: false,
            key: item.key,
            numero: item.numero,
            sscId: item.sscId,
            assunto: item.assunto,
            modulo: item.modulo,
            responsavel: item.responsavel,
            situacao: item.situacao,
            classificacaoId: item.classificacaoId,
            classificacaoNome: item.classificacaoNome,
            fromClassificacaoNome: prev.classificacaoNome,
            changeDetail,
            critical: Boolean(item.critical),
            entradaMs: item.entradaMs,
            ultimoTramiteMs: item.ultimoTramiteMs,
            url: item.url,
          });
        } else if (
          latestSettings.notificarReclassificacaoInterna &&
          prev.classificacaoId !== item.classificacaoId &&
          withinScope
        ) {
          const changeDetail = `${prev.classificacaoNome || '?'} → ${item.classificacaoNome}`;
          newEvents.push({
            id: `${now}-${item.key}`,
            kind: 'moved',
            detectedAt: now,
            read: false,
            key: item.key,
            numero: item.numero,
            sscId: item.sscId,
            assunto: item.assunto,
            modulo: item.modulo,
            responsavel: item.responsavel,
            situacao: item.situacao,
            classificacaoId: item.classificacaoId,
            classificacaoNome: item.classificacaoNome,
            fromClassificacaoNome: prev.classificacaoNome,
            changeDetail,
            critical: Boolean(item.critical),
            entradaMs: item.entradaMs,
            ultimoTramiteMs: item.ultimoTramiteMs,
            url: item.url,
          });
        } else if ((hasNewTramite || sitChangedToActionable) && withinScope && isRetornoAcionavel(item)) {
          let changeDetail = 'Novo trâmite detectado';
          if (sitChanged) {
            changeDetail = `${prev.situacao || '?'} → ${item.situacao}`;
          } else if (
            Number.isFinite(item.qndTramites) &&
            Number.isFinite(prev.qndTramites) &&
            item.qndTramites > prev.qndTramites
          ) {
            const diff = item.qndTramites - prev.qndTramites;
            changeDetail = `+${diff} trâmite${diff > 1 ? 's' : ''}`;
          }
          newEvents.push({
            id: `${now}-${item.key}-upd`,
            kind: 'updated',
            detectedAt: now,
            read: false,
            key: item.key,
            numero: item.numero,
            sscId: item.sscId,
            assunto: item.assunto,
            modulo: item.modulo,
            responsavel: item.responsavel,
            situacao: item.situacao,
            classificacaoId: item.classificacaoId,
            classificacaoNome: item.classificacaoNome,
            fromClassificacaoNome: null,
            changeDetail,
            critical: Boolean(item.critical),
            entradaMs: item.entradaMs,
            ultimoTramiteMs: item.ultimoTramiteMs,
            url: item.url,
          });
        }
      }
    }

    const enrichedItems = currentItems.map((item) => {
      const snap = nextSnapshot[item.key];
      return {
        ...item,
        firstSeenAt: snap.firstSeenAt,
        isRecent: shouldNotify && now - snap.firstSeenAt < 2 * 60 * 60 * 1000 && !prevSnapshot[item.key],
      };
    });

    const nextAlerts = [...newEvents, ...(latestState.alerts || [])].slice(0, MAX_ALERTS);
    const nextUnreadCount = nextAlerts.filter((a) => !a.read).length;

    const nextStatus = {
      state: 'ok',
      message: `${enrichedItems.length} solicitação(ões) ativa(s) nas classificações monitoradas.`,
      lastAttemptAt: now,
      lastSuccessAt: now,
      totalCount: enrichedItems.length,
    };

    const keepPendingReset = Boolean(latestState.pendingBaselineReset && !effectiveResetBaseline);

    await chrome.storage.local.set({
      initialized: true,
      onboardingDone: true,
      snapshot: nextSnapshot,
      items: enrichedItems,
      alerts: nextAlerts,
      unreadCount: nextUnreadCount,
      status: nextStatus,
      availableOptions,
      loggedUser,
      pendingBaselineReset: keepPendingReset,
      cooldownUntil: 0,
      consecutiveRateLimits: 0,
      diagnostics,
    });
    if (latestState.cooldownUntil) {
      await syncAlarm(latestSettings, 0);
    }

    await updateBadge({
      statusState: 'ok',
      unreadCount: nextUnreadCount,
      totalCount: enrichedItems.length,
      enabled: latestSettings.enabled,
      dnd: isDndActive(latestSettings, now),
    });

    if (newEvents.length > 0) {
      await emitNotifications(newEvents, latestSettings);
    }

    return {
      ok: true,
      count: enrichedItems.length,
      newEventsCount: newEvents.length,
      baselineReset: !shouldNotify,
    };
  } catch (err) {
    const rawMsg = err?.message || 'falha de rede';
    const isTransientChannelClose = rawMsg.includes('message channel closed before a response was received');
    if (isTransientChannelClose) {
      console.warn('[SGD Monitor] Aba do SGD navegou/recarregou durante a verificação; aguardando próximo ciclo.');
      const state = await getState();
      await chrome.storage.local.set({
        status: {
          ...state.status,
          state: state.status.lastSuccessAt ? 'ok' : 'idle',
          message: state.status.lastSuccessAt
            ? state.status.message
            : 'Aguardando próxima verificação…',
          lastAttemptAt: Date.now(),
        },
      });
      return { skipped: true, reason: 'tab-navigated' };
    }

    console.error('[SGD Monitor] Erro ao verificar SGD:', err);
    const state = await getState();
    const message = `Erro na consulta ao SGD: ${rawMsg}`;
    await chrome.storage.local.set({
      status: {
        ...state.status,
        state: 'error',
        message,
        lastAttemptAt: Date.now(),
      },
      diagnostics: {
        at: Date.now(),
        getStatus: 0,
        getUrl: SGD_LIST_URL,
        getHtmlLen: 0,
        sistemasCount: 0,
        unidadesCount: 0,
        viewStateLen: 0,
        situacaoSent: (state.settings?.situacoes || ['0']).join(','),
        responsavelSent: String(state.settings?.responsavelId ?? ''),
        perClass: [{ id: '-', nome: 'Exceção', httpStatus: 0, error: message }],
      },
    });
    await updateBadge({
      statusState: 'error',
      unreadCount: state.unreadCount,
      totalCount: state.items.length,
      enabled: state.settings.enabled,
      dnd: isDndActive(state.settings),
    });
    return { ok: false, reason: 'error', message };
  } finally {
    await cleanupTabBridge(activeTabId);
    await chrome.storage.session.set({ isChecking: false });
  }
}

async function markAlertsRead(alertId = null) {
  const state = await getState();
  const nextAlerts = (state.alerts || []).map((a) =>
    alertId === null || a.id === alertId ? { ...a, read: true } : a
  );
  const nextUnread = nextAlerts.filter((a) => !a.read).length;
  await chrome.storage.local.set({ alerts: nextAlerts, unreadCount: nextUnread });
  await updateBadge({
    statusState: state.status.state,
    unreadCount: nextUnread,
    totalCount: state.items.length,
    enabled: state.settings.enabled,
    dnd: isDndActive(state.settings),
  });
}

async function sendTestNotification() {
  const state = await getState();
  const sampleItem = state.items?.[0];

  if (state.settings.mostrarToastsLaterais !== false) {
    await pushVisibleToasts([
      {
        id: `test-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        kind: 'entered',
        detectedAt: Date.now(),
        entradaMs: Date.now(),
        numero: sampleItem?.numero || '4574637',
        assunto: sampleItem?.assunto || 'Teste do popup lateral — clique para abrir a solicitação',
        modulo: sampleItem?.modulo || 'SGD',
        situacao: sampleItem?.situacao || 'Sem Análise',
        responsavel: sampleItem?.responsavel || '',
        classificacaoId: sampleItem?.classificacaoId || '11',
        classificacaoNome: sampleItem?.classificacaoNome || 'RELATÓRIO',
        url: sampleItem?.url || SGD_LIST_URL,
      },
    ]);
  }

  const sgdTabsCount = await syncBridgeOnAllSgdTabs();

  try {
    const iconUrl = chrome.runtime.getURL('icons/icon-128.png');
    const notifId = `sgd-test-${Date.now()}`;
    const { notifUrls = {} } = await chrome.storage.local.get({ notifUrls: {} });
    notifUrls[notifId] = { url: sampleItem?.url || SGD_LIST_URL, alertId: null };
    await chrome.storage.local.set({ notifUrls });

    await chrome.notifications.create(notifId, {
      type: 'basic',
      iconUrl,
      title: 'SGD Monitor: teste de notificação',
      message: 'As notificações estão ativas! Ao detectar novas solicitações, você será avisado aqui.',
      priority: 2,
    });
  } catch (err) {
    console.warn('[SGD Monitor] Notificação nativa indisponível:', err);
  }

  if (state.settings.somAtivo) {
    try {
      await ensureOffscreenDocument();
      await chrome.runtime.sendMessage({ type: 'PLAY_CHIME' });
    } catch {
      // Ignore audio errors
    }
  }
  return { sgdTabsCount };
}

function computeDndUntil(mode) {
  if (!mode || mode === 0 || mode === 'off') return 0;
  if (mode === 'end_of_day') {
    const end = new Date();
    end.setHours(23, 59, 59, 999);
    return end.getTime();
  }
  const mins = Number(mode);
  if (!Number.isFinite(mins) || mins <= 0) return 0;
  return Date.now() + mins * 60_000;
}

// === Top-level synchronous event listener registration (MV3 required) ===

chrome.runtime.onInstalled.addListener(async () => {
  const state = await getState();
  await chrome.storage.local.set({
    settings: state.settings,
    uiPrefs: state.uiPrefs,
    onboardingDone: state.onboardingDone,
    availableOptions: state.availableOptions,
  });
  await syncAlarm(state.settings, state.cooldownUntil);
  await syncDndAlarm(state.settings.dndUntil);
  await syncUpdateAlarm();
  await updateBadge({
    statusState: state.status.state,
    unreadCount: state.unreadCount,
    totalCount: state.items.length,
    enabled: state.settings.enabled,
    dnd: isDndActive(state.settings),
  });
  await syncBridgeOnAllSgdTabs();
  if (state.onboardingDone && state.settings.enabled && state.settings.classificacoes.length > 0) {
    await runCheck({ manual: false });
  }
});

chrome.runtime.onStartup.addListener(async () => {
  const state = await getState();
  await syncAlarm(state.settings, state.cooldownUntil);
  await syncDndAlarm(state.settings.dndUntil);
  await syncUpdateAlarm();
  await updateBadge({
    statusState: state.status.state,
    unreadCount: state.unreadCount,
    totalCount: state.items.length,
    enabled: state.settings.enabled,
    dnd: isDndActive(state.settings),
  });
  await syncBridgeOnAllSgdTabs();
  if (state.onboardingDone && state.settings.enabled && state.settings.classificacoes.length > 0) {
    await runCheck({ manual: false });
  }
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === ALARM_NAME) {
    await runCheck({ manual: false });
    return;
  }
  if (alarm.name === UPDATE_ALARM_NAME) {
    await checkForUpdates({ force: false });
    return;
  }
  if (alarm.name === DND_ALARM_NAME) {
    const state = await getState();
    if (state.settings.dndUntil > 0 && state.settings.dndUntil <= Date.now()) {
      const nextSettings = { ...state.settings, dndUntil: 0 };
      await chrome.storage.local.set({ settings: nextSettings });
      await updateBadge({
        statusState: state.status.state,
        unreadCount: state.unreadCount,
        totalCount: state.items.length,
        enabled: nextSettings.enabled,
        dnd: false,
      });
      await syncBridgeOnAllSgdTabs();
    }
  }
});

chrome.tabs.onUpdated.addListener(async (_tabId, changeInfo, tab) => {
  if (
    changeInfo.status !== 'complete' ||
    !tab?.url?.includes('https://sgd.dominiosistemas.com.br/sgsc/faces/sscs.html')
  ) {
    return;
  }
  try {
    const state = await getState();
    if (
      state.cooldownUntil > Date.now() &&
      ['waf', 'waf_challenge', 'auth'].includes(state.status?.state)
    ) {
      await chrome.storage.local.set({
        cooldownUntil: 0,
        consecutiveRateLimits: 0,
      });
      await syncAlarm(state.settings, 0);
    }
  } catch {
    // Ignore transient tab/storage errors
  }
});

if (typeof chrome.idle?.setDetectionInterval === 'function') {
  chrome.idle.setDetectionInterval(300);
}

if (chrome.idle?.onStateChanged) {
  chrome.idle.onStateChanged.addListener(async (newState) => {
    try {
      const { lastIdleState = 'active' } = await chrome.storage.session.get({
        lastIdleState: 'active',
      });
      await chrome.storage.session.set({ lastIdleState: newState });

      if (newState === 'active' && lastIdleState !== 'active') {
        const state = await getState();
        if (
          state.settings.enabled &&
          state.settings.pausarQuandoOcioso &&
          state.settings.classificacoes.length > 0 &&
          (!state.cooldownUntil || Date.now() >= state.cooldownUntil)
        ) {
          await runCheck({ manual: false });
        }
      }
    } catch {
      // Ignore idle handler errors
    }
  });
}

chrome.notifications.onClicked.addListener(async (notifId) => {
  try {
    const { notifUrls = {} } = await chrome.storage.local.get({ notifUrls: {} });
    const meta = notifUrls[notifId];
    const targetUrl = meta?.url || SGD_LIST_URL;
    if (meta?.alertId) {
      await markAlertsRead(meta.alertId);
      await dismissVisibleToast(meta.alertId);
    }
    await openOrFocusSscTab(targetUrl);
    await chrome.notifications.clear(notifId);
  } catch (err) {
    console.error('[SGD Monitor] Erro ao abrir notificação:', err);
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      switch (message?.type) {
        case 'GET_STATE': {
          const state = await getState();
          const { isChecking = false } = await chrome.storage.session.get({ isChecking: false });
          sendResponse({ ok: true, state, isChecking });
          break;
        }
        case 'CHECK_NOW': {
          const sessionData = await chrome.storage.session.get({
            isChecking: false,
            checkStartedAt: 0,
            checkHeartbeatAt: 0,
          });
          const runningNow = isCheckLockActive(sessionData);
          if (!runningNow) {
            runCheck({
              manual: true,
              resetBaseline: Boolean(message.resetBaseline),
            });
          }
          const state = await getState();
          sendResponse({ ok: true, alreadyRunning: runningNow, state });
          break;
        }
        case 'SAVE_SETTINGS': {
          const prevState = await getState();
          const nextSettings = sanitizeSettings(
            { ...prevState.settings, ...(message.settings || {}) },
            prevState.settings
          );

          const filtersChanged =
            JSON.stringify([...(prevState.settings.classificacoes || [])].sort()) !==
              JSON.stringify([...(nextSettings.classificacoes || [])].sort()) ||
            JSON.stringify([...(prevState.settings.situacoes || [])].sort()) !==
              JSON.stringify([...(nextSettings.situacoes || [])].sort()) ||
            Number(prevState.settings.periodoDias) !== Number(nextSettings.periodoDias) ||
            String(prevState.settings.responsavelId) !== String(nextSettings.responsavelId) ||
            Boolean(prevState.settings.excluirConcluidas) !== Boolean(nextSettings.excluirConcluidas) ||
            Boolean(prevState.settings.excluirPendentesDominio) !==
              Boolean(nextSettings.excluirPendentesDominio);

          const sessionData = await chrome.storage.session.get({
            isChecking: false,
            checkStartedAt: 0,
            checkHeartbeatAt: 0,
          });
          const runningNow = isCheckLockActive(sessionData);

          const payload = {
            settings: nextSettings,
            onboardingDone: Boolean(
              message.completeOnboarding || prevState.onboardingDone || nextSettings.classificacoes.length > 0
            ),
            pendingBaselineReset:
              prevState.pendingBaselineReset || filtersChanged || Boolean(message.resetBaseline),
          };
          if (!nextSettings.mostrarToastsLaterais) {
            payload.visibleToasts = [];
          }

          await chrome.storage.local.set(payload);
          await syncAlarm(nextSettings, prevState.cooldownUntil);

          if (!runningNow && message.recheck !== false && nextSettings.enabled && nextSettings.classificacoes.length > 0) {
            runCheck({ manual: true });
          } else if (!runningNow) {
            await updateBadge({
              statusState: prevState.status.state,
              unreadCount: prevState.unreadCount,
              totalCount: prevState.items.length,
              enabled: nextSettings.enabled,
              dnd: isDndActive(nextSettings),
            });
          }

          const state = await getState();
          sendResponse({
            ok: true,
            state,
            filtersChanged,
            appliedOnNextUpdate: runningNow,
          });
          break;
        }
        case 'SET_DND': {
          const prevState = await getState();
          const dndUntil = computeDndUntil(message.mode);
          const nextSettings = { ...prevState.settings, dndUntil };
          await chrome.storage.local.set({ settings: nextSettings });
          await syncDndAlarm(dndUntil);
          await updateBadge({
            statusState: prevState.status.state,
            unreadCount: prevState.unreadCount,
            totalCount: prevState.items.length,
            enabled: nextSettings.enabled,
            dnd: isDndActive(nextSettings),
          });
          const state = await getState();
          sendResponse({ ok: true, state });
          break;
        }
        case 'SAVE_UI_PREFS': {
          const prevState = await getState();
          const nextPrefs = { ...prevState.uiPrefs, ...(message.uiPrefs || {}) };
          await chrome.storage.local.set({ uiPrefs: nextPrefs });
          sendResponse({ ok: true, uiPrefs: nextPrefs });
          break;
        }
        case 'IMPORT_SETTINGS': {
          const prevState = await getState();
          const imported = sanitizeSettings(message.settings || {}, DEFAULT_SETTINGS);
          if (imported.classificacoes.length === 0) {
            sendResponse({ ok: false, error: 'O arquivo não contém nenhuma classificação selecionada.' });
            break;
          }
          await chrome.storage.local.set({
            settings: imported,
            onboardingDone: true,
            pendingBaselineReset: true,
          });
          await syncAlarm(imported, 0);

          const sessionData = await chrome.storage.session.get({
            isChecking: false,
            checkStartedAt: 0,
            checkHeartbeatAt: 0,
          });
          const runningNow = isCheckLockActive(sessionData);
          if (!runningNow && imported.enabled) {
            runCheck({ manual: true });
          }

          const state = await getState();
          sendResponse({ ok: true, state, appliedOnNextUpdate: runningNow });
          break;
        }
        case 'MARK_ALERTS_READ': {
          await markAlertsRead(message.alertId ?? null);
          const state = await getState();
          sendResponse({ ok: true, state });
          break;
        }
        case 'REMOVE_ALERT': {
          const alertId = String(message.alertId || '');
          const stateBefore = await getState();
          const nextAlerts = (stateBefore.alerts || []).filter((a) => String(a.id) !== alertId);
          const nextToasts = (stateBefore.visibleToasts || []).filter((t) => String(t.id) !== alertId);
          const nextUnread = nextAlerts.filter((a) => !a.read).length;
          await chrome.storage.local.set({
            alerts: nextAlerts,
            visibleToasts: nextToasts,
            unreadCount: nextUnread,
          });
          if (alertId && !alertId.startsWith('test-')) {
            try {
              await chrome.notifications.clear(`sgd-ev-${alertId}`);
            } catch {
              // Ignore
            }
          }
          await updateBadge({
            statusState: stateBefore.status.state,
            unreadCount: nextUnread,
            totalCount: stateBefore.items.length,
            enabled: stateBefore.settings.enabled,
            dnd: isDndActive(stateBefore.settings),
          });
          const state = await getState();
          sendResponse({ ok: true, state });
          break;
        }
        case 'CLEAR_ALERTS': {
          const stateBefore = await getState();
          await chrome.storage.local.set({ alerts: [], visibleToasts: [], unreadCount: 0 });
          await clearAllChromeNotifications();
          await updateBadge({
            statusState: stateBefore.status.state,
            unreadCount: 0,
            totalCount: stateBefore.items.length,
            enabled: stateBefore.settings.enabled,
            dnd: isDndActive(stateBefore.settings),
          });
          const state = await getState();
          sendResponse({ ok: true, state });
          break;
        }
        case 'TEST_NOTIFICATION': {
          const res = await sendTestNotification();
          sendResponse({ ok: true, ...res });
          break;
        }
        case 'TOAST_CLICKED': {
          if (message.alertId && !String(message.alertId).startsWith('test-')) {
            await markAlertsRead(message.alertId);
            try {
              await chrome.notifications.clear(`sgd-ev-${message.alertId}`);
            } catch {
              // Ignore
            }
          }
          await dismissVisibleToast(message.alertId);
          await openOrFocusSscTab(message.url || SGD_LIST_URL);
          sendResponse({ ok: true });
          break;
        }
        case 'TOAST_DISMISSED': {
          if (message.alertId && !String(message.alertId).startsWith('test-')) {
            await markAlertsRead(message.alertId);
            try {
              await chrome.notifications.clear(`sgd-ev-${message.alertId}`);
            } catch {
              // Ignore
            }
          }
          await dismissVisibleToast(message.alertId);
          sendResponse({ ok: true });
          break;
        }
        case 'DISMISS_ALL_TOASTS': {
          await markAlertsRead(null);
          await clearAllChromeNotifications();
          await chrome.storage.local.set({ visibleToasts: [] });
          sendResponse({ ok: true });
          break;
        }
        case 'TOGGLE_MUTE_SSC': {
          const key = String(message.key || '');
          if (!key) {
            sendResponse({ ok: false, error: 'Chave inválida.' });
            break;
          }
          const prev = await getState();
          const mutedKeys = { ...(prev.mutedKeys || {}) };
          if (mutedKeys[key]) delete mutedKeys[key];
          else mutedKeys[key] = true;
          await chrome.storage.local.set({ mutedKeys });
          const state = await getState();
          sendResponse({ ok: true, state });
          break;
        }
        case 'CLEAR_MUTED_SSCS': {
          await chrome.storage.local.set({ mutedKeys: {} });
          const state = await getState();
          sendResponse({ ok: true, state });
          break;
        }
        case 'TOGGLE_PIN_SSC': {
          const key = String(message.key || '');
          if (!key) {
            sendResponse({ ok: false, error: 'Chave inválida.' });
            break;
          }
          const prev = await getState();
          const pinnedKeys = { ...(prev.pinnedKeys || {}) };
          if (pinnedKeys[key]) delete pinnedKeys[key];
          else pinnedKeys[key] = true;
          await chrome.storage.local.set({ pinnedKeys });
          const state = await getState();
          sendResponse({ ok: true, state });
          break;
        }
        case 'SET_SSC_NOTE': {
          const key = String(message.key || '');
          if (!key) {
            sendResponse({ ok: false, error: 'Chave inválida.' });
            break;
          }
          const note = String(message.note || '').trim().slice(0, 180);
          const prev = await getState();
          const notesByKey = { ...(prev.notesByKey || {}) };
          if (note) notesByKey[key] = note;
          else delete notesByKey[key];
          await chrome.storage.local.set({ notesByKey });
          const state = await getState();
          sendResponse({ ok: true, state });
          break;
        }
        case 'SAVE_PROFILE': {
          const name = String(message.name || '').trim().slice(0, 32);
          if (!name) {
            sendResponse({ ok: false, error: 'Informe um nome para o perfil.' });
            break;
          }
          const prev = await getState();
          const { dndUntil, ...exportable } = prev.settings;
          const normName = normalizeText(name);
          let profiles = Array.isArray(prev.savedProfiles) ? [...prev.savedProfiles] : [];
          const existingIdx = profiles.findIndex((p) => normalizeText(p.name) === normName);
          if (existingIdx >= 0) {
            profiles[existingIdx] = { ...profiles[existingIdx], name, settings: exportable };
          } else {
            profiles.push({ id: String(Date.now()), name, settings: exportable });
            if (profiles.length > 8) profiles = profiles.slice(-8);
          }
          await chrome.storage.local.set({ savedProfiles: profiles });
          const state = await getState();
          sendResponse({ ok: true, state });
          break;
        }
        case 'APPLY_PROFILE': {
          const profileId = String(message.profileId || '');
          const prev = await getState();
          const found = (prev.savedProfiles || []).find((p) => String(p.id) === profileId);
          if (!found) {
            sendResponse({ ok: false, error: 'Perfil não encontrado.' });
            break;
          }
          const nextSettings = sanitizeSettings(found.settings || {}, DEFAULT_SETTINGS);
          await chrome.storage.local.set({
            settings: nextSettings,
            onboardingDone: true,
            pendingBaselineReset: true,
          });
          await syncAlarm(nextSettings, 0);
          await syncDndAlarm(nextSettings.dndUntil);
          const sessionData = await chrome.storage.session.get({
            isChecking: false,
            checkStartedAt: 0,
            checkHeartbeatAt: 0,
          });
          const runningNow = isCheckLockActive(sessionData);
          if (!runningNow && nextSettings.enabled && nextSettings.classificacoes.length > 0) {
            runCheck({ manual: true });
          }
          const state = await getState();
          sendResponse({ ok: true, state, appliedOnNextUpdate: runningNow });
          break;
        }
        case 'DELETE_PROFILE': {
          const profileId = String(message.profileId || '');
          const prev = await getState();
          const savedProfiles = (prev.savedProfiles || []).filter((p) => String(p.id) !== profileId);
          await chrome.storage.local.set({ savedProfiles });
          const state = await getState();
          sendResponse({ ok: true, state });
          break;
        }
        case 'OPEN_URL': {
          await openOrFocusSscTab(message.url || SGD_LIST_URL);
          sendResponse({ ok: true });
          break;
        }
        case 'CHECK_UPDATES': {
          const res = await checkForUpdates({ force: true });
          sendResponse(res);
          break;
        }
        case 'FOCUS_OR_OPEN_SGD': {
          const tabs = (await chrome.tabs.query({ url: 'https://sgd.dominiosistemas.com.br/*' })).filter(
            (t) => t.id !== undefined
          );
          const targetTab =
            tabs.find((t) => t.url && t.url.includes('/sgsc/faces/sscs.html')) || tabs[0];
          if (targetTab) {
            if (targetTab.windowId !== undefined) {
              await chrome.windows.update(targetTab.windowId, { focused: true });
            }
            await chrome.tabs.update(targetTab.id, { active: true });
          } else {
            await chrome.tabs.create({ url: SGD_LIST_URL });
          }
          sendResponse({ ok: true });
          break;
        }
        default:
          sendResponse({ ok: false, error: 'Tipo de mensagem desconhecido.' });
      }
    } catch (err) {
      sendResponse({ ok: false, error: err?.message || String(err) });
    }
  })();
  return true;
});
