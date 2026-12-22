import {
  SGD_LIST_URL,
  SITUACAO_NAO_CONCLUIDAS,
  getClassificacaoTone,
  getSlaLevel,
  isMinhaSolicitacao,
  isSolicitacaoNova,
  normalizeText,
} from '../lib/constants.js';

const DAYS_DEF = [
  { v: 0, t: 'Dom' },
  { v: 1, t: 'Seg' },
  { v: 2, t: 'Ter' },
  { v: 3, t: 'Qua' },
  { v: 4, t: 'Qui' },
  { v: 5, t: 'Sex' },
  { v: 6, t: 'Sáb' },
];

let currentState = null;
let activeClassFilter = 'all';
let searchTerm = '';
let onlyNovos = false;
let onlyMinhas = false;
let onlyUnassigned = false;
let onlySla = false;
let moduleFilter = 'all';
let sortOrder = 'recent';
let editingNoteKey = null;
let lastVisibleItems = [];
let selectedDays = [1, 2, 3, 4, 5];
let isBusy = false;

const els = {
  statusDot: document.getElementById('statusDot'),
  statusText: document.getElementById('statusText'),
  toggleEnabled: document.getElementById('toggleEnabled'),
  btnDnd: document.getElementById('btnDnd'),
  dndMenu: document.getElementById('dndMenu'),
  btnDndOff: document.getElementById('btnDndOff'),
  btnRefresh: document.getElementById('btnRefresh'),
  btnOpenSgd: document.getElementById('btnOpenSgd'),
  onboardingView: document.getElementById('onboardingView'),
  onbClassCheckboxes: document.getElementById('onbClassCheckboxes'),
  onbSituacao: document.getElementById('onbSituacao'),
  onbError: document.getElementById('onbError'),
  btnOnbStart: document.getElementById('btnOnbStart'),
  btnOnbImport: document.getElementById('btnOnbImport'),
  mainView: document.getElementById('mainView'),
  banner: document.getElementById('banner'),
  bannerTitle: document.getElementById('bannerTitle'),
  bannerMessage: document.getElementById('bannerMessage'),
  btnBannerAction: document.getElementById('btnBannerAction'),
  tabs: Array.from(document.querySelectorAll('.tab')),
  panels: {
    list: document.getElementById('panel-list'),
    alerts: document.getElementById('panel-alerts'),
    settings: document.getElementById('panel-settings'),
  },
  subtabs: Array.from(document.querySelectorAll('.subtab')),
  subpanels: {
    filters: document.getElementById('subpanel-filters'),
    alerts: document.getElementById('subpanel-alerts'),
    visual: document.getElementById('subpanel-visual'),
  },
  tabListCount: document.getElementById('tabListCount'),
  tabAlertsCount: document.getElementById('tabAlertsCount'),
  classPills: document.getElementById('classPills'),
  btnToggleClassPicker: document.getElementById('btnToggleClassPicker'),
  inlineClassPicker: document.getElementById('inlineClassPicker'),
  inlineClassCheckboxes: document.getElementById('inlineClassCheckboxes'),
  btnInlineSelectAll: document.getElementById('btnInlineSelectAll'),
  btnInlineClearAll: document.getElementById('btnInlineClearAll'),
  btnInlineApply: document.getElementById('btnInlineApply'),
  inlinePickerError: document.getElementById('inlinePickerError'),
  searchInput: document.getElementById('searchInput'),
  selectModulo: document.getElementById('selectModulo'),
  filterNovos: document.getElementById('filterNovos'),
  novosCount: document.getElementById('novosCount'),
  filterMinhas: document.getElementById('filterMinhas'),
  minhasCount: document.getElementById('minhasCount'),
  filterUnassigned: document.getElementById('filterUnassigned'),
  unassignedCount: document.getElementById('unassignedCount'),
  filterSla: document.getElementById('filterSla'),
  slaCount: document.getElementById('slaCount'),
  selectSort: document.getElementById('selectSort'),
  queueSummary: document.getElementById('queueSummary'),
  queueSummaryHead: document.getElementById('queueSummaryHead'),
  queueSummaryBody: document.getElementById('queueSummaryBody'),
  itemsList: document.getElementById('itemsList'),
  alertsSummary: document.getElementById('alertsSummary'),
  alertsList: document.getElementById('alertsList'),
  btnMarkAllRead: document.getElementById('btnMarkAllRead'),
  btnClearAlerts: document.getElementById('btnClearAlerts'),
  settingsForm: document.getElementById('settingsForm'),
  classCheckboxes: document.getElementById('classCheckboxes'),
  btnSettingsSelectAll: document.getElementById('btnSettingsSelectAll'),
  btnSettingsClearAll: document.getElementById('btnSettingsClearAll'),
  situacoesCount: document.getElementById('situacoesCount'),
  btnSitTodas: document.getElementById('btnSitTodas'),
  btnSitLimpar: document.getElementById('btnSitLimpar'),
  situacaoSearch: document.getElementById('situacaoSearch'),
  situacaoCheckboxes: document.getElementById('situacaoCheckboxes'),
  selectResponsavel: document.getElementById('selectResponsavel'),
  selectInterval: document.getElementById('selectInterval'),
  selectPeriodoDias: document.getElementById('selectPeriodoDias'),
  selectNotifScope: document.getElementById('selectNotifScope'),
  checkNotificarAtribuida: document.getElementById('checkNotificarAtribuida'),
  checkNotificarMovidas: document.getElementById('checkNotificarMovidas'),
  checkExcluirConcluidas: document.getElementById('checkExcluirConcluidas'),
  checkExcluirPendentesDominio: document.getElementById('checkExcluirPendentesDominio'),
  checkSomAtivo: document.getElementById('checkSomAtivo'),
  checkPausarOcioso: document.getElementById('checkPausarOcioso'),
  inputSlaWarn: document.getElementById('inputSlaWarn'),
  inputSlaCrit: document.getElementById('inputSlaCrit'),
  checkHorarioAtivo: document.getElementById('checkHorarioAtivo'),
  scheduleFields: document.getElementById('scheduleFields'),
  inputHorarioInicio: document.getElementById('inputHorarioInicio'),
  inputHorarioFim: document.getElementById('inputHorarioFim'),
  daysButtons: document.getElementById('daysButtons'),
  selectTema: document.getElementById('selectTema'),
  selectToastAutoClose: document.getElementById('selectToastAutoClose'),
  checkBotaoFlutuante: document.getElementById('checkBotaoFlutuante'),
  checkToastsLaterais: document.getElementById('checkToastsLaterais'),
  rateLimitTip: document.getElementById('rateLimitTip'),
  settingsFeedback: document.getElementById('settingsFeedback'),
  btnSaveSettings: document.getElementById('btnSaveSettings'),
  btnTestNotif: document.getElementById('btnTestNotif'),
  inputProfileName: document.getElementById('inputProfileName'),
  btnSaveProfile: document.getElementById('btnSaveProfile'),
  savedProfilesList: document.getElementById('savedProfilesList'),
  mutedSummaryRow: document.getElementById('mutedSummaryRow'),
  mutedSummaryText: document.getElementById('mutedSummaryText'),
  btnClearMuted: document.getElementById('btnClearMuted'),
  btnExportProfile: document.getElementById('btnExportProfile'),
  btnImportProfile: document.getElementById('btnImportProfile'),
  importFileInput: document.getElementById('importFileInput'),
  diagOutput: document.getElementById('diagOutput'),
  btnCopyDiag: document.getElementById('btnCopyDiag'),
  btnCheckUpdates: document.getElementById('btnCheckUpdates'),
  btnUpdateBadge: document.getElementById('btnUpdateBadge'),
  footerInfo: document.getElementById('footerInfo'),
  footerVer: document.getElementById('footerVer'),
};

