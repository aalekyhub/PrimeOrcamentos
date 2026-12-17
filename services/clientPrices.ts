import { ServiceOrder, OrderStatus } from '../types';

/**
 * Histórico de preços por cliente.
 *
 * Não há tabela própria: o histórico é montado a partir dos orçamentos já salvos do cliente
 * (aprovados em diante e os pendentes), então nunca fica diferente do que está nos orçamentos.
 */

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
    excludeOrderIds: string[] = []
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
