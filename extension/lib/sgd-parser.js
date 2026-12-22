import { SGD_BASE_URL, SGD_SSC_URL_PREFIX } from './constants.js';

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  aacute: 'á', Aacute: 'Á',
  agrave: 'à', Agrave: 'À',
  acirc: 'â', Acirc: 'Â',
  atilde: 'ã', Atilde: 'Ã',
  eacute: 'é', Eacute: 'É',
  ecirc: 'ê', Ecirc: 'Ê',
  iacute: 'í', Iacute: 'Í',
  oacute: 'ó', Oacute: 'Ó',
  ocirc: 'ô', Ocirc: 'Ô',
  otilde: 'õ', Otilde: 'Õ',
  uacute: 'ú', Uacute: 'Ú',
  uuml: 'ü', Uuml: 'Ü',
  ccedil: 'ç', Ccedil: 'Ç',
  ordm: 'º', ordf: 'ª',
  ndash: '–', mdash: '—',
};

export function decodeHtmlEntities(input) {
  if (!input) return '';
  return String(input)
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&([a-zA-Z]+);/g, (full, name) => (name in NAMED_ENTITIES ? NAMED_ENTITIES[name] : full));
}

function stripTags(html) {
  return decodeHtmlEntities(String(html || '').replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function parseAttributes(tagStr) {
  const attrs = {};
  const attrRegex = /([a-zA-Z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  // Skip tag name itself
  const body = tagStr.replace(/^<\s*[a-zA-Z0-9:_-]+/, '').replace(/\/?\s*>$/, '');
  let match;
  while ((match = attrRegex.exec(body)) !== null) {
    const key = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[key] = decodeHtmlEntities(val);
  }
  return attrs;
}

/**
 * Checks whether the returned HTML is a valid authenticated SGD sscs.html page,
 * or if the user hit AWS WAF / CAPTCHA or an expired login screen.
 */
export function detectPageStatus(html) {
  const text = String(html || '');
  if (!text.trim()) {
    return {
      ok: false,
      reason: 'empty',
      message: 'Resposta vazia do SGD. Verifique sua conexão.',
    };
  }

  const hasForm = /<form\b[^>]*\bid=["']relSscForm["']/i.test(text);
  if (hasForm) {
    return { ok: true, reason: 'ok', message: '' };
  }

  if (
    text.includes('captcha-container') ||
    text.includes('Human Verification')
  ) {
    return {
      ok: false,
      reason: 'waf',
      message: 'Verificação humana (CAPTCHA) ativa no SGD. Abra o SGD no navegador para liberar a sessão.',
    };
  }

  if (text.includes('AwsWafIntegration')) {
    return {
      ok: false,
      reason: 'waf_challenge',
      message: 'O SGD solicitou renovação de sessão de segurança (WAF). Recarregue a aba do SGD (F5) para liberar imediatamente.',
    };
  }

  if (
    /\b429\b/.test(text) &&
    /too many requests|rate\s*limit|muitas requisi/i.test(text)
  ) {
    return {
      ok: false,
      reason: 'rate_limit',
      message: 'Limite temporário de requisições do SGD atingido (Erro 429). A extensão entrou em pausa automática.',
    };
  }

  const looksLikeLogin =
    /type=["']password["']/i.test(text) ||
    /j_security_check/i.test(text) ||
    /login/i.test(text);
  return {
    ok: false,
    reason: 'auth',
    message: looksLikeLogin
      ? 'Sessão expirada ou não autenticado no SGD. Faça login no SGD e clique em Atualizar.'
      : 'Não foi possível localizar o formulário do SGD. Abra a tela de solicitações no navegador.',
  };
}

/**
 * Extracts the currently logged-in SGD user ID and full name from the navbar link
 * (`/comum/faces/alt-usuario.html?usuario=1502216...`), falling back to the responsavel select.
 */
export function extractLoggedUser(html, responsavelOptions = []) {
  const navMatch = String(html || '').match(
    /<a\b[^>]*href=["'][^"']*alt-usuario\.html\?[^"']*usuario=(\d+)[^"']*["'][^>]*>([\s\S]*?)<\/a>/i
  );
  if (navMatch) {
    const id = navMatch[1];
    const nome = stripTags(navMatch[2]);
    if (nome) return { id, nome };
  }

  const nonAll = (responsavelOptions || []).filter((o) => String(o.value) !== '0' && o.label);
  if (nonAll.length === 1) {
    return { id: String(nonAll[0].value), nome: nonAll[0].label };
  }

  return null;
}

/**
 * Extracts ViewState directly from any sscs.html response.
 */
export function extractViewState(html) {
  const inputRegex = /<input\b[^>]*>/gi;
  let m;
  while ((m = inputRegex.exec(html)) !== null) {
    const attrs = parseAttributes(m[0]);
    if (attrs.name === 'javax.faces.ViewState' && attrs.value) {
      return attrs.value;
    }
  }
  return '';
}

/**
 * Parses `<form id="relSscForm">` to obtain default browser-submitted fields,
 * `javax.faces.ViewState`, and live `<select>` options (classificações, situações, responsáveis).
 */
export function parseRelSscForm(html) {
  const formMatch = html.match(/<form\b[^>]*\bid=["']relSscForm["'][^>]*>([\s\S]*?)<\/form>/i);
  const formHtml = formMatch ? formMatch[1] : html;

  const fields = [];
  const allCheckboxValues = {
    'relSscForm:sistemas': [],
    'relSscForm:unidades': [],
  };
  const selectOptions = {
    classificacao: [],
    situacao: [],
    responsavel: [],
  };

  // Extract <input> tags
  const inputRegex = /<input\b[^>]*>/gi;
  let match;
  while ((match = inputRegex.exec(formHtml)) !== null) {
    const attrs = parseAttributes(match[0]);
    const name = attrs.name;
    if (!name) continue;
    if ('disabled' in attrs) continue;

    const type = (attrs.type || 'text').toLowerCase();
    if (type === 'submit' || type === 'button' || type === 'reset' || type === 'image' || type === 'file') {
      continue;
    }
    if (type === 'checkbox' && name in allCheckboxValues && attrs.value) {
      allCheckboxValues[name].push(attrs.value);
    }
    if (type === 'checkbox' || type === 'radio') {
      if (!('checked' in attrs)) continue;
      fields.push([name, attrs.value !== undefined && attrs.value !== '' ? attrs.value : 'on']);
    } else {
      fields.push([name, attrs.value ?? '']);
    }
  }

  // Extract <select> tags and their <option>s
  const selectRegex = /<select\b([^>]*)>([\s\S]*?)<\/select>/gi;
  while ((match = selectRegex.exec(formHtml)) !== null) {
    const selectAttrs = parseAttributes(`<select ${match[1]}>`);
    const name = selectAttrs.name;
    if (!name) continue;

    const options = [];
    const optRegex = /<option\b([^>]*)>([\s\S]*?)<\/option>/gi;
    let optMatch;
    while ((optMatch = optRegex.exec(match[2])) !== null) {
      const optAttrs = parseAttributes(`<option ${optMatch[1]}>`);
      const label = stripTags(optMatch[2]);
      const value = optAttrs.value !== undefined ? optAttrs.value : label;
      options.push({
        value,
        label,
        selected: 'selected' in optAttrs,
      });
    }

    if (name === 'relSscForm:classificacao') {
      selectOptions.classificacao = options
        .filter((o) => o.value !== '0')
        .map(({ value, label }) => ({ value, label }));
    } else if (name === 'relSscForm:situacao') {
      selectOptions.situacao = options.map(({ value, label }) => ({ value, label }));
    } else if (name === 'relSscForm:responsavel') {
      selectOptions.responsavel = options.map(({ value, label }) => ({ value, label }));
    }

    if ('disabled' in selectAttrs) continue;

    const selectedOpts = options.filter((o) => o.selected);
    if (selectedOpts.length > 0) {
      for (const opt of selectedOpts) {
        fields.push([name, opt.value]);
      }
    } else if (options.length > 0 && !('multiple' in selectAttrs)) {
      fields.push([name, options[0].value]);
    }
  }

  const viewState = extractViewState(formHtml) || extractViewState(html);

  return {
    fields,
    allCheckboxValues,
    viewState,
    options: selectOptions,
  };
}

const OVERRIDDEN_FIELDS = new Set([
  'relSscForm:classificacao',
  'relSscForm:situacao',
  'relSscForm:responsavel',
  'relSscForm:dataInicio',
  'relSscForm:dataFim',
  'relSscForm:dataTramiteInicio',
  'relSscForm:dataTramiteFim',
  'relSscForm:numeroSsc',
  'relSscForm:palavraChave',
  'relSscForm:exibirResponsavel',
  'relSscForm:exibirResponsavelAlocacao',
  'relSscForm:sistemasNome',
  'relSscForm:sistemasGrupo',
  'relSscForm:sistemas',
  'relSscForm:modulosNome',
  'relSscForm:modulosGrupo',
  'relSscForm:topicosNome',
  'relSscForm:topicosGrupo',
  'relSscForm:origemSuportesNome',
  'relSscForm:origemSuportesGrupo',
  'relSscForm:unidadeNome',
  'relSscForm:inputCheckUnidadeTodas',
  'relSscForm:unidades',
  'relSscForm:visualizado',
  'relSscForm:atualizarBtn',
  'relSscForm:incluirSSCBtn',
  'relSscForm:incluirSSCHiddenBtn',
  'javax.faces.ViewState',
]);

// Matches SGD's own limparCamposFiltroEntrada() behavior so old pending SSCs aren't cut off by date
const CLEAR_DATES_SITUACOES = new Set(['-1', '-2', '-3', '-4']);

function formatSgdDate(date) {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yy = String(date.getFullYear()).slice(-2);
  return `${dd}/${mm}/${yy}`;
}

/**
 * Builds the `application/x-www-form-urlencoded` body for POST /sgsc/faces/sscs.html.
 */
export function buildSearchParams(parsedForm, {
  classificacaoId,
  situacaoId = '-1',
  responsavelId = '0',
  periodoDias = 90,
  viewState,
}) {
  const params = new URLSearchParams();

  let defaultDataInicio = '';
  let defaultDataFim = '';

  for (const [name, value] of parsedForm.fields) {
    if (name === 'relSscForm:dataInicio') defaultDataInicio = value;
    if (name === 'relSscForm:dataFim') defaultDataFim = value;
    if (OVERRIDDEN_FIELDS.has(name)) continue;
    params.append(name, value);
  }

  // Always show Responsável and Alocação columns in the results table
  params.set('relSscForm:exibirResponsavel', 'on');
  params.set('relSscForm:exibirResponsavelAlocacao', 'on');

  // Replicate jQuery(document).ready() labels and ensure all Sistemas & Unidades are selected
  params.set('relSscForm:sistemasNome', 'Todos');
  params.set('relSscForm:sistemasGrupo', 'on');
  for (const sisVal of parsedForm.allCheckboxValues?.['relSscForm:sistemas'] || []) {
    params.append('relSscForm:sistemas', sisVal);
  }

  params.set('relSscForm:modulosNome', 'Todos');
  params.set('relSscForm:modulosGrupo', 'on');
  params.set('relSscForm:topicosNome', 'Todos');
  params.set('relSscForm:topicosGrupo', 'on');
  params.set('relSscForm:origemSuportesNome', 'Todos');
  params.set('relSscForm:origemSuportesGrupo', 'on');

  params.set('relSscForm:unidadeNome', 'Todas');
  params.set('relSscForm:inputCheckUnidadeTodas', 'on');
  for (const uniVal of parsedForm.allCheckboxValues?.['relSscForm:unidades'] || []) {
    params.append('relSscForm:unidades', uniVal);
  }

  const sitStr = String(situacaoId);
  params.set('relSscForm:situacao', sitStr);
  params.set('relSscForm:classificacao', String(classificacaoId));
  params.set('relSscForm:responsavel', String(responsavelId));

  const days = Number(periodoDias);
  if (CLEAR_DATES_SITUACOES.has(sitStr) || days === 0) {
    params.set('relSscForm:dataInicio', '');
    params.set('relSscForm:dataFim', '');
  } else if (Number.isFinite(days) && days > 0 && days !== 90) {
    const fim = new Date();
    const ini = new Date(fim.getTime() - days * 24 * 60 * 60 * 1000);
    params.set('relSscForm:dataInicio', formatSgdDate(ini));
    params.set('relSscForm:dataFim', formatSgdDate(fim));
  } else {
    if (!defaultDataInicio || !defaultDataFim) {
      const fim = new Date();
      const ini = new Date(fim.getTime() - 90 * 24 * 60 * 60 * 1000);
      defaultDataInicio = defaultDataInicio || formatSgdDate(ini);
      defaultDataFim = defaultDataFim || formatSgdDate(fim);
    }
    params.set('relSscForm:dataInicio', defaultDataInicio);
    params.set('relSscForm:dataFim', defaultDataFim);
  }

  params.set('relSscForm:dataTramiteInicio', '');
  params.set('relSscForm:dataTramiteFim', '');
  params.set('relSscForm:numeroSsc', '');
  params.set('relSscForm:palavraChave', '');
  params.set('relSscForm:atualizarBtn', 'Atualizar');
  params.set('javax.faces.ViewState', viewState || parsedForm.viewState);

  return params;
}

/**
 * Extracts any visible JSF/SGD warning or error messages returned in HTML.
 */
export function extractPageMessages(html) {
  const messages = [];
  const msgRegex = /<(?:ul|span|div|li)\b[^>]*class=["'][^"']*(?:error|erro|warn|alert|msg|mensagem)[^"']*["'][^>]*>([\s\S]*?)<\/(?:ul|span|div|li)>/gi;
  let m;
  while ((m = msgRegex.exec(html)) !== null) {
    const txt = stripTags(m[1]);
    if (txt && txt.length >= 3 && txt.length <= 240 && !messages.includes(txt)) {
      messages.push(txt);
    }
  }
  const jsAlertMatch = html.match(/alert\(\s*['"]([^'"]{3,200})['"]\s*\)/i);
  if (jsAlertMatch) {
    messages.push(decodeHtmlEntities(jsAlertMatch[1]));
  }
  return messages.slice(0, 5);
}

function extractHiddenTimestamp(cellHtml) {
  if (!cellHtml) return null;
  const spanMatch = cellHtml.match(/<span[^>]*>\s*(\d{10,14})\s*<\/span>/i);
  if (spanMatch) return Number(spanMatch[1]);
  const jsMatch = cellHtml.match(/ajustarTempo\(\s*(\d{10,14})/);
  if (jsMatch) return Number(jsMatch[1]);
  return null;
}

/**
 * Parses all rows from `<table class="tableSorter">` in sscs.html.
 */
export function parseSolicitacoes(html, classificacaoMeta = { id: '0', nome: '' }) {
  const totalMatch = html.match(/<b>\s*Itens\s+Listados:\s*<\/b>\s*(\d+)/i);
  const totalListed = totalMatch ? Number(totalMatch[1]) : null;

  const tableMatch = html.match(
    /<table\b[^>]*class=["'][^"']*\btableSorter\b[^"']*["'][^>]*>([\s\S]*?)<\/table>/i
  );

  if (!tableMatch) {
    return {
      items: [],
      totalListed: totalListed ?? 0,
      hasTableSorter: false,
      hasItensLabel: Boolean(totalMatch),
    };
  }

  const tableHtml = tableMatch[1];
  const tbodyMatch = tableHtml.match(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i);
  const rowsHtml = tbodyMatch ? tbodyMatch[1] : tableHtml;

  const items = [];
  const trRegex = /<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi;
  let trMatch;

  while ((trMatch = trRegex.exec(rowsHtml)) !== null) {
    const trAttrs = parseAttributes(`<tr ${trMatch[1]}>`);
    const trBody = trMatch[2];

    if (!trBody.includes('td:assunto_') && !trBody.includes('td:seq_revenda_')) {
      continue;
    }

    const cells = {};
    const tdRegex = /<td\b([^>]*)>([\s\S]*?)<\/td>/gi;
    let tdMatch;
    while ((tdMatch = tdRegex.exec(trBody)) !== null) {
      const tdAttrs = parseAttributes(`<td ${tdMatch[1]}>`);
      const id = tdAttrs.id || '';
      const idKeyMatch = id.match(/^td:([a-z_]+)_\d+$/i);
      if (idKeyMatch) {
        cells[idKeyMatch[1]] = tdMatch[2];
      }
    }

    const numero = stripTags(cells.seq_revenda || '');
    const assuntoCell = cells.assunto || '';
    const linkMatch = assuntoCell.match(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);

    let href = '';
    let assunto = stripTags(assuntoCell);
    let sscId = '';

    if (linkMatch) {
      href = decodeHtmlEntities(linkMatch[1]);
      assunto = stripTags(linkMatch[2]);
      const sscParam = href.match(/[?&]ssc=(\d+)/i);
      if (sscParam) sscId = sscParam[1];
    }

    const url = href
      ? (href.startsWith('http') ? href : `${SGD_BASE_URL}${href.startsWith('/') ? '' : '/'}${href}`)
      : (sscId ? `${SGD_SSC_URL_PREFIX}${sscId}` : `${SGD_BASE_URL}/sgsc/faces/sscs.html`);

    const entradaMs = extractHiddenTimestamp(cells.entrada);
    const ultimoTramiteMs = extractHiddenTimestamp(cells.ultimo_tramite);
    const diasRaw = stripTags(cells.dias || '');
    const dias = /^\d+$/.test(diasRaw) ? Number(diasRaw) : null;
    const tramitesRaw = stripTags(cells.qnd_tramites || '');
    const qndTramites = /^\d+$/.test(tramitesRaw) ? Number(tramitesRaw) : null;
    const modulo = stripTags(cells.nome_modulo || '');

    const respRaw = stripTags(cells.responsavel_tecnico || '');
    const responsavel = respRaw === '-' ? '' : respRaw;

    const alocRaw = stripTags(cells.alocacao_responsavel_tecnico || '');
    const alocacao = alocRaw === '-' ? '' : alocRaw;

    const sitCell = cells.situacao_figura || '';
    const sitCodeMatch = sitCell.match(/<span[^>]*>\s*(\d+)\s*<\/span>/i);
    const sitTitleMatch = sitCell.match(/title=["']([^"']+)["']/i);
    const situacaoCodigo = sitCodeMatch ? sitCodeMatch[1] : '';
    const situacao = sitTitleMatch ? decodeHtmlEntities(sitTitleMatch[1]).trim() : stripTags(sitCell);

    const key = sscId || numero;
    if (!key) continue;

    items.push({
      key,
      sscId,
      numero,
      assunto,
      modulo,
      responsavel,
      alocacao,
      situacao,
      situacaoCodigo,
      dias,
      qndTramites,
      entradaMs,
      ultimoTramiteMs,
      critical: (trAttrs.class || '').includes('tableListaRowCritical'),
      url,
      classificacaoId: String(classificacaoMeta.id),
      classificacaoNome: String(classificacaoMeta.nome || ''),
    });
  }

  return {
    items,
    totalListed: totalListed ?? items.length,
    hasTableSorter: true,
    hasItensLabel: Boolean(totalMatch),
  };
}