function formatRelativeTime(ms, now = Date.now()) {
  if (!ms) return '';
  const diffMs = Math.max(0, now - ms);
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'agora';
  if (mins < 60) return `há ${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `há ${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `há ${days}d`;
  return formatDateTime(ms);
}

function formatDateTime(ms) {
  if (!ms) return '—';
  return new Date(ms).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatTimeOnly(ms) {
  if (!ms) return '—';
  return new Date(ms).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function applyTheme(tema) {
  let dark = false;
  if (tema === 'dark') dark = true;
  else if (tema === 'light') dark = false;
  else dark = Boolean(globalThis.matchMedia?.('(prefers-color-scheme: dark)')?.matches);
  document.body.classList.toggle('dark', dark);
}

async function sendMessage(payload) {
  return await chrome.runtime.sendMessage(payload);
}

async function persistUiPrefs() {
  try {
    await sendMessage({
      type: 'SAVE_UI_PREFS',
      uiPrefs: {
        activeClassFilter,
        onlyNovos,
        onlyMinhas,
        onlyUnassigned,
        onlySla,
        moduleFilter,
        sortOrder,
      },
    });
  } catch {
    // Ignore persistence errors
  }
}

function setBusy(busy) {
  isBusy = busy;
  els.btnRefresh.classList.toggle('spinning', busy);
  els.btnRefresh.title = busy ? 'Atualização em andamento…' : 'Verificar SGD agora';
}

function renderClassCheckboxGrid(container, options, selectedIds) {
  const selectedSet = new Set((selectedIds || []).map(String));
  container.replaceChildren();
  for (const opt of options || []) {
    const label = document.createElement('label');
    label.className = 'class-check';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = String(opt.value);
    input.checked = selectedSet.has(String(opt.value));
    const span = document.createElement('span');
    span.textContent = opt.label;
    label.append(input, span);
    container.appendChild(label);
  }
}

function setAllCheckboxes(container, checked) {
  for (const input of container.querySelectorAll('input[type="checkbox"]')) {
    input.checked = checked;
  }
}

function getCheckedValues(container) {
  return Array.from(container.querySelectorAll('input[type="checkbox"]:checked')).map(
    (el) => el.value
  );
}

function setInlinePickerOpen(open) {
  els.inlineClassPicker.classList.toggle('hidden', !open);
  els.btnToggleClassPicker.setAttribute('aria-expanded', String(open));
  const labelSpan = els.btnToggleClassPicker.querySelector('span');
  if (labelSpan) labelSpan.textContent = open ? 'Fechar' : 'Editar';
  els.inlinePickerError.classList.add('hidden');
}

function showFeedback(text, isError = false) {
  els.settingsFeedback.textContent = text;
  els.settingsFeedback.classList.remove('hidden', 'error');
  if (isError) els.settingsFeedback.classList.add('error');
}

function clearFeedback() {
  els.settingsFeedback.classList.add('hidden');
}

function isDndActive(settings) {
  return Number(settings?.dndUntil || 0) > Date.now();
}

function renderOnboardingOrMain() {
  if (!currentState) return;
  const showOnboarding = !currentState.onboardingDone;
  els.onboardingView.classList.toggle('hidden', !showOnboarding);
  els.mainView.classList.toggle('hidden', showOnboarding);

  if (showOnboarding) {
    renderClassCheckboxGrid(
      els.onbClassCheckboxes,
      currentState.availableOptions?.classificacao || [],
      currentState.settings?.classificacoes || []
    );
  }
}

function renderHeaderAndBanner() {
  if (!currentState) return;
  const { settings, status, unreadCount, items } = currentState;
  const dnd = isDndActive(settings);

  applyTheme(settings.tema);
  els.toggleEnabled.checked = Boolean(settings.enabled);
  els.btnDnd.classList.toggle('active-dnd', dnd);
  els.btnDndOff.classList.toggle('hidden', !dnd);
  els.btnDnd.title = dnd
    ? `Silenciado até ${formatTimeOnly(settings.dndUntil)}`
    : 'Não Perturbe (Silenciar alertas)';

  els.tabListCount.textContent = String(items.length);
  els.tabAlertsCount.textContent = String(unreadCount > 0 ? unreadCount : currentState.alerts.length);
  els.tabAlertsCount.className = 'tab-count ' + (unreadCount > 0 ? 'alert' : 'muted');

  els.statusDot.className = 'status-dot';
  if (status.state === 'checking') {
    els.statusDot.classList.add('checking');
    els.statusText.textContent = status.message || 'Consultando SGD…';
  } else if (!settings.enabled) {
    els.statusDot.classList.add('idle');
    els.statusText.textContent = 'Monitoramento pausado';
  } else if (dnd) {
    els.statusDot.classList.add('warn');
    els.statusText.textContent = `Silenciado até ${formatTimeOnly(settings.dndUntil)}`;
  } else if (status.state === 'outside_hours') {
    els.statusDot.classList.add('idle');
    els.statusText.textContent = `Fora do expediente (${settings.horarioInicio}–${settings.horarioFim})`;
  } else if (status.state === 'idle_paused') {
    els.statusDot.classList.add('idle');
    els.statusText.textContent = 'Pausado (PC ocioso)';
  } else if (status.state === 'ok') {
    els.statusDot.classList.add('ok');
    const last = status.lastSuccessAt ? `Atualizado às ${formatTimeOnly(status.lastSuccessAt)}` : 'Conectado';
    els.statusText.textContent = `${last} · a cada ${settings.intervalMinutes} min`;
  } else if (
    status.state === 'auth' ||
    status.state === 'waf' ||
    status.state === 'waf_challenge' ||
    status.state === 'rate_limit' ||
    status.state === 'no_tab' ||
    status.state === 'empty'
  ) {
    els.statusDot.classList.add('warn');
    els.statusText.textContent =
      status.state === 'waf'
        ? 'CAPTCHA ativo no SGD'
        : status.state === 'waf_challenge'
          ? 'Renovação de sessão no SGD'
          : status.state === 'rate_limit'
            ? 'Pausa automática (Erro 429)'
            : status.state === 'no_tab'
              ? 'Abra uma aba do SGD'
              : status.state === 'empty'
                ? 'Resposta vazia do SGD'
                : 'Sessão expirada no SGD';
  } else if (status.state === 'error') {
    els.statusDot.classList.add('error');
    els.statusText.textContent = 'Erro na última verificação';
  } else {
    els.statusDot.classList.add('idle');
    els.statusText.textContent = 'Aguardando verificação…';
  }

  if (
    status.state === 'auth' ||
    status.state === 'waf' ||
    status.state === 'waf_challenge' ||
    status.state === 'rate_limit' ||
    status.state === 'no_tab' ||
    status.state === 'empty' ||
    status.state === 'error'
  ) {
    els.banner.classList.remove('hidden', 'error');
    if (status.state === 'error') els.banner.classList.add('error');
    els.bannerTitle.textContent =
      status.state === 'waf'
        ? 'Verificação humana no SGD'
        : status.state === 'waf_challenge'
          ? 'Renovação de sessão no SGD'
          : status.state === 'rate_limit'
            ? 'Limite de requisições (Erro 429)'
            : status.state === 'no_tab'
              ? 'Aba do SGD não encontrada'
              : status.state === 'empty'
                ? 'Resposta vazia do SGD'
                : status.state === 'auth'
                  ? 'Login necessário no SGD'
                  : 'Erro ao consultar SGD';
    els.bannerMessage.textContent = status.message || 'Abra o SGD para continuar o monitoramento.';
  } else {
    els.banner.classList.add('hidden');
  }

  const respOpt = (currentState.availableOptions?.responsavel || []).find(
    (r) => String(r.value) === String(settings.responsavelId)
  );
  const sitIds =
    Array.isArray(settings.situacoes) && settings.situacoes.length > 0
      ? settings.situacoes.map(String)
      : ['0'];
  const sitMap = new Map(
    (currentState.availableOptions?.situacao || []).map((s) => [String(s.value), s.label])
  );
  let sitSummary = 'Todas';
  if (sitIds.includes(SITUACAO_NAO_CONCLUIDAS)) {
    sitSummary = 'Não Concluídas';
  } else if (!sitIds.includes('0')) {
    const names = sitIds.map((id) => sitMap.get(id) || id);
    sitSummary =
      names.length <= 2 ? names.join(', ') : `${names.slice(0, 2).join(', ')} (+${names.length - 2})`;
  }
  els.footerInfo.textContent = `Situação: ${sitSummary} · Resp.: ${respOpt?.label || 'Todos'}`;
  renderUpdateBadge();
}

function renderUpdateBadge() {
  const info = currentState?.updateInfo;
  if (info?.hasUpdate && info.latestVersion) {
    els.btnUpdateBadge.textContent = `Nova v${info.latestVersion} ↓`;
    els.btnUpdateBadge.title = info.notes
      ? `Nova versão disponível: ${info.notes}`
      : `Baixar SGD Monitor v${info.latestVersion}`;
    els.btnUpdateBadge.classList.remove('hidden');
  } else {
    els.btnUpdateBadge.classList.add('hidden');
  }
}

function renderClassPills() {
  if (!currentState) return;
  const { items, settings, availableOptions } = currentState;

  const countsByClass = new Map();
  for (const item of items) {
    const id = String(item.classificacaoId);
    countsByClass.set(id, (countsByClass.get(id) || 0) + 1);
  }

  const classMap = new Map(
    (availableOptions?.classificacao || []).map((c) => [String(c.value), c.label])
  );

  const pillsData = [
    { id: 'all', label: 'Todas', count: items.length },
    ...(settings.classificacoes || []).map((id) => ({
      id: String(id),
      label: classMap.get(String(id)) || `ID ${id}`,
      count: countsByClass.get(String(id)) || 0,
    })),
  ];

  if (!pillsData.some((p) => p.id === activeClassFilter)) {
    activeClassFilter = 'all';
  }

  els.classPills.replaceChildren();
  for (const pill of pillsData) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `pill${pill.id === activeClassFilter ? ' active' : ''}`;
    btn.dataset.classId = pill.id;

    const labelSpan = document.createElement('span');
    labelSpan.textContent = pill.label;
    const numSpan = document.createElement('span');
    numSpan.className = 'pill-num';
    numSpan.textContent = String(pill.count);

    btn.append(labelSpan, numSpan);
    btn.addEventListener('click', () => {
      activeClassFilter = pill.id;
      renderClassPills();
      renderItems();
      persistUiPrefs();
    });
    els.classPills.appendChild(btn);
  }
}

function createEmptyState(title, subtitle) {
  const box = document.createElement('div');
  box.className = 'empty-state';
  const strong = document.createElement('strong');
  strong.textContent = title;
  const p = document.createElement('p');
  p.textContent = subtitle;
  box.append(strong, p);
  return box;
}

function resolveLoggedUser(state) {
  if (state?.loggedUser?.nome) return state.loggedUser;
  const nonAll = (state?.availableOptions?.responsavel || []).filter(
    (r) => String(r.value) !== '0' && r.label
  );
  if (nonAll.length === 1) {
    return { id: String(nonAll[0].value), nome: nonAll[0].label };
  }
  return null;
}

function syncModuleSelectOptions(items) {
  const modules = Array.from(
    new Set((items || []).map((i) => String(i.modulo || '').trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, 'pt-BR'));

  els.selectModulo.replaceChildren();
  const allOpt = document.createElement('option');
  allOpt.value = 'all';
  allOpt.textContent = 'Todos módulos';
  els.selectModulo.appendChild(allOpt);

  for (const mod of modules) {
    const opt = document.createElement('option');
    opt.value = mod;
    opt.textContent = mod;
    els.selectModulo.appendChild(opt);
  }

  if (moduleFilter !== 'all' && !modules.includes(moduleFilter)) {
    moduleFilter = 'all';
  }
  els.selectModulo.value = moduleFilter;
}

function renderQueueSummary(classScopedItems, now) {
  if (!classScopedItems.length) {
    els.queueSummary.classList.add('hidden');
    return;
  }
  els.queueSummary.classList.remove('hidden');

  const semAnalise = classScopedItems.filter((i) => normalizeText(i.situacao) === 'sem analise').length;
  const critCount = classScopedItems.filter((i) => i.critical).length;
  const slaCount = classScopedItems.filter(
    (i) => getSlaLevel(i, currentState.settings, now) !== 'none'
  ).length;

  const headParts = ['Resumo da fila'];
  if (semAnalise > 0) headParts.push(`${semAnalise} Sem Análise`);
  if (critCount > 0) headParts.push(`${critCount} Críticas`);
  if (slaCount > 0) headParts.push(`${slaCount} SLA`);
  els.queueSummaryHead.textContent = headParts.join(' · ');

  const bySit = new Map();
  const byResp = new Map();
  for (const item of classScopedItems) {
    const sit = item.situacao || 'Sem situação';
    bySit.set(sit, (bySit.get(sit) || 0) + 1);
    const resp = item.responsavel || 'Sem responsável';
    byResp.set(resp, (byResp.get(resp) || 0) + 1);
  }

  const makeSection = (label, mapEntries) => {
    const lbl = document.createElement('div');
    lbl.className = 'qs-row-label';
    lbl.textContent = label;
    const grid = document.createElement('div');
    grid.className = 'qs-grid';
    for (const [k, v] of mapEntries.slice(0, 6)) {
      const chip = document.createElement('span');
      chip.className = 'qs-chip';
      chip.textContent = k;
      const strong = document.createElement('strong');
      strong.textContent = String(v);
      chip.appendChild(strong);
      grid.appendChild(chip);
    }
    return [lbl, grid];
  };

  const sitEntries = Array.from(bySit.entries()).sort((a, b) => b[1] - a[1]);
  const respEntries = Array.from(byResp.entries()).sort((a, b) => b[1] - a[1]);

  els.queueSummaryBody.replaceChildren(
    ...makeSection('Por situação', sitEntries),
    ...makeSection('Por responsável', respEntries)
  );
}

function renderItems() {
  if (!currentState) return;
  const now = Date.now();
  const q = normalizeText(searchTerm);
  const allItems = currentState.items || [];
  const loggedUser = resolveLoggedUser(currentState);
  const pinnedKeys = currentState.pinnedKeys || {};
  const mutedKeys = currentState.mutedKeys || {};
  const notesByKey = currentState.notesByKey || {};

  syncModuleSelectOptions(allItems);

  const classScopedItems =
    activeClassFilter === 'all'
      ? allItems
      : allItems.filter((item) => String(item.classificacaoId) === activeClassFilter);

  renderQueueSummary(classScopedItems, now);

  const totalNovos = classScopedItems.filter((item) => isSolicitacaoNova(item, now)).length;
  els.novosCount.textContent = String(totalNovos);
  els.novosCount.classList.toggle('hidden', totalNovos === 0);

  const totalMinhas = loggedUser
    ? classScopedItems.filter((item) => isMinhaSolicitacao(item, loggedUser)).length
    : 0;
  els.minhasCount.textContent = String(totalMinhas);
  els.minhasCount.classList.toggle('hidden', totalMinhas === 0);

  const totalUnassigned = classScopedItems.filter((item) => !item.responsavel).length;
  els.unassignedCount.textContent = String(totalUnassigned);
  els.unassignedCount.classList.toggle('hidden', totalUnassigned === 0);

  const totalSla = classScopedItems.filter(
    (item) => getSlaLevel(item, currentState.settings, now) !== 'none'
  ).length;
  els.slaCount.textContent = String(totalSla);
  els.slaCount.classList.toggle('hidden', totalSla === 0);

  const filtered = classScopedItems.filter((item) => {
    if (moduleFilter !== 'all' && String(item.modulo || '').trim() !== moduleFilter) return false;
    if (onlyNovos && !isSolicitacaoNova(item, now)) return false;
    if (onlyMinhas && (!loggedUser || !isMinhaSolicitacao(item, loggedUser))) return false;
    if (onlyUnassigned && item.responsavel) return false;
    if (onlySla && getSlaLevel(item, currentState.settings, now) === 'none') return false;
    if (q) {
      const hay = normalizeText(
        `${item.numero} ${item.assunto} ${item.modulo} ${item.responsavel} ${item.situacao} ${item.classificacaoNome} ${notesByKey[item.key] || ''}`
      );
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  els.itemsList.replaceChildren();

  if (filtered.length === 0) {
    lastVisibleItems = [];
    const hasAny = allItems.length > 0;
    els.itemsList.appendChild(
      createEmptyState(
        hasAny ? 'Nenhuma solicitação corresponde ao filtro' : 'Nenhuma solicitação encontrada',
        hasAny
          ? 'Ajuste a busca ou desmarque algum filtro rápido acima.'
          : 'Quando novas solicitações entrarem nas classificações monitoradas, elas aparecerão aqui.'
      )
    );
    return;
  }

  const sorted = [...filtered].sort((a, b) => {
    const pinDiff = (pinnedKeys[b.key] ? 1 : 0) - (pinnedKeys[a.key] ? 1 : 0);
    if (pinDiff !== 0) return pinDiff;
    const tA = Number(a.ultimoTramiteMs || a.entradaMs || 0);
    const tB = Number(b.ultimoTramiteMs || b.entradaMs || 0);
    if (sortOrder === 'oldest') {
      return tA - tB;
    }
    if (sortOrder === 'critical') {
      return (b.critical ? 1 : 0) - (a.critical ? 1 : 0) || tB - tA;
    }
    return tB - tA;
  });
  lastVisibleItems = sorted;

  const fragment = document.createDocumentFragment();
  for (const item of sorted) {
    const isNovo = isSolicitacaoNova(item, now);
    const isPinned = Boolean(pinnedKeys[item.key]);
    const isMuted = Boolean(mutedKeys[item.key]);
    const noteText = notesByKey[item.key] || '';
    const slaLevel = getSlaLevel(item, currentState.settings, now);
    const tone = getClassificacaoTone(item.classificacaoId, item.classificacaoNome);

    const row = document.createElement('div');
    row.className = 'row-item';
    if (isNovo) row.classList.add('is-novo');

    row.addEventListener('click', async () => {
      await sendMessage({ type: 'OPEN_URL', url: item.url });
    });

    const head = document.createElement('div');
    head.className = 'row-head';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'row-title-wrap';

    const dot = document.createElement('span');
    dot.className = `cat-dot ${tone}`;
    dot.title = item.classificacaoNome || '';

    const title = document.createElement('div');
    title.className = 'row-title';
    title.textContent = item.assunto || '(Sem assunto)';

    titleWrap.append(dot, title);

    const headRight = document.createElement('div');
    headRight.className = 'row-head-right';

    const acts = document.createElement('div');
    acts.className = `row-actions${isPinned || isMuted || noteText ? ' has-active' : ''}`;

    const pinBtn = document.createElement('button');
    pinBtn.type = 'button';
    pinBtn.className = `row-act${isPinned ? ' active' : ''}`;
    pinBtn.title = isPinned ? 'Desafixar do topo' : 'Fixar no topo';
    pinBtn.setAttribute('aria-label', pinBtn.title);
    pinBtn.textContent = '★';
    pinBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const res = await sendMessage({ type: 'TOGGLE_PIN_SSC', key: item.key });
      if (res?.state) {
        currentState = res.state;
        renderItems();
      }
    });

    const noteBtn = document.createElement('button');
    noteBtn.type = 'button';
    noteBtn.className = `row-act${noteText ? ' active' : ''}`;
    noteBtn.title = noteText ? 'Editar nota local' : 'Adicionar nota local';
    noteBtn.setAttribute('aria-label', noteBtn.title);
    noteBtn.textContent = '✎';
    noteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      editingNoteKey = editingNoteKey === item.key ? null : item.key;
      renderItems();
    });

    const muteBtn = document.createElement('button');
    muteBtn.type = 'button';
    muteBtn.className = `row-act${isMuted ? ' active-mute' : ''}`;
    muteBtn.title = isMuted ? 'Reativar alertas deste chamado' : 'Silenciar alertas deste chamado';
    muteBtn.setAttribute('aria-label', muteBtn.title);
    muteBtn.textContent = isMuted ? '🔕' : '🔔';
    muteBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const res = await sendMessage({ type: 'TOGGLE_MUTE_SSC', key: item.key });
      if (res?.state) {
        currentState = res.state;
        renderItems();
        renderSavedProfilesAndMuted();
      }
    });

    acts.append(pinBtn, noteBtn, muteBtn);

    const time = document.createElement('span');
    time.className = `row-time${slaLevel === 'crit' ? ' sla-crit' : slaLevel === 'warn' ? ' sla-warn' : ''}`;
    const ultMs = item.ultimoTramiteMs || item.entradaMs || 0;
    const relText = ultMs ? formatRelativeTime(ultMs, now) : '';
    const exactText = ultMs ? formatDateTime(ultMs) : '';
    const diasText = item.dias !== null && item.dias !== undefined ? `${item.dias}d` : '';
    time.textContent = relText || diasText;
    const titleParts = [];
    if (exactText) titleParts.push(`Último trâmite: ${exactText}`);
    if (diasText) titleParts.push(`Aberta há ${diasText}`);
    if (slaLevel === 'crit') titleParts.push('SLA urgente ultrapassado');
    else if (slaLevel === 'warn') titleParts.push('SLA de atenção ultrapassado');
    if (titleParts.length > 0) time.title = titleParts.join(' · ');

    headRight.append(acts, time);
    head.append(titleWrap, headRight);

    const meta = document.createElement('div');
    meta.className = 'row-meta';

    const rawNum = String(item.numero || item.sscId || '');
    const num = document.createElement('span');
    num.className = 'row-num';
    num.textContent = `#${rawNum}`;
    meta.appendChild(num);

    if (rawNum) {
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'copy-num-btn';
      copyBtn.title = `Copiar #${rawNum}`;
      copyBtn.setAttribute('aria-label', `Copiar número ${rawNum}`);
      const copySvg =
        '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
      copyBtn.innerHTML = copySvg;
      copyBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        try {
          await navigator.clipboard.writeText(rawNum);
          copyBtn.classList.add('copied');
          copyBtn.textContent = '✓';
          setTimeout(() => {
            copyBtn.classList.remove('copied');
            copyBtn.innerHTML = copySvg;
          }, 1100);
        } catch {
          // Ignore clipboard errors
        }
      });
      meta.appendChild(copyBtn);
    }

    if (isPinned) {
      const pinTag = document.createElement('span');
      pinTag.className = 'tag pinned';
      pinTag.textContent = 'Fixada';
      meta.appendChild(pinTag);
    }

    if (isMuted) {
      const muteTag = document.createElement('span');
      muteTag.className = 'tag muted-ssc';
      muteTag.textContent = 'Silenciada';
      meta.appendChild(muteTag);
    }

    if (item.classificacaoNome) {
      const classTag = document.createElement('span');
      classTag.className = 'tag';
      classTag.textContent = item.classificacaoNome;
      meta.appendChild(classTag);
    }

    if (isNovo) {
      const novoTag = document.createElement('span');
      novoTag.className = 'tag novo';
      novoTag.textContent = 'Novo';
      novoTag.title = 'Recém-criada ou último trâmite do cliente há até 5 minutos';
      meta.appendChild(novoTag);
    }

    if (item.critical) {
      const critTag = document.createElement('span');
      critTag.className = 'tag crit';
      critTag.textContent = 'Crítica';
      meta.appendChild(critTag);
    }

    const details = [item.situacao, item.modulo].filter(Boolean);
    for (const part of details) {
      const sep = document.createElement('span');
      sep.className = 'meta-sep';
      sep.textContent = '·';
      const txt = document.createElement('span');
      txt.textContent = part;
      meta.append(sep, txt);
    }

    const respSep = document.createElement('span');
    respSep.className = 'meta-sep';
    respSep.textContent = '·';
    const resp = document.createElement('span');
    if (item.responsavel) {
      resp.textContent = item.responsavel;
    } else {
      resp.className = 'meta-unassigned';
      resp.textContent = 'Sem responsável';
    }
    meta.append(respSep, resp);

    row.append(head, meta);

    if (noteText && editingNoteKey !== item.key) {
      const noteEl = document.createElement('div');
      noteEl.className = 'row-note';
      noteEl.textContent = noteText;
      row.appendChild(noteEl);
    }

    if (editingNoteKey === item.key) {
      const editor = document.createElement('div');
      editor.className = 'note-editor';
      editor.addEventListener('click', (e) => e.stopPropagation());

      const input = document.createElement('input');
      input.type = 'text';
      input.maxLength = 180;
      input.value = noteText;
      input.placeholder = 'Nota rápida (vazio remove)…';

      const saveNote = async () => {
        const res = await sendMessage({ type: 'SET_SSC_NOTE', key: item.key, note: input.value });
        editingNoteKey = null;
        if (res?.state) currentState = res.state;
        renderItems();
      };

      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'btn-primary small';
      saveBtn.textContent = 'OK';
      saveBtn.addEventListener('click', saveNote);

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'btn-ghost';
      cancelBtn.textContent = '×';
      cancelBtn.addEventListener('click', () => {
        editingNoteKey = null;
        renderItems();
      });

      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          saveNote();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          editingNoteKey = null;
          renderItems();
        }
      });

      editor.append(input, saveBtn, cancelBtn);
      row.appendChild(editor);
      setTimeout(() => input.focus(), 0);
    }

    fragment.appendChild(row);
  }

  els.itemsList.appendChild(fragment);
}

