/**
 * Lê a lista de materiais de uma planilha Excel: descrição, quantidade, unidade e valor unitário.
 * Funções puras: recebem a pasta de trabalho já aberta pelo SheetJS.
 */
import type { WorkBook, WorkSheet } from 'xlsx';

export interface SheetMaterial {
  name: string;
  unit: string;
  quantity: number;
  unitCost: number;
  /** Título de etapa da planilha ("1. Demolição"), só para conferência. */
  section: string;
}

export interface MaterialSheet {
  sheetName: string;
  items: SheetMaterial[];
}

const plain = (value: unknown) =>
  String(value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();

export const parseSheetNumber = (value: unknown): number | null => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const text = String(value ?? '').replace(/R\$|\s/g, '');
  if (!/^-?\d{1,3}(\.\d{3})*(,\d+)?$|^-?\d+([.,]\d+)?$/.test(text)) return null;
  const normalized = text.includes(',') || /^-?\d{1,3}(\.\d{3})+$/.test(text)
    ? text.replace(/\./g, '').replace(',', '.')
    : text;
  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
};

const round = (value: number, places: number) => Math.round(value * 10 ** places) / 10 ** places;

const RE_REFERENCE = /^=?(?:'((?:[^']|'')+)'|([^'!+\-*/()]+))!\$?([A-Z]{1,3})\$?(\d+)$/;

/**
 * Valor de uma célula. Planilha gerada por programa e nunca recalculada no Excel traz a fórmula
 * sem o resultado; nesse caso segue referências simples como =Quantitativos!B5.
 */
const cellValue = (workbook: WorkBook, sheet: WorkSheet, address: string, depth = 0): unknown => {
  const cell = sheet[address];
  if (!cell) return '';
  const empty = cell.t === 'z' || cell.v === undefined || cell.v === '';
  if (empty && cell.f && depth < 4) {
    const match = RE_REFERENCE.exec(String(cell.f));
    const target = match && workbook.Sheets[(match[1] || match[2]).replace(/''/g, "'")];
    return match && target ? cellValue(workbook, target, `${match[3]}${match[4]}`, depth + 1) : '';
  }
  return empty ? '' : cell.v;
};

const columnName = (index: number): string =>
  index < 26 ? String.fromCharCode(65 + index) : columnName(Math.floor(index / 26) - 1) + columnName(index % 26);

const toRows = (workbook: WorkBook, sheet: WorkSheet): unknown[][] => {
  const last = /([A-Z]+)(\d+)$/.exec(sheet['!ref'] || '');
  if (!last) return [];
  const columns = Math.min(30, last[1].split('').reduce((acc, c) => acc * 26 + c.charCodeAt(0) - 64, 0));
  const lines = Math.min(3000, Number(last[2]));
  return Array.from({ length: lines }, (_, row) =>
    Array.from({ length: columns }, (_, col) => cellValue(workbook, sheet, `${columnName(col)}${row + 1}`))
  );
};

const RE_QUANTITY = /^(QUANTIDADE|QUANT|QTDE|QTD|QNT)\b/;
const RE_UNIT = /^(UNIDADE|UNID|UND|UN)\.?$/;
const RE_UNIT_PRICE = /(VALORE?|PRECO|CUSTO|VLR?\.?|R\$)\s*\.?\s*UNIT/;
const RE_DESCRIPTION = [/^(MATERIAL|MATERIAIS|DESCRICAO|INSUMO|PRODUTO|DISCRIMINACAO)/, /^ITEM/];

/** Acha o cabeçalho. A coluna da descrição pode ter o título uma ou duas linhas acima. */
const findHeader = (rows: unknown[][]) => {
  for (let row = 0; row < Math.min(rows.length, 40); row++) {
    const cells = rows[row].map(plain);
    const quantity = cells.findIndex((c) => RE_QUANTITY.test(c));
    if (quantity < 0) continue;

    const nearby = [row, row - 1, row - 2].filter((r) => r >= 0).map((r) => rows[r].map(plain));
    let description = -1;
    for (const pattern of RE_DESCRIPTION) {
      for (const line of nearby) {
        if (description < 0) description = line.findIndex((c) => pattern.test(c));
      }
    }
    if (description < 0) description = 0;
    if (description === quantity) continue;

    return {
      row,
      description,
      quantity,
      unit: cells.findIndex((c) => RE_UNIT.test(c)),
      unitCost: cells.findIndex((c) => RE_UNIT_PRICE.test(c)),
    };
  }
  return null;
};

const parseSheet = (rows: unknown[][]): SheetMaterial[] => {
  const header = findHeader(rows);
  if (!header) return [];

  const items: SheetMaterial[] = [];
  let section = '';
  // A própria linha do cabeçalho pode trazer o título da primeira etapa na coluna da descrição.
  const headerText = String(rows[header.row][header.description] ?? '').trim();
  if (/^\d+\s*[.\-)]/.test(headerText)) section = headerText;

  for (const line of rows.slice(header.row + 1)) {
    const name = String(line[header.description] ?? '').trim();
    if (!name || /^(SUB)?TOTAL\b/.test(plain(name))) continue;

    const quantity = parseSheetNumber(line[header.quantity]);
    const unitCost = header.unitCost >= 0 ? parseSheetNumber(line[header.unitCost]) : null;
    const unit = header.unit >= 0 ? String(line[header.unit] ?? '').trim() : '';

    // Só descrição, sem número nem unidade: é título de etapa ou observação.
    if (quantity === null && unitCost === null) {
      if (!unit) section = name;
      continue;
    }

    items.push({
      name,
      unit: unit || 'un',
      quantity: round(Math.max(0, quantity ?? 0), 4),
      unitCost: round(Math.max(0, unitCost ?? 0), 2),
      section,
    });
  }
  return items;
};

/** Usa a aba "Lista de Materiais" (ou outra com "material" no nome); senão, a primeira que tiver a tabela. */
export const parseMaterialWorkbook = (workbook: WorkBook): MaterialSheet | null => {
  const score = (name: string) => (/LISTA.*MATERIA/.test(plain(name)) ? 0 : /MATERIA/.test(plain(name)) ? 1 : 2);
  const names = [...workbook.SheetNames].sort((a, b) => score(a) - score(b));

  for (const sheetName of names) {
    const items = parseSheet(toRows(workbook, workbook.Sheets[sheetName]));
    if (items.length > 0) return { sheetName, items };
  }
  return null;
};
