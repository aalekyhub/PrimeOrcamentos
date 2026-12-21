import { ServiceOrder, OrderStatus } from '../types';
import { roundMoney } from './formatUtils';
import { financeUtils } from './financeUtils';
import { refreshPaymentText } from './paymentTerms';

/**
 * Histórico de preços por cliente.
 *
 * O histórico é montado a partir dos orçamentos já salvos do cliente (aprovados em diante e os
 * pendentes). Por cima dele existe a tabela de preços do cliente (ClientPrice), editável: o valor
 * da tabela vale mais que o histórico, e os orçamentos pendentes podem ser atualizados a partir dela.
 */

/** Preço combinado de um serviço para um cliente (tabela `client_prices`). */
export interface ClientPrice {
    id: string;
    customer_id: string;
    item_key: string;      // descrição normalizada (normalizeDescription)
    description: string;
    unit: string;
    price: number;
    updated_at: string;    // ISO
}

export const CLIENT_PRICES_KEY = 'serviflow_client_prices';

export const clientPriceId = (customerId: string, itemKey: string): string =>
    `${customerId}::${itemKey.replace(/ /g, '_')}`;

export interface PriceEntry {
    price: number;
    description: string;
    quantity: number;
    unit: string;
    date: string;      // AAAA-MM-DD
    orderId: string;   // número do orçamento (ORC-...)
}

export interface PriceBookItem {
    key: string;
    description: string;
    unit: string;
    entries: PriceEntry[]; // do mais novo para o mais antigo
    last: PriceEntry;
    words: Set<string>;    // palavras da descrição, para achar itens parecidos
    table?: ClientPrice;   // preço fixado na tabela do cliente (vale mais que o histórico)
}

export type PriceBook = Map<string, PriceBookItem>;

export interface PriceMatch {
    item: PriceBookItem;
    exact: boolean;
}

// Rascunho e cancelado ficam de fora; os pendentes contam, pois já foram enviados ao cliente.
const COUNTED_STATUSES: string[] = [
    OrderStatus.PENDING,
    OrderStatus.APPROVED,
    OrderStatus.IN_PROGRESS,
    OrderStatus.COMPLETED,
    OrderStatus.PAID
];

/** Chave de comparação: sem acento, maiúsculas, sem pontuação e sem espaço sobrando. */
export const normalizeDescription = (text: string): string =>
    (text || '')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, ' ')
        .trim();

const tokens = (key: string): Set<string> => new Set(key.split(' ').filter(word => word.length >= 3));

const similarity = (a: Set<string>, b: Set<string>): number => {
    if (a.size === 0 || b.size === 0) return 0;
    let common = 0;
    a.forEach(word => { if (b.has(word)) common++; });
    return common / (a.size + b.size - common);
};

export const SIMILARITY_THRESHOLD = 0.6;

export const buildPriceBook = (
    orders: ServiceOrder[],
    customerId: string,
    excludeOrderIds: string[] = [],
    tablePrices: ClientPrice[] = []
): PriceBook => {
    const book: PriceBook = new Map();
    if (!customerId) return book;

    // O mesmo orçamento aparece de novo na O.S. gerada a partir dele: conta uma vez só.
    const seen = new Set<string>();

    orders
        .filter(order =>
            order.customerId === customerId &&
            COUNTED_STATUSES.includes(order.status) &&
            !excludeOrderIds.includes(order.id) &&
            !(order.originBudgetId && excludeOrderIds.includes(order.originBudgetId))
        )
        .forEach(order => {
            const origin = order.originBudgetId || order.id;
            (order.items || []).forEach(item => {
                const price = Number(item.unitPrice);
                const key = normalizeDescription(item.description);
                if (!key || !Number.isFinite(price) || price <= 0) return;

                const dedupe = `${origin}|${key}|${price}`;
                if (seen.has(dedupe)) return;
                seen.add(dedupe);

                const entry: PriceEntry = {
                    price,
                    description: item.description.trim(),
                    quantity: Number(item.quantity) || 0,
                    unit: item.unit || '',
                    date: (order.createdAt || '').slice(0, 10),
                    orderId: origin
                };

                const existing = book.get(key);
                if (existing) existing.entries.push(entry);
                else book.set(key, { key, description: item.description.trim(), unit: entry.unit, entries: [entry], last: entry, words: tokens(key) });
            });
        });

    book.forEach(item => {
        item.entries.sort((a, b) => b.date.localeCompare(a.date));
        item.last = item.entries[0];
        item.unit = item.last.unit || item.unit;
        item.description = item.last.description;
    });

    // Tabela do cliente: o valor fixado passa a ser o "último" valor do serviço.
    tablePrices
        .filter(row => row.customer_id === customerId && row.item_key)
        .forEach(row => {
            const entry: PriceEntry = {
                price: Number(row.price),
                description: row.description,
                quantity: 0,
                unit: row.unit || '',
                date: (row.updated_at || '').slice(0, 10),
                orderId: 'TABELA'
            };
            const existing = book.get(row.item_key);
            if (existing) {
                existing.table = row;
                existing.last = entry;
                existing.unit = entry.unit || existing.unit;
                existing.description = row.description || existing.description;
            } else {
                book.set(row.item_key, {
                    key: row.item_key,
                    description: row.description,
                    unit: entry.unit,
                    entries: [],
                    last: entry,
                    words: tokens(row.item_key),
                    table: row
                });
            }
        });

    return book;
};