function renderAlerts() {
  if (!currentState) return;
  const alerts = currentState.alerts || [];
  const unread = currentState.unreadCount || 0;

  els.alertsSummary.textContent =
    unread > 0
      ? `${unread} não lida(s) · ${alerts.length} no histórico`
      : `${alerts.length} registro(s) no histórico`;

  els.alertsList.replaceChildren();

  if (alerts.length === 0) {
    els.alertsList.appendChild(
      createEmptyState(
        'Nenhum alerta registrado ainda',
        'Sempre que uma solicitação nova, transferida ou atribuída a você for detectada, o aviso ficará salvo aqui.'
      )
    );
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const ev of alerts) {
    const tone = getClassificacaoTone(ev.classificacaoId, ev.classificacaoNome);
    const row = document.createElement('div');
    row.className = `row-item${ev.read ? '' : ' is-unread'}`;

    row.addEventListener('click', async () => {
      if (!ev.read) {
        const res = await sendMessage({ type: 'MARK_ALERTS_READ', alertId: ev.id });
        if (res?.state) {
          currentState = res.state;
          renderHeaderAndBanner();
          renderAlerts();
        }
      }
      await sendMessage({ type: 'OPEN_URL', url: ev.url });
    });

    const head = document.createElement('div');
    head.className = 'row-head';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'row-title-wrap';

    const dot = document.createElement('span');
    dot.className = `cat-dot ${tone}`;

    const title = document.createElement('div');
    title.className = 'row-title';
    title.textContent = ev.assunto || '(Sem assunto)';

    titleWrap.append(dot, title);

    const headRight = document.createElement('div');
    headRight.className = 'row-head-right';

    const time = document.createElement('span');
    time.className = 'row-time';
    time.textContent = formatDateTime(ev.detectedAt);

    const dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.className = 'row-dismiss';
    dismissBtn.textContent = '×';
    dismissBtn.title = 'Descartar notificação';
    dismissBtn.setAttribute('aria-label', 'Descartar notificação');
    dismissBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const res = await sendMessage({ type: 'REMOVE_ALERT', alertId: ev.id });
      if (res?.state) {
        currentState = res.state;
        renderHeaderAndBanner();
        renderAlerts();
      }
    });

    headRight.append(time, dismissBtn);
    head.append(titleWrap, headRight);

    const meta = document.createElement('div');
    meta.className = 'row-meta';

    const num = document.createElement('span');
    num.className = 'row-num';
    num.textContent = `#${ev.numero || ev.sscId}`;
    meta.appendChild(num);

    const kindTag = document.createElement('span');
    if (ev.kind === 'assigned') {
      kindTag.className = 'tag assigned';
      kindTag.textContent = `Atribuída a você · ${ev.classificacaoNome}`;
    } else if (ev.kind === 'moved') {
      kindTag.className = 'tag moved';
      kindTag.textContent = `${ev.fromClassificacaoNome || '?'} → ${ev.classificacaoNome}`;
    } else if (ev.kind === 'updated') {
      kindTag.className = 'tag updated';
      kindTag.textContent = `Atualizada · ${ev.classificacaoNome}`;
    } else {
      kindTag.className = 'tag';
      kindTag.textContent = `Nova em ${ev.classificacaoNome}`;
    }
    meta.appendChild(kindTag);

    const details = [ev.situacao, ev.modulo].filter(Boolean);
    for (const part of details) {
      const sep = document.createElement('span');
      sep.className = 'meta-sep';
      sep.textContent = '·';
      const txt = document.createElement('span');
      txt.textContent = part;
      meta.append(sep, txt);
    }

    const respSep = document.createElement('span');
    respSep.className = 'meta-sep';
    respSep.textContent = '·';
    const resp = document.createElement('span');
    if (ev.responsavel) {
      resp.textContent = ev.responsavel;
    } else {
      resp.className = 'meta-unassigned';
      resp.textContent = 'Sem responsável';
    }
    meta.append(respSep, resp);

    row.append(head, meta);
    if (ev.changeDetail) {
      const detail = document.createElement('div');
      detail.className = 'alert-change-detail';
      detail.textContent = ev.changeDetail;
      row.appendChild(detail);
    }
    fragment.appendChild(row);
  }

  els.alertsList.appendChild(fragment);
}

