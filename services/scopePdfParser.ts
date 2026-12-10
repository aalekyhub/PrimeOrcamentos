/**
 * Interpreta o texto de um PDF de "Escopo de Trabalho" (tabela Item | Serviço | UND. | QNT. | Valor...).
 * Função pura: recebe os trechos de texto já posicionados, para poder ser testada sem navegador.
 */

export interface PdfTextItem {
  str: string;
  x: number;
  /** Origem embaixo da página (como no PDF): quanto maior, mais alto. */
  y: number;
  width: number;
  height: number;
}

export interface ScopeItem {
  code: string;
  description: string;
  unit: string;
  quantity: number;
  /** true quando a quantidade não foi encontrada no documento (assumido 1). */
  quantityMissing: boolean;
  section: string;
}

export interface ScopeDocument {
  documentTitle: string;
  address: string;
  inspectionDate: string;
  responsible: string;
  objective: string;
  items: ScopeItem[];
}

interface Line {
  y: number;
  height: number;
  tokens: PdfTextItem[];
  text: string;
}

const RE_ITEM_CODE = /^\d{1,3}(\.\d{1,3})+\.?$/;
const RE_SECTION = /^(\d{1,2})\s*[.\-)]\s*(?!\d)(\S.*)$/;

const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();

/** Junta trechos de uma mesma linha; só põe espaço quando há um vão entre eles. */
const joinTokens = (tokens: PdfTextItem[]) =>
  tokens
    .reduce((acc, t, i) => {
      if (i === 0) return t.str;
      const prev = tokens[i - 1];
      const gap = t.x - (prev.x + prev.width);
      const needsSpace = gap > 1 && !/\s$/.test(acc) && !/^\s/.test(t.str);
      return acc + (needsSpace ? ' ' : '') + t.str;
    }, '')
    .replace(/\s+/g, ' ')
    .trim();

const toLines = (items: PdfTextItem[]): Line[] => {
  const sorted = items.filter((i) => i.str.trim()).sort((a, b) => b.y - a.y || a.x - b.x);
  const groups: PdfTextItem[][] = [];
  for (const item of sorted) {
    const last = groups[groups.length - 1];
    if (last && Math.abs(last[0].y - item.y) <= 3) last.push(item);
    else groups.push([item]);
  }
  return groups.map((tokens) => {
    tokens.sort((a, b) => a.x - b.x);
    return {
      y: tokens[0].y,
      height: Math.max(...tokens.map((t) => t.height)),
      tokens,
      text: joinTokens(tokens),
    };
  });
};

interface Columns {
  descriptionX: number;
  unitLeft: number;
  unit: number;
  quantity: number;
  /** Centros das colunas depois da quantidade (valores), ignoradas na importação. */
  others: number[];
}

const center = (t: PdfTextItem) => t.x + t.width / 2;

const readHeader = (line: Line): Columns | null => {
  const find = (re: RegExp) => line.tokens.find((t) => re.test(plain(t.str)));
  const description = find(/^(SERVICO|SERVICOS|DESCRICAO|DISCRIMINACAO)/);
  const unit = find(/^(UND|UNID|UNIDADE|UN)\.?$/);
  const quantity = find(/^(QNT|QTD|QTDE|QUANT|QUANTIDADE)\.?$/);
  if (!description || !unit || !quantity) return null;
  return {
    descriptionX: description.x,
    unitLeft: unit.x,
    unit: center(unit),
    quantity: center(quantity),
    others: line.tokens.filter((t) => t.x > quantity.x + quantity.width).map(center),
  };
};

type ColumnName = 'description' | 'unit' | 'quantity' | 'other';

const columnOf = (t: PdfTextItem, cols: Columns): ColumnName => {
  if (t.x < cols.unitLeft - 12) return 'description';
  const c = center(t);
  const candidates: [ColumnName, number][] = [
    ['unit', cols.unit],
    ['quantity', cols.quantity],
    ...cols.others.map((x): [ColumnName, number] => ['other', x]),
  ];
  candidates.sort((a, b) => Math.abs(a[1] - c) - Math.abs(b[1] - c));
  return candidates[0][0];
};

export const normalizeUnit = (raw: string) => {
  const u = raw.trim().replace(/\.+$/, '').toLowerCase();
  if (!u) return 'un';
  if (['un', 'und', 'unid', 'unidade'].includes(u)) return 'un';
  if (u === 'm2') return 'm²';
  if (u === 'm3') return 'm³';
  return u;
};

export const parseQuantity = (raw: string): number | null => {
  const text = raw.replace(/\s/g, '');
  if (!/^\d{1,3}(\.\d{3})*(,\d+)?$|^\d+([.,]\d+)?$/.test(text)) return null;
  const normalized = text.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(text)
    ? text.replace(/\./g, '').replace(',', '.')
    : text;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
};

