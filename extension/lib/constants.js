export const SGD_BASE_URL = 'https://sgd.dominiosistemas.com.br';
export const SGD_LIST_URL = `${SGD_BASE_URL}/sgsc/faces/sscs.html`;
export const SGD_SSC_URL_PREFIX = `${SGD_BASE_URL}/sgsc/faces/ssc.html?ssc=`;

export const ALARM_NAME = 'sgd-monitor-check';
export const DND_ALARM_NAME = 'sgd-monitor-dnd-expire';
export const UPDATE_ALARM_NAME = 'sgd-monitor-update-check';
export const UPDATE_CHECK_URL = 'https://raw.githubusercontent.com/Lamezon/SGD-Notify/main/version.json';
export const MAX_ALERTS = 80;
export const NEW_SOLICITACAO_WINDOW_MS = 5 * 60 * 1000; // 5 minutos
export const SITUACAO_NAO_CONCLUIDAS = '__nao_concluidas__';

export const DEFAULT_CLASSIFICACOES = [
  { value: '10', label: 'FUNCIONAL' },
  { value: '1', label: 'TÉCNICA' },
  { value: '11', label: 'RELATÓRIO' },
  { value: '4', label: 'CONVERSÃO' },
  { value: '9', label: 'SECUNDARIOS' },
  { value: '13', label: 'PERFORMANCE' },
  { value: '19', label: 'ATEND-EXTERNO' },
];

export const DEFAULT_SITUACOES = [
  { value: '0', label: 'Todas' },
  { value: '-1', label: 'Pendentes' },
  { value: '-3', label: 'Pendente Suporte Nível 1' },
  { value: '-4', label: 'Pendente Suporte Nível 1 - Minhas SSCs' },
  { value: '-2', label: 'Pendente Suporte Nível 2' },
  { value: '1', label: 'Sem Análise' },
  { value: '2', label: 'Em Análise' },
  { value: '14', label: 'Em Análise - Técnico' },
  { value: '19', label: 'Em Negociação' },
  { value: '3', label: 'Respondido ao cliente' },
  { value: '6', label: 'Aguardando Resposta - Interna' },
  { value: '4', label: 'Aguardando resposta do Suporte' },
  { value: '8', label: 'Em Análise - Interna' },
  { value: '7', label: 'Respondido - Interna' },
  { value: '9', label: 'Pendente - Domínio Sistemas' },
  { value: '11', label: 'Reprovado - Domínio Sistemas' },
  { value: '13', label: 'Concluído - Domínio Sistemas' },
  { value: '12', label: 'Aguardando Versão' },
  { value: '16', label: 'Versão em Desenvolvimento' },
  { value: '10', label: 'Versão Liberada' },
  { value: '37', label: 'Liberado em versões anteriores' },
  { value: '38', label: 'Finalizado' },
  { value: '5', label: 'Atendimento Concluído' },
  { value: '17', label: 'Prescrita' },
  { value: '15', label: 'Sistema Descontinuado' },
  { value: '18', label: 'Troca de Responsável' },
  { value: '21', label: 'Atualização Cadastro' },
  { value: '30', label: 'Alteração no Formulário' },
  { value: '39', label: 'Atendimento cancelado' },
  { value: '40', label: 'Início Teste - Exporta/Conversão' },
  { value: '41', label: 'Fim Teste - Exporta/Conversão' },
  { value: '42', label: 'Desvínculo de SS' },
  { value: '43', label: 'Liberado antecipadamente' },
  { value: '44', label: 'SSC Inativada' },
];

export const AGGREGATE_SITUACOES = new Set(['-1', '-2', '-3', '-4']);

export const DEFAULT_SETTINGS = {
  enabled: true,
  intervalMinutes: 2,
  classificacoes: [], // Escolhido no 1º uso pelo setor (ou importado via JSON)
  situacoes: [SITUACAO_NAO_CONCLUIDAS],
  periodoDias: 90,
  responsavelId: '0',
  excluirConcluidas: true,
  excluirPendentesDominio: false,
  pausarQuandoOcioso: true,
  slaWarnHours: 2,
  slaCritHours: 24,
  somAtivo: true,
  notificarReclassificacaoInterna: true,
  notificarAtribuidaAMim: true,
  notifScope: 'all', // 'all' | 'unassigned_or_mine' | 'mine'
  horarioAtivo: false,
  horarioInicio: '08:00',
  horarioFim: '18:00',
  diasSemana: [1, 2, 3, 4, 5], // 0=Dom .. 6=Sáb
  mostrarBotaoFlutuante: true,
  mostrarToastsLaterais: true,
  toastAutoCloseSec: 0, // 0 = fica até clicar no X
  tema: 'auto', // 'auto' | 'light' | 'dark'
  dndUntil: 0, // timestamp ms enquanto silenciado
};