function updateSituacoesCountBadge() {
  const checked = getCheckedValues(els.situacaoCheckboxes);
  if (checked.includes('0')) els.situacoesCount.textContent = 'Todas';
  else if (checked.includes(SITUACAO_NAO_CONCLUIDAS)) els.situacoesCount.textContent = 'Não Concluídas';
  else if (checked.length === 0) els.situacoesCount.textContent = 'Nenhuma';
  else if (checked.length === 1) els.situacoesCount.textContent = '1 selecionada';
  else els.situacoesCount.textContent = `${checked.length} selecionadas`;
}

function filterSituacaoList() {
  const q = normalizeText(els.situacaoSearch.value);
  for (const row of els.situacaoCheckboxes.querySelectorAll('.sit-check')) {
    const labelText = row.dataset.search || '';
    row.classList.toggle('hidden', Boolean(q) && !labelText.includes(q));
  }
}

function renderSituacaoCheckboxes(options, selectedIds) {
  const selectedSet = new Set((selectedIds || [SITUACAO_NAO_CONCLUIDAS]).map(String));
  const presetIds = new Set(['0', SITUACAO_NAO_CONCLUIDAS]);

  const todasOpt = (options || []).find((o) => String(o.value) === '0') || { value: '0', label: 'Todas' };
  const naoConcluidasOpt = { value: SITUACAO_NAO_CONCLUIDAS, label: 'Não Concluídas' };
  const otherOpts = (options || []).filter((o) => !presetIds.has(String(o.value)));
  const sorted = [todasOpt, naoConcluidasOpt, ...otherOpts];

  els.situacaoCheckboxes.replaceChildren();
  for (const opt of sorted) {
    const val = String(opt.value);
    const label = document.createElement('label');
    label.className = 'sit-check';
    label.dataset.search = normalizeText(
      val === SITUACAO_NAO_CONCLUIDAS
        ? `${opt.label} nao concluidas abertas sem respondido cliente`
        : opt.label
    );
    if (val === SITUACAO_NAO_CONCLUIDAS) {
      label.title = 'Exibe todas as situações exceto concluídas/encerradas e respondidas ao cliente';
    }

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = val;
    input.checked = selectedSet.has(val);

    input.addEventListener('change', () => {
      if (presetIds.has(val) && input.checked) {
        for (const other of els.situacaoCheckboxes.querySelectorAll('input[type="checkbox"]')) {
          if (other.value !== val) other.checked = false;
        }
      } else if (!presetIds.has(val) && input.checked) {
        for (const pid of presetIds) {
          const presetInput = els.situacaoCheckboxes.querySelector(`input[value="${pid}"]`);
          if (presetInput) presetInput.checked = false;
        }
      }
      updateSituacoesCountBadge();
    });

    const span = document.createElement('span');
    span.textContent = opt.label;
    label.append(input, span);
    els.situacaoCheckboxes.appendChild(label);
  }

  filterSituacaoList();
  updateSituacoesCountBadge();
}