/** Valor escrito à direita de um rótulo como "Endereço:" na mesma linha. */
const labelValue = (lines: Line[], label: RegExp) => {
  for (let row = 0; row < lines.length; row++) {
    const line = lines[row];
    const index = line.tokens.findIndex((t) => label.test(plain(t.str)));
    if (index < 0) continue;

    const labelToken = line.tokens[index];
    const inline = labelToken.str.split(':').slice(1).join(':').trim();
    const sameLine = inline || joinTokens(line.tokens.slice(index + 1));

    // Valor que quebrou em mais de uma linha dentro da célula (ex.: endereço longo):
    // linhas coladas na do rótulo, escritas só na coluna do valor.
    const valueX = labelToken.x + labelToken.width;
    const wrapped = (neighbor: Line | undefined) =>
      neighbor && Math.abs(neighbor.y - line.y) <= 12 && neighbor.tokens.every((t) => t.x >= valueX)
        ? neighbor.text
        : '';

    return [wrapped(lines[row - 1]), sameLine, wrapped(lines[row + 1])].filter(Boolean).join(' ');
  }
  return '';
};

/** Parágrafo de apresentação: as linhas corridas logo acima de "Escopo dos serviços" (ou da tabela). */
const findObjective = (lines: Line[]) => {
  let end = lines.findIndex((l) => /^ESCOPO DOS SERVICOS/.test(plain(l.text)));
  if (end < 0) end = lines.findIndex((l) => readHeader(l) !== null);
  if (end < 0) return '';

  const picked: Line[] = [];
  let below = lines[end];
  for (let i = end - 1; i >= 0; i--) {
    const line = lines[i];
    const maxGap = picked.length === 0 ? 24 : 16;
    if (line.y - below.y > maxGap || line.text.includes(':')) break;
    picked.unshift(line);
    below = line;
  }
  const text = picked.map((l) => l.text).join(' ').trim();
  return text.length >= 40 ? text : '';
};

export const parseScopeDocument = (pages: PdfTextItem[][]): ScopeDocument => {
  const pageLines = pages.map(toLines);
  const first = pageLines[0] || [];

  const items: ScopeItem[] = [];
  let columns: Columns | null = null;
  let section = '';
  let lastRow: { item: ScopeItem; y: number } | null = null;

  for (const lines of pageLines) {
    lastRow = null;
    for (const line of lines) {
      const header = readHeader(line);
      if (header) {
        columns = header;
        continue;
      }

      // Título de etapa ("2. REVESTIMENTOS E ACABAMENTOS"). Pode vir antes do cabeçalho da tabela.
      const sectionMatch = RE_SECTION.exec(line.text);
      if (sectionMatch) {
        section = `${sectionMatch[1]}. ${sectionMatch[2].trim()}`.toUpperCase();
        lastRow = null;
        continue;
      }

      if (!columns) continue;

      const [firstToken, ...rest] = line.tokens;
      const code = firstToken.str.trim();

      if (RE_ITEM_CODE.test(code) && firstToken.x < columns.descriptionX) {
        const cols: Columns = columns;
        const pick = (name: ColumnName) => joinTokens(rest.filter((t) => columnOf(t, cols) === name));
        const quantity = parseQuantity(pick('quantity'));
        const item: ScopeItem = {
          code: code.replace(/\.$/, ''),
          description: pick('description'),
          unit: normalizeUnit(pick('unit')),
          quantity: quantity ?? 1,
          quantityMissing: quantity === null,
          section,
        };
        items.push(item);
        lastRow = { item, y: line.y };
        continue;
      }

      // Descrição que quebrou para a linha de baixo, dentro da mesma célula.
      const isContinuation =
        lastRow !== null &&
        lastRow.y - line.y <= 14 &&
        line.tokens.every((t) => columnOf(t, columns as Columns) === 'description') &&
        Math.abs(firstToken.x - columns.descriptionX) <= 8;

      if (isContinuation && lastRow) {
        lastRow.item.description = `${lastRow.item.description} ${line.text}`.trim();
        lastRow.y = line.y;
      } else {
        lastRow = null;
      }
    }
  }

  const titleLine = [...first].sort((a, b) => b.height - a.height)[0];

  return {
    documentTitle: titleLine?.text || '',
    address: labelValue(first, /^ENDERECO\s*:/),
    inspectionDate: labelValue(first, /^DATA (DA|DE) VISTORIA\s*:/),
    responsible: labelValue(first, /^RESPONSAVEL( TECNICO)?\s*:/),
    objective: findObjective(first),
    items: items.filter((i) => i.description),
  };
};

/** "ESCOPO DE TRABALHO – REFORMA APARTAMENTO" + endereço -> título da proposta. */
export const suggestProposalTitle = (doc: ScopeDocument) => {
  const parts = doc.documentTitle.split(/\s[–—-]\s/);
  const subject = parts.length > 1 ? parts.slice(1).join(' - ') : doc.documentTitle;
  return [subject, doc.address].filter(Boolean).join(' - ').toUpperCase();
};

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** HTML da descrição técnica: objetivo e escopo por etapa, mantendo a numeração do documento. */
export const buildScopeDescriptionHtml = (objective: string, items: ScopeItem[]) => {
  const html: string[] = [];
  if (objective.trim()) html.push(`<p>${escapeHtml(objective.trim())}</p>`, '<p><br></p>');
  if (items.length > 0) html.push('<p><strong>ESCOPO DOS SERVIÇOS</strong></p>');

  let current: string | null = null;
  for (const item of items) {
    if (item.section !== current) {
      current = item.section;
      if (current) html.push('<p><br></p>', `<p><strong>${escapeHtml(current)}</strong></p>`);
    }
    html.push(`<p>${escapeHtml(item.code)} – ${escapeHtml(item.description.trim())}</p>`);
  }
  return html.join('');
};