export const DEFAULT_UI_PREFS = {
  activeClassFilter: 'all',
  onlyNovos: false,
  onlyMinhas: false,
  onlyUnassigned: false,
  onlySla: false,
  moduleFilter: 'all',
  sortOrder: 'recent',
};

// Textos normalizados (sem acento, minúsculo) considerados concluídos/encerrados
const CONCLUIDA_TERMS = [
  'atendimento concluido',
  'finalizado',
  'atendimento cancelado',
  'prescrita',
  'sistema descontinuado',
  'ssc inativada',
  'concluido - dominio sistemas',
  'versao liberada',
  'liberado em versoes anteriores',
  'liberado antecipadamente',
];

// Situações pendentes na Domínio Sistemas / Suporte / desenvolvimento (sem ação aguardada do analista)
const PENDENTE_DOMINIO_TERMS = [
  'pendente - dominio sistemas',
  'pendente dominio',
  'pendente suporte',
  'aguardando resposta do suporte',
  'aguardando versao',
  'versao em desenvolvimento',
];

export function normalizeText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const NAME_STOPWORDS = new Set(['de', 'da', 'do', 'dos', 'das', 'e']);

function tokenizeName(str) {
  return normalizeText(str)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 0 && !NAME_STOPWORDS.has(t));
}

// Situações em que o último trâmite claramente NÃO foi do cliente (foi suporte, interno, Domínio ou encerramento)
const NON_CLIENT_TRAMITE_TERMS = [
  'respondido ao cliente',
  'respondida ao cliente',
  'respondido - interna',
  'aguardando resposta - interna',
  'em analise - interna',
  'dominio sistemas',
  'aguardando versao',
  'versao em desenvolvimento',
  'troca de responsavel',
  'atualizacao cadastro',
  'alteracao no formulario',
  'desvinculo de ss',
  'inicio teste',
  'fim teste',
  ...CONCLUIDA_TERMS,
];

// Retornos que normalmente não indicam nova resposta de cliente para a tag "Novo",
// mas ainda exigem atenção/ação do analista quando ocorrem em um chamado monitorado
const ACTIONABLE_RETURN_TERMS = [
  'reprovado - dominio sistemas',
  'respondido - interna',
];

function isWithinFiveMinutes(tsMs, now) {
  const ms = Number(tsMs);
  if (!Number.isFinite(ms) || ms <= 0) return false;
  const ageMs = now - ms;
  return ageMs > -NEW_SOLICITACAO_WINDOW_MS && ageMs <= NEW_SOLICITACAO_WINDOW_MS;
}

export function isTramiteCliente(item) {
  const sit = normalizeText(item?.situacao);
  if (!sit) return true;
  if (sit.startsWith('em analise') || sit.startsWith('em negociacao')) return false;
  return !NON_CLIENT_TRAMITE_TERMS.some((term) => sit.includes(term));
}

export function isRetornoAcionavel(item) {
  if (isTramiteCliente(item)) return true;
  const sit = normalizeText(item?.situacao);
  if (!sit) return false;
  return ACTIONABLE_RETURN_TERMS.some((term) => sit.includes(term));
}

export function isSolicitacaoNova(item, now = Date.now()) {
  // 1. Recém-criada (até 5 minutos)
  if (isWithinFiveMinutes(item?.entradaMs, now)) return true;

  // 2. Último trâmite recente (até 5 minutos) que seja do cliente (não resposta do suporte/interna/encerrada)
  if (isWithinFiveMinutes(item?.ultimoTramiteMs, now)) {
    return isTramiteCliente(item);
  }

  return false;
}

export function isMinhaSolicitacao(item, loggedUser) {
  const resp = String(item?.responsavel || '').trim();
  const userName = String(loggedUser?.nome || '').trim();
  if (!resp || !userName) return false;

  const userTokens = tokenizeName(userName);
  if (userTokens.length === 0) return false;

  const parts = resp.split(/\s+-\s+/);
  const analystPart = parts[parts.length - 1] || resp;
  const respTokens = tokenizeName(analystPart);
  if (respTokens.length === 0) return false;

  if (normalizeText(analystPart) === normalizeText(userName)) return true;

  if (respTokens.length >= 2) {
    return respTokens.every((rt) =>
      userTokens.some((ut) => ut === rt || (rt.length >= 2 && ut.startsWith(rt)))
    );
  }

  return userTokens.length === 1 && userTokens[0] === respTokens[0];
}