function renderDaysButtons() {
  els.daysButtons.replaceChildren();
  for (const day of DAYS_DEF) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `day-btn${selectedDays.includes(day.v) ? ' active' : ''}`;
    btn.textContent = day.t;
    btn.addEventListener('click', () => {
      if (selectedDays.includes(day.v)) {
        selectedDays = selectedDays.filter((d) => d !== day.v);
      } else {
        selectedDays = [...selectedDays, day.v].sort((a, b) => a - b);
      }
      renderDaysButtons();
    });
    els.daysButtons.appendChild(btn);
  }
}

function updateRateLimitTip() {
  const count = getCheckedValues(els.classCheckboxes).length;
  const interval = Number(els.selectInterval.value) || 2;
  const showTip = (count >= 4 && interval <= 1) || (count >= 6 && interval <= 2);
  els.rateLimitTip.classList.toggle('hidden', !showTip);
}

function renderSavedProfilesAndMuted() {
  if (!currentState) return;
  const profiles = Array.isArray(currentState.savedProfiles) ? currentState.savedProfiles : [];
  els.savedProfilesList.replaceChildren();
  for (const prof of profiles) {
    const chip = document.createElement('span');
    chip.className = 'profile-chip';
    const applyBtn = document.createElement('button');
    applyBtn.type = 'button';
    applyBtn.className = 'profile-chip-apply';
    applyBtn.textContent = prof.name;
    applyBtn.title = `Aplicar perfil "${prof.name}"`;
    applyBtn.addEventListener('click', async () => {
      const res = await sendMessage({ type: 'APPLY_PROFILE', profileId: prof.id });
      if (res?.ok && res?.state) {
        currentState = res.state;
        renderAll();
        showFeedback(
          res.appliedOnNextUpdate
            ? `Perfil "${prof.name}" aplicado na próxima atualização.`
            : `Perfil "${prof.name}" aplicado! Atualizando…`
        );
      }
    });
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'profile-chip-del';
    delBtn.textContent = '×';
    delBtn.title = `Excluir perfil "${prof.name}"`;
    delBtn.setAttribute('aria-label', delBtn.title);
    delBtn.addEventListener('click', async () => {
      const res = await sendMessage({ type: 'DELETE_PROFILE', profileId: prof.id });
      if (res?.ok && res?.state) {
        currentState = res.state;
        renderSavedProfilesAndMuted();
      }
    });
    chip.append(applyBtn, delBtn);
    els.savedProfilesList.appendChild(chip);
  }

  const mutedCount = Object.keys(currentState.mutedKeys || {}).length;
  els.mutedSummaryRow.classList.toggle('hidden', mutedCount === 0);
  if (mutedCount > 0) {
    els.mutedSummaryText.textContent = `${mutedCount} chamado(s) silenciado(s)`;
  }
}

