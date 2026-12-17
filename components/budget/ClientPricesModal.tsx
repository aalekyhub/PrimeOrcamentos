import React, { useMemo, useState } from 'react';
import { X, Search, Plus, ChevronDown, ChevronRight } from 'lucide-react';
import { PriceBook, PriceBookItem, normalizeDescription, formatPriceDate } from '../../services/clientPrices';
import { formatMoney, formatQty } from '../../services/formatUtils';

interface ClientPricesModalProps {
    customerName: string;
    priceBook: PriceBook;
    canAdd: boolean;
    onAdd: (item: PriceBookItem) => void;
    onClose: () => void;
}

const ClientPricesModal: React.FC<ClientPricesModalProps> = ({ customerName, priceBook, canAdd, onAdd, onClose }) => {
    const [search, setSearch] = useState('');
    const [openKey, setOpenKey] = useState<string | null>(null);

    const list = useMemo(() => {
        const wanted = normalizeDescription(search);
        return (Array.from(priceBook.values()) as PriceBookItem[])
            .filter(item => !wanted || item.key.includes(wanted))
            .sort((a, b) => a.description.localeCompare(b.description, 'pt-BR'));
    }, [priceBook, search]);

    return (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-[70] flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 w-full max-w-4xl max-h-[90vh] rounded-3xl shadow-2xl overflow-hidden flex flex-col border dark:border-slate-800">
                <div className="p-6 border-b dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-800/50 shrink-0">
                    <div className="min-w-0">
                        <h3 className="font-black text-slate-800 dark:text-white uppercase tracking-tight">Preços já cobrados</h3>
                        <p className="text-[11px] text-slate-400 font-bold uppercase tracking-widest truncate">
                            {customerName} · orçamentos pendentes e aprovados
                        </p>
                    </div>
                    <button type="button" onClick={onClose} title="Fechar"><X className="w-5 h-5 text-slate-400 hover:text-rose-500" /></button>
                </div>

                <div className="px-6 pt-4 shrink-0">
                    <div className="relative">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input
                            autoFocus
                            type="text"
                            placeholder="Buscar serviço..."
                            className="w-full bg-slate-50 dark:bg-slate-800 border-none rounded-xl py-2.5 pl-11 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                        />
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto p-6">
                    {priceBook.size === 0 ? (
                        <p className="text-center text-sm text-slate-400 py-10">Este cliente ainda não tem orçamento pendente ou aprovado com valores.</p>
                    ) : list.length === 0 ? (
                        <p className="text-center text-sm text-slate-400 py-10">Nenhum serviço encontrado.</p>
                    ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {list.map(item => {
                                const open = openKey === item.key;
                                const prices = Array.from(new Set(item.entries.map(entry => entry.price)));
                                return (
                                    <div key={item.key}>
                                        <div className="flex items-center gap-3 py-1.5">
                                            <button
                                                type="button"
                                                onClick={() => setOpenKey(open ? null : item.key)}
                                                className="flex-1 min-w-0 flex items-center gap-2 text-left"
                                                title="Ver histórico de valores"
                                            >
                                                {open ? <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" /> : <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />}
                                                <span className="min-w-0">
                                                    <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200 uppercase truncate">{item.description}</span>
                                                    <span className="block text-[11px] text-slate-400 uppercase">
                                                        {formatPriceDate(item.last.date)} · {item.last.orderId}{item.unit ? ` · ${item.unit}` : ''}
                                                        {prices.length > 1 ? ` · ${prices.length} valores diferentes` : ''}
                                                    </span>
                                                </span>
                                            </button>
                                            <span className="text-[11px] font-semibold tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">R$ {formatMoney(item.last.price)}</span>
                                            {canAdd && (
                                                <button
                                                    type="button"
                                                    onClick={() => onAdd(item)}
                                                    className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors"
                                                    title="Adicionar ao orçamento com este valor"
                                                >
                                                    <Plus className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>
                                        {open && (
                                            <div className="ml-6 mb-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 px-3 py-2 space-y-0.5">
                                                {item.entries.map((entry, index) => (
                                                    <p key={`${entry.orderId}-${index}`} className="flex justify-between gap-4 text-[11px] text-slate-500 uppercase">
                                                        <span>{formatPriceDate(entry.date)} · {entry.orderId} · {formatQty(entry.quantity)} {entry.unit}</span>
                                                        <span className="font-semibold tabular-nums text-slate-700 dark:text-slate-300">R$ {formatMoney(entry.price)}</span>
                                                    </p>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default ClientPricesModal;