export function isSolicitacaoConcluida(item) {
  const sit = normalizeText(item?.situacao);
  if (!sit) return false;
  return CONCLUIDA_TERMS.some((term) => sit.includes(term));
}

export function isPendenteDominio(item) {
  const sit = normalizeText(item?.situacao);
  if (!sit) return false;
  return PENDENTE_DOMINIO_TERMS.some((term) => sit.includes(term));
}

export function isConcluidaOuRespondidaCliente(item) {
  if (isSolicitacaoConcluida(item)) return true;
  const sit = normalizeText(item?.situacao);
  if (!sit) return false;
  return sit.includes('respondido ao cliente') || sit.includes('respondida ao cliente');
}

export function isWithinSchedule(settings, nowDate = new Date()) {
  if (!settings?.horarioAtivo) return true;
  const days = Array.isArray(settings.diasSemana) ? settings.diasSemana : [1, 2, 3, 4, 5];
  if (!days.includes(nowDate.getDay())) return false;

  const parseMinutes = (hhmm, fallback) => {
    const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return fallback;
    return Number(m[1]) * 60 + Number(m[2]);
  };

  const startMin = parseMinutes(settings.horarioInicio, 8 * 60);
  const endMin = parseMinutes(settings.horarioFim, 18 * 60);
  const currentMin = nowDate.getHours() * 60 + nowDate.getMinutes();

  if (startMin <= endMin) {
    return currentMin >= startMin && currentMin <= endMin;
  }
  // Overnight shift support (e.g., 22:00 - 06:00)
  return currentMin >= startMin || currentMin <= endMin;
}

export function matchesNotifScope(item, scope, loggedUser) {
  if (!scope || scope === 'all') return true;
  const isMine = loggedUser ? isMinhaSolicitacao(item, loggedUser) : false;
  if (scope === 'mine') return isMine;
  if (scope === 'unassigned_or_mine') return !item?.responsavel || isMine;
  return true;
}

export function getClassificacaoTone(classificacaoId, classificacaoNome = '') {
  const id = String(classificacaoId || '');
  const nome = normalizeText(classificacaoNome);
  if (id === '10' || nome.includes('funcional')) return 'funcional';
  if (id === '1' || nome.includes('tecnica')) return 'tecnica';
  if (id === '11' || nome.includes('relatorio')) return 'relatorio';
  if (id === '4' || nome.includes('conversao')) return 'conversao';
  if (id === '9' || nome.includes('secundario')) return 'secundarios';
  if (id === '13' || nome.includes('performance')) return 'performance';
  if (id === '19' || nome.includes('externo')) return 'externo';
  return 'outro';
}

export function getSlaLevel(item, settings = DEFAULT_SETTINGS, now = Date.now()) {
  if (
    isSolicitacaoConcluida(item) ||
    isPendenteDominio(item) ||
    isConcluidaOuRespondidaCliente(item) ||
    !isRetornoAcionavel(item)
  ) {
    return 'none';
  }
  const refMs = Number(item?.ultimoTramiteMs || item?.entradaMs || 0);
  if (!Number.isFinite(refMs) || refMs <= 0) return 'none';

  const ageHours = (now - refMs) / (60 * 60 * 1000);
  if (!Number.isFinite(ageHours) || ageHours < 0) return 'none';

  const rawWarn = Number(settings?.slaWarnHours ?? 2);
  const rawCrit = Number(settings?.slaCritHours ?? 24);
  const warnH = Number.isFinite(rawWarn) && rawWarn >= 0 ? rawWarn : 2;
  const critH = Number.isFinite(rawCrit) && rawCrit >= 0 ? rawCrit : 24;

  if (critH > 0 && ageHours >= critH) return 'crit';
  if (warnH > 0 && ageHours >= warnH) return 'warn';
  return 'none';
}

export function compareSemver(a, b) {
  const parse = (v) =>
    String(v || '0.0.0')
      .trim()
      .split('.')
      .slice(0, 3)
      .map((n) => {
        const num = Number.parseInt(n, 10);
        return Number.isFinite(num) && num >= 0 ? num : 0;
      });
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}