/** Acha o preço de um serviço: igual (ignorando acento/maiúscula) ou, se não houver, o mais parecido. */
export const findPrice = (book: PriceBook | null | undefined, description: string): PriceMatch | null => {
    if (!book || book.size === 0) return null;
    const key = normalizeDescription(description);
    if (!key) return null;

    const exact = book.get(key);
    if (exact) return { item: exact, exact: true };

    const wanted = tokens(key);
    let best: PriceBookItem | null = null;
    let bestScore = 0;
    book.forEach(item => {
        const score = similarity(wanted, item.words);
        if (score > bestScore) { bestScore = score; best = item; }
    });

    return best && bestScore >= SIMILARITY_THRESHOLD ? { item: best, exact: false } : null;
};

export const formatPriceDate = (isoDate: string): string => isoDate.split('-').reverse().join('/');

// ---------------------------------------------------------------------------
// Atualização dos orçamentos a partir da tabela do cliente
// ---------------------------------------------------------------------------

export interface PriceUpdate {
    order: ServiceOrder;      // como está salvo
    updated: ServiceOrder;    // com os preços da tabela e totais recalculados
    changedItems: { description: string; from: number; to: number }[];
    totalBefore: number;
    totalAfter: number;
}

const rate = (order: ServiceOrder, name: 'taxRate' | 'bdiRate' | 'inssRate'): number => {
    // Algumas linhas antigas vêm do banco com o nome da coluna em minúsculas ou com sublinhado.
    const o: any = order;
    const lower = name.toLowerCase();
    const snake = name.replace(/[A-Z]/g, c => `_${c.toLowerCase()}`);
    return Number(o[name] ?? o[lower] ?? o[snake] ?? 0) || 0;
};

/** Aplica ao orçamento os preços da tabela. Devolve null se nenhum item muda. */
export const applyTablePrices = (order: ServiceOrder, tablePrices: ClientPrice[]): PriceUpdate | null => {
    const byKey = new Map<string, ClientPrice>();
    tablePrices.filter(row => row.customer_id === order.customerId).forEach(row => byKey.set(row.item_key, row));
    if (byKey.size === 0) return null;

    const changedItems: PriceUpdate['changedItems'] = [];
    const items = (order.items || []).map(item => {
        const row = byKey.get(normalizeDescription(item.description));
        if (!row) return item;
        const to = roundMoney(Number(row.price));
        const from = roundMoney(Number(item.unitPrice));
        if (!(to > 0) || to === from) return item;
        changedItems.push({ description: item.description, from, to });
        return { ...item, unitPrice: to };
    });
    if (changedItems.length === 0) return null;

    const subtotal = roundMoney(items.reduce((sum, item) => sum + (Number(item.unitPrice) || 0) * (Number(item.quantity) || 0), 0));
    const gross = roundMoney(financeUtils.calculateGrossTotal(subtotal, rate(order, 'bdiRate'), rate(order, 'taxRate'), rate(order, 'inssRate')));
    const total = roundMoney(gross - financeUtils.calculateDiscount(gross, order.discount, order.discountType));

    // Condição de pagamento gerada pelo sistema acompanha o novo total; texto escrito à mão fica como está.
    const paymentTerms = refreshPaymentText(order.paymentTerms || '', total, order.paymentEntryPercent ?? 30) || order.paymentTerms;

    return {
        order,
        updated: { ...order, items, totalAmount: total, paymentTerms },
        changedItems,
        totalBefore: roundMoney(Number(order.totalAmount) || 0),
        totalAfter: total
    };
};

/**
 * Orçamentos PENDENTES do cliente que estão com preço diferente da tabela.
 * Aprovados em diante nunca entram, nem os que têm valor fechado (contractPrice).
 */
export const buildPriceUpdates = (
    orders: ServiceOrder[],
    customerId: string,
    tablePrices: ClientPrice[],
    excludeOrderIds: string[] = []
): PriceUpdate[] => {
    if (!customerId || tablePrices.length === 0) return [];
    return orders
        .filter(order =>
            order.customerId === customerId &&
            order.status === OrderStatus.PENDING &&
            !(order.contractPrice && order.contractPrice > 0) &&
            !excludeOrderIds.includes(order.id)
        )
        .map(order => applyTablePrices(order, tablePrices))
        .filter((update): update is PriceUpdate => update !== null)
        .sort((a, b) => a.order.id.localeCompare(b.order.id));
};