function renderSettings() {
  if (!currentState) return;
  const { settings, availableOptions } = currentState;

  renderClassCheckboxGrid(
    els.classCheckboxes,
    availableOptions.classificacao || [],
    settings.classificacoes || []
  );
  renderClassCheckboxGrid(
    els.inlineClassCheckboxes,
    availableOptions.classificacao || [],
    settings.classificacoes || []
  );

  renderSituacaoCheckboxes(availableOptions.situacao || [], settings.situacoes || [SITUACAO_NAO_CONCLUIDAS]);

  els.selectResponsavel.replaceChildren();
  for (const opt of availableOptions.responsavel || []) {
    const option = document.createElement('option');
    option.value = String(opt.value);
    option.textContent = opt.label;
    els.selectResponsavel.appendChild(option);
  }
  els.selectResponsavel.value = String(settings.responsavelId ?? '0');

  els.selectInterval.value = String(Math.max(1, Number(settings.intervalMinutes) || 2));
  const periodoVal = [0, 90, 180, 365].includes(Number(settings.periodoDias))
    ? Number(settings.periodoDias)
    : 90;
  els.selectPeriodoDias.value = String(periodoVal);
  els.selectNotifScope.value = settings.notifScope || 'all';
  els.checkNotificarAtribuida.checked = Boolean(settings.notificarAtribuidaAMim);
  els.checkNotificarMovidas.checked = Boolean(settings.notificarReclassificacaoInterna);
  els.checkExcluirConcluidas.checked = Boolean(settings.excluirConcluidas);
  els.checkExcluirPendentesDominio.checked = Boolean(settings.excluirPendentesDominio);
  els.checkSomAtivo.checked = Boolean(settings.somAtivo);
  els.checkPausarOcioso.checked = settings.pausarQuandoOcioso !== false;
  els.inputSlaWarn.value = String(
    Number.isFinite(Number(settings.slaWarnHours)) ? Number(settings.slaWarnHours) : 2
  );
  els.inputSlaCrit.value = String(
    Number.isFinite(Number(settings.slaCritHours)) ? Number(settings.slaCritHours) : 24
  );
  renderSavedProfilesAndMuted();

  els.checkHorarioAtivo.checked = Boolean(settings.horarioAtivo);
  els.scheduleFields.classList.toggle('hidden', !settings.horarioAtivo);
  els.inputHorarioInicio.value = settings.horarioInicio || '08:00';
  els.inputHorarioFim.value = settings.horarioFim || '18:00';
  selectedDays = Array.isArray(settings.diasSemana) ? [...settings.diasSemana] : [1, 2, 3, 4, 5];
  renderDaysButtons();

  els.selectTema.value = settings.tema || 'auto';
  els.selectToastAutoClose.value = String(settings.toastAutoCloseSec ?? 0);
  els.checkBotaoFlutuante.checked = settings.mostrarBotaoFlutuante !== false;
  els.checkToastsLaterais.checked = settings.mostrarToastsLaterais !== false;

  updateRateLimitTip();
  renderDiagnostics();
}

function renderDiagnostics() {
  if (!currentState) return;
  const diag = currentState.diagnostics;
  if (!diag) {
    els.diagOutput.textContent = 'Nenhuma consulta executada ainda.';
    return;
  }
  const lines = [
    `Horário: ${formatDateTime(diag.at)} | Via: ${diag.via || 'sw'}`,
    `GET: HTTP ${diag.getStatus} | HTML=${diag.getHtmlLen}b | ViewState=${diag.viewStateLen}b`,
    `Filtros: situacao=${diag.situacaoSent} | periodo=${diag.periodoDias ?? 90}d | responsavel=${diag.responsavelSent} | sistemas=${diag.sistemasCount} | unidades=${diag.unidadesCount}`,
    'POST por classificação:',
    ...(diag.perClass || []).map((c) => {
      if (c.error) return `  - ${c.nome} (${c.id}): HTTP ${c.httpStatus} | ERRO: ${c.error}`;
      const msgs = c.pageMessages?.length ? ` | msgs=${JSON.stringify(c.pageMessages)}` : '';
      return `  - ${c.nome} (${c.id}): HTTP ${c.httpStatus} | HTML=${c.htmlLen}b | listados=${c.totalListed} | tabela=${c.hasTableSorter ? 'sim' : 'nao'} | lidos=${c.parsed} | ativos=${c.kept}${msgs}`;
    }),
  ];
  els.diagOutput.textContent = lines.join('\n');
}

function renderAll() {
  renderOnboardingOrMain();
  renderHeaderAndBanner();
  renderClassPills();
  renderItems();
  renderAlerts();
  renderSettings();
}

function switchTab(tabName) {
  if (els.footerVer) {
    els.footerVer.textContent = `v${chrome.runtime.getManifest().version}`;
  }

  for (const tab of els.tabs) {
    const isActive = tab.dataset.tab === tabName;
    tab.classList.toggle('active', isActive);
    tab.setAttribute('aria-selected', String(isActive));
  }
  for (const [key, panel] of Object.entries(els.panels)) {
    panel.classList.toggle('active', key === tabName);
  }
  clearFeedback();
}

function switchSubtab(subName) {
  for (const st of els.subtabs) {
    const isActive = st.dataset.subtab === subName;
    st.classList.toggle('active', isActive);
    st.setAttribute('aria-selected', String(isActive));
  }
  for (const [key, sp] of Object.entries(els.subpanels)) {
    sp.classList.toggle('active', key === subName);
  }
}

async function handleRefresh() {
  if (isBusy) return;
  setBusy(true);
  const res = await sendMessage({ type: 'CHECK_NOW' });
  if (res?.state) {
    currentState = res.state;
    renderHeaderAndBanner();
  }
}

function exportProfileJson() {
  if (!currentState?.settings) return;
  const { dndUntil, ...exportable } = currentState.settings;
  const payload = {
    app: 'SGD Monitor',
    version: chrome.runtime.getManifest().version,
    exportedAt: new Date().toISOString(),
    settings: exportable,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'sgd-monitor-perfil.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showFeedback('Perfil exportado (sgd-monitor-perfil.json)!');
}

async function handleImportFile(file) {
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const settingsObj = parsed?.settings || parsed;
    const res = await sendMessage({ type: 'IMPORT_SETTINGS', settings: settingsObj });
    if (res?.ok && res?.state) {
      currentState = res.state;
      renderAll();
      showFeedback(
        res.appliedOnNextUpdate
          ? 'Perfil importado! Será aplicado na próxima atualização.'
          : 'Perfil importado com sucesso! Atualizando em segundo plano…'
      );
    } else {
      const errMsg = res?.error || 'Arquivo de perfil inválido.';
      showFeedback(errMsg, true);
      els.onbError.textContent = errMsg;
      els.onbError.classList.remove('hidden');
    }
  } catch {
    const errMsg = 'Não foi possível ler o arquivo JSON.';
    showFeedback(errMsg, true);
    els.onbError.textContent = errMsg;
    els.onbError.classList.remove('hidden');
  } finally {
    els.importFileInput.value = '';
  }
}

async function init() {
  if (els.footerVer) {
    els.footerVer.textContent = `v${chrome.runtime.getManifest().version}`;
  }

  for (const tab of els.tabs) {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  }
  for (const st of els.subtabs) {
    st.addEventListener('click', () => switchSubtab(st.dataset.subtab));
  }

  els.btnRefresh.addEventListener('click', handleRefresh);

  els.btnOpenSgd.addEventListener('click', async () => {
    await sendMessage({ type: 'FOCUS_OR_OPEN_SGD' });
  });

  els.btnBannerAction.addEventListener('click', async () => {
    await sendMessage({ type: 'FOCUS_OR_OPEN_SGD' });
  });

  // DND menu
  els.btnDnd.addEventListener('click', (e) => {
    e.stopPropagation();
    const isHidden = els.dndMenu.classList.contains('hidden');
    els.dndMenu.classList.toggle('hidden', !isHidden);
    els.btnDnd.setAttribute('aria-expanded', String(isHidden));
  });

  for (const optBtn of els.dndMenu.querySelectorAll('.dnd-opt')) {
    optBtn.addEventListener('click', async () => {
      const mode = optBtn.dataset.dnd === 'end_of_day' ? 'end_of_day' : Number(optBtn.dataset.dnd);
      els.dndMenu.classList.add('hidden');
      els.btnDnd.setAttribute('aria-expanded', 'false');
      const res = await sendMessage({ type: 'SET_DND', mode });
      if (res?.state) {
        currentState = res.state;
        renderHeaderAndBanner();
      }
    });
  }

  document.addEventListener('click', (e) => {
    if (!els.dndMenu.classList.contains('hidden') && !els.dndMenu.contains(e.target)) {
      els.dndMenu.classList.add('hidden');
      els.btnDnd.setAttribute('aria-expanded', 'false');
    }
  });

  // Onboarding
  els.btnOnbStart.addEventListener('click', async () => {
    const selected = getCheckedValues(els.onbClassCheckboxes);
    if (selected.length === 0) {
      els.onbError.textContent = 'Selecione pelo menos 1 classificação do seu setor.';
      els.onbError.classList.remove('hidden');
      return;
    }
    els.onbError.classList.add('hidden');
    const res = await sendMessage({
      type: 'SAVE_SETTINGS',
      completeOnboarding: true,
      settings: {
        classificacoes: selected,
        situacoes: [els.onbSituacao.value],
      },
      recheck: true,
    });
    if (res?.ok && res?.state) {
      currentState = res.state;
      renderAll();
    }
  });

  els.btnOnbImport.addEventListener('click', () => {
    els.importFileInput.click();
  });

  els.toggleEnabled.addEventListener('change', async () => {
    const enabled = els.toggleEnabled.checked;
    const res = await sendMessage({
      type: 'SAVE_SETTINGS',
      settings: { enabled },
      recheck: enabled,
    });
    if (res?.state) {
      currentState = res.state;
      renderHeaderAndBanner();
    }
  });

  els.btnToggleClassPicker.addEventListener('click', () => {
    const isHidden = els.inlineClassPicker.classList.contains('hidden');
    if (isHidden && currentState) {
      renderClassCheckboxGrid(
        els.inlineClassCheckboxes,
        currentState.availableOptions?.classificacao || [],
        currentState.settings?.classificacoes || []
      );
    }
    setInlinePickerOpen(isHidden);
  });

  els.btnInlineSelectAll.addEventListener('click', () => {
    setAllCheckboxes(els.inlineClassCheckboxes, true);
    els.inlinePickerError.classList.add('hidden');
  });

  els.btnInlineClearAll.addEventListener('click', () => {
    setAllCheckboxes(els.inlineClassCheckboxes, false);
  });

  els.btnInlineApply.addEventListener('click', async () => {
    const selectedClassificacoes = getCheckedValues(els.inlineClassCheckboxes);
    if (selectedClassificacoes.length === 0) {
      els.inlinePickerError.textContent = 'Selecione ao menos 1 classificação.';
      els.inlinePickerError.classList.remove('hidden');
      return;
    }

    els.inlinePickerError.classList.add('hidden');
    const res = await sendMessage({
      type: 'SAVE_SETTINGS',
      settings: { classificacoes: selectedClassificacoes },
      recheck: true,
    });
    if (res?.ok && res?.state) {
      currentState = res.state;
      setInlinePickerOpen(false);
      renderAll();
      if (res.appliedOnNextUpdate) {
        els.footerInfo.textContent = 'Seleção salva — aplicada na próxima atualização.';
      }
    } else {
      els.inlinePickerError.textContent = res?.error || 'Erro ao aplicar.';
      els.inlinePickerError.classList.remove('hidden');
    }
  });

  els.btnSettingsSelectAll.addEventListener('click', () => {
    setAllCheckboxes(els.classCheckboxes, true);
    updateRateLimitTip();
  });

  els.btnSettingsClearAll.addEventListener('click', () => {
    setAllCheckboxes(els.classCheckboxes, false);
    updateRateLimitTip();
  });

  els.classCheckboxes.addEventListener('change', updateRateLimitTip);
  els.selectInterval.addEventListener('change', updateRateLimitTip);
  els.selectTema.addEventListener('change', () => applyTheme(els.selectTema.value));

  els.checkHorarioAtivo.addEventListener('change', () => {
    els.scheduleFields.classList.toggle('hidden', !els.checkHorarioAtivo.checked);
  });

  els.btnSitTodas.addEventListener('click', () => {
    for (const input of els.situacaoCheckboxes.querySelectorAll('input[type="checkbox"]')) {
      input.checked = input.value === '0';
    }
    updateSituacoesCountBadge();
  });

  els.btnSitLimpar.addEventListener('click', () => {
    setAllCheckboxes(els.situacaoCheckboxes, false);
    updateSituacoesCountBadge();
  });

  els.situacaoSearch.addEventListener('input', filterSituacaoList);

  els.searchInput.addEventListener('input', () => {
    searchTerm = els.searchInput.value;
    renderItems();
  });

  els.searchInput.addEventListener('keydown', async (e) => {
    if (e.key === 'Enter' && lastVisibleItems.length > 0) {
      e.preventDefault();
      await sendMessage({ type: 'OPEN_URL', url: lastVisibleItems[0].url });
    }
  });

  els.selectModulo.addEventListener('change', () => {
    moduleFilter = els.selectModulo.value || 'all';
    renderItems();
    persistUiPrefs();
  });

  els.filterSla.addEventListener('change', () => {
    onlySla = els.filterSla.checked;
    renderItems();
    persistUiPrefs();
  });

  els.filterNovos.addEventListener('change', () => {
    onlyNovos = els.filterNovos.checked;
    renderItems();
    persistUiPrefs();
  });

  els.filterMinhas.addEventListener('change', () => {
    onlyMinhas = els.filterMinhas.checked;
    if (onlyMinhas && onlyUnassigned) {
      onlyUnassigned = false;
      els.filterUnassigned.checked = false;
    }
    renderItems();
    persistUiPrefs();
  });

  els.filterUnassigned.addEventListener('change', () => {
    onlyUnassigned = els.filterUnassigned.checked;
    if (onlyUnassigned && onlyMinhas) {
      onlyMinhas = false;
      els.filterMinhas.checked = false;
    }
    renderItems();
    persistUiPrefs();
  });

  els.selectSort.addEventListener('change', () => {
    sortOrder = els.selectSort.value || 'recent';
    renderItems();
    persistUiPrefs();
  });

  els.btnMarkAllRead.addEventListener('click', async () => {
    const res = await sendMessage({ type: 'MARK_ALERTS_READ', alertId: null });
    if (res?.state) {
      currentState = res.state;
      renderHeaderAndBanner();
      renderAlerts();
    }
  });

  els.btnClearAlerts.addEventListener('click', async () => {
    const res = await sendMessage({ type: 'CLEAR_ALERTS' });
    if (res?.state) {
      currentState = res.state;
      renderHeaderAndBanner();
      renderAlerts();
    }
  });

  els.btnTestNotif.addEventListener('click', async () => {
    clearFeedback();
    const res = await sendMessage({ type: 'TEST_NOTIFICATION' });
    if (res?.sgdTabsCount > 0) {
      showFeedback(`Alerta enviado! Popup lateral exibido em ${res.sgdTabsCount} aba(s) do SGD.`);
    } else {
      showFeedback('Notificação enviada! Abra uma aba do SGD para ver o popup lateral.');
    }
  });

  els.btnSaveProfile.addEventListener('click', async () => {
    clearFeedback();
    const name = String(els.inputProfileName.value || '').trim();
    if (!name) {
      showFeedback('Digite um nome para o perfil rápido.', true);
      return;
    }
    const res = await sendMessage({ type: 'SAVE_PROFILE', name });
    if (res?.ok && res?.state) {
      currentState = res.state;
      els.inputProfileName.value = '';
      renderSavedProfilesAndMuted();
      showFeedback(`Perfil "${name}" salvo!`);
    } else {
      showFeedback(res?.error || 'Erro ao salvar perfil.', true);
    }
  });

  els.btnClearMuted.addEventListener('click', async () => {
    const res = await sendMessage({ type: 'CLEAR_MUTED_SSCS' });
    if (res?.ok && res?.state) {
      currentState = res.state;
      renderItems();
      renderSavedProfilesAndMuted();
      showFeedback('Todos os chamados foram reativados.');
    }
  });

  els.btnExportProfile.addEventListener('click', exportProfileJson);
  els.btnImportProfile.addEventListener('click', () => els.importFileInput.click());
  els.importFileInput.addEventListener('change', async () => {
    await handleImportFile(els.importFileInput.files?.[0]);
  });

  els.btnCopyDiag.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(els.diagOutput.textContent || '');
      showFeedback('Diagnóstico copiado!');
    } catch {
      showFeedback('Não foi possível copiar automaticamente.', true);
    }
  });

  els.btnUpdateBadge.addEventListener('click', async () => {
    const info = currentState?.updateInfo;
    const url = info?.downloadUrl || info?.notesUrl || 'https://github.com/Lamezon/SGD-Notify';
    await chrome.tabs.create({ url });
  });

  els.btnCheckUpdates.addEventListener('click', async () => {
    clearFeedback();
    els.btnCheckUpdates.disabled = true;
    try {
      const res = await sendMessage({ type: 'CHECK_UPDATES' });
      if (res?.ok && res?.updateInfo) {
        currentState.updateInfo = res.updateInfo;
        renderUpdateBadge();
        if (res.updateInfo.hasUpdate) {
          showFeedback(`Nova versão disponível: v${res.updateInfo.latestVersion}! Clique no selo no rodapé para baixar.`);
        } else {
          showFeedback(`Você já está na versão mais recente (v${res.updateInfo.currentVersion}).`);
        }
      } else {
        showFeedback(`Não foi possível verificar atualizações (${res?.error || 'sem conexão'}).`, true);
      }
    } catch {
      showFeedback('Erro ao verificar atualizações.', true);
    } finally {
      els.btnCheckUpdates.disabled = false;
    }
  });

  els.settingsForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFeedback();

    const selectedClassificacoes = getCheckedValues(els.classCheckboxes);
    if (selectedClassificacoes.length === 0) {
      showFeedback('Selecione pelo menos uma classificação para monitorar.', true);
      return;
    }

    const selectedSituacoes = getCheckedValues(els.situacaoCheckboxes);
    if (selectedSituacoes.length === 0) {
      showFeedback('Selecione "Todas", "Não Concluídas" ou pelo menos uma situação.', true);
      return;
    }

    if (els.checkHorarioAtivo.checked && selectedDays.length === 0) {
      showFeedback('Selecione pelo menos um dia da semana no horário comercial.', true);
      return;
    }

    const nextSettings = {
      classificacoes: selectedClassificacoes,
      situacoes: selectedSituacoes.includes('0')
        ? ['0']
        : selectedSituacoes.includes(SITUACAO_NAO_CONCLUIDAS)
          ? [SITUACAO_NAO_CONCLUIDAS]
          : selectedSituacoes,
      responsavelId: els.selectResponsavel.value,
      intervalMinutes: Math.max(1, Number(els.selectInterval.value) || 2),
      periodoDias: [0, 90, 180, 365].includes(Number(els.selectPeriodoDias.value))
        ? Number(els.selectPeriodoDias.value)
        : 90,
      notifScope: els.selectNotifScope.value,
      notificarAtribuidaAMim: els.checkNotificarAtribuida.checked,
      notificarReclassificacaoInterna: els.checkNotificarMovidas.checked,
      excluirConcluidas: els.checkExcluirConcluidas.checked,
      excluirPendentesDominio: els.checkExcluirPendentesDominio.checked,
      pausarQuandoOcioso: els.checkPausarOcioso.checked,
      slaWarnHours: Number.isFinite(Number(els.inputSlaWarn.value))
        ? Math.max(0, Number(els.inputSlaWarn.value))
        : 2,
      slaCritHours: Number.isFinite(Number(els.inputSlaCrit.value))
        ? Math.max(0, Number(els.inputSlaCrit.value))
        : 24,
      somAtivo: els.checkSomAtivo.checked,
      horarioAtivo: els.checkHorarioAtivo.checked,
      horarioInicio: els.inputHorarioInicio.value || '08:00',
      horarioFim: els.inputHorarioFim.value || '18:00',
      diasSemana: selectedDays,
      tema: els.selectTema.value,
      toastAutoCloseSec: Number(els.selectToastAutoClose.value) || 0,
      mostrarBotaoFlutuante: els.checkBotaoFlutuante.checked,
      mostrarToastsLaterais: els.checkToastsLaterais.checked,
    };

    const res = await sendMessage({
      type: 'SAVE_SETTINGS',
      settings: nextSettings,
      recheck: true,
    });

    if (res?.ok && res?.state) {
      currentState = res.state;
      renderAll();
      if (res.appliedOnNextUpdate) {
        showFeedback('Configurações salvas! Serão aplicadas na próxima atualização.');
      } else if (res.filtersChanged) {
        showFeedback('Configurações salvas! Atualizando em segundo plano…');
      } else {
        showFeedback('Configurações salvas com sucesso!');
      }
    } else {
      showFeedback(res?.error || 'Não foi possível salvar.', true);
    }
  });

  chrome.storage.onChanged.addListener(async (changes, areaName) => {
    if (areaName === 'session' && 'isChecking' in changes) {
      setBusy(Boolean(changes.isChecking.newValue));
      return;
    }
    if (areaName !== 'local') return;
    try {
      const res = await sendMessage({ type: 'GET_STATE' });
      if (!res?.ok || !res?.state) return;
      const settingsPanelActive = els.panels.settings.classList.contains('active');
      const inlinePickerOpen = !els.inlineClassPicker.classList.contains('hidden');
      const optionsChanged = 'availableOptions' in changes || 'settings' in changes;

      currentState = res.state;
      setBusy(Boolean(res.isChecking));
      renderOnboardingOrMain();
      renderHeaderAndBanner();
      renderClassPills();
      renderItems();
      renderAlerts();
      renderDiagnostics();

      if (optionsChanged && !settingsPanelActive && !inlinePickerOpen) {
        renderSettings();
      }
    } catch (err) {
      console.error('[SGD Monitor Popup sync]', err);
    }
  });

  try {
    const res = await sendMessage({ type: 'GET_STATE' });
    if (res?.ok && res?.state) {
      currentState = res.state;
      const prefs = currentState.uiPrefs || {};
      activeClassFilter = prefs.activeClassFilter || 'all';
      onlyNovos = Boolean(prefs.onlyNovos);
      onlyMinhas = Boolean(prefs.onlyMinhas);
      onlyUnassigned = Boolean(prefs.onlyUnassigned);
      onlySla = Boolean(prefs.onlySla);
      moduleFilter = prefs.moduleFilter || 'all';
      sortOrder = ['recent', 'oldest', 'critical'].includes(prefs.sortOrder) ? prefs.sortOrder : 'recent';
      els.filterNovos.checked = onlyNovos;
      els.filterMinhas.checked = onlyMinhas;
      els.filterUnassigned.checked = onlyUnassigned;
      els.filterSla.checked = onlySla;
      els.selectSort.value = sortOrder;

      setBusy(Boolean(res.isChecking));
      renderAll();

      if (currentState.onboardingDone) {
        setTimeout(() => els.searchInput?.focus(), 0);
      }

      if (
        currentState.onboardingDone &&
        !currentState.initialized &&
        currentState.settings.enabled &&
        currentState.settings.classificacoes.length > 0 &&
        !res.isChecking
      ) {
        await handleRefresh();
      }
    }
  } catch (err) {
    console.error('[SGD Monitor Popup]', err);
  }
}

init();
