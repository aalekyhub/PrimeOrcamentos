import React, { useMemo, useState } from 'react';
import { X, Search, Plus, ChevronDown, ChevronRight, Pencil, Check, Trash2, RefreshCw, Tag } from 'lucide-react';
import { PriceBook, PriceBookItem, PriceUpdate, normalizeDescription, formatPriceDate } from '../../services/clientPrices';
import { formatMoney, formatQty, toNumber, roundMoney } from '../../services/formatUtils';

interface ClientPricesModalProps {
    customerName: string;
    priceBook: PriceBook;
    canAdd: boolean;          // pode lançar o item no orçamento aberto
    canEdit: boolean;         // pode mexer na tabela do cliente (somente administrador)
    updates: PriceUpdate[];   // orçamentos pendentes com preço diferente da tabela
    applying: boolean;
    onAdd: (item: PriceBookItem) => void;
    onSavePrice: (item: { key: string; description: string; unit: string }, price: number) => void;
    onRemovePrice: (key: string) => void;
    onApplyUpdates: () => void;
    onClose: () => void;
}

const inputClass = 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-[12px] font-semibold text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500';

const ClientPricesModal: React.FC<ClientPricesModalProps> = ({
    customerName, priceBook, canAdd, canEdit, updates, applying, onAdd, onSavePrice, onRemovePrice, onApplyUpdates, onClose
}) => {
    const [search, setSearch] = useState('');
    const [openKey, setOpenKey] = useState<string | null>(null);
    const [editKey, setEditKey] = useState<string | null>(null);
    const [editValue, setEditValue] = useState('');
    const [showNew, setShowNew] = useState(false);
    const [newDescription, setNewDescription] = useState('');
    const [newUnit, setNewUnit] = useState('un');
    const [newPrice, setNewPrice] = useState('');

    const list = useMemo(() => {
        const wanted = normalizeDescription(search);
        return (Array.from(priceBook.values()) as PriceBookItem[])
            .filter(item => !wanted || item.key.includes(wanted))
            .sort((a, b) => a.description.localeCompare(b.description, 'pt-BR'));
    }, [priceBook, search]);

    const startEdit = (item: PriceBookItem) => {
        setEditKey(item.key);
        setEditValue(String(item.last.price).replace('.', ','));
    };

    const confirmEdit = (item: PriceBookItem) => {
        const price = roundMoney(toNumber(editValue));
        if (!(price > 0)) return;
        onSavePrice({ key: item.key, description: item.description, unit: item.unit }, price);
        setEditKey(null);
    };

    const confirmNew = () => {
        const description = newDescription.trim().toUpperCase();
        const price = roundMoney(toNumber(newPrice));
        const key = normalizeDescription(description);
        if (!key || !(price > 0)) return;
        onSavePrice({ key, description, unit: newUnit.trim() || 'un' }, price);
        setNewDescription('');
        setNewPrice('');
        setNewUnit('un');
        setShowNew(false);
    };

    return (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-[70] flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 w-full max-w-4xl max-h-[90vh] rounded-3xl shadow-2xl overflow-hidden flex flex-col border dark:border-slate-800">
                <div className="p-6 border-b dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-800/50 shrink-0">
                    <div className="min-w-0">
                        <h3 className="font-black text-slate-800 dark:text-white uppercase tracking-tight">Preços do cliente</h3>
                        <p className="text-[11px] text-slate-400 font-bold uppercase tracking-widest truncate">
                            {customerName} · tabela do cliente e valores já cobrados
                        </p>
                    </div>
                    <button type="button" onClick={onClose} title="Fechar"><X className="w-5 h-5 text-slate-400 hover:text-rose-500" /></button>
                </div>

                <div className="px-6 pt-4 shrink-0 space-y-3">
                    <div className="flex gap-3">
                        <div className="relative flex-1">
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
                        {canEdit && (
                            <button
                                type="button"
                                onClick={() => setShowNew(v => !v)}
                                className="px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-black uppercase flex items-center gap-2 whitespace-nowrap transition-colors"
                            >
                                <Plus className="w-4 h-4" /> Novo preço
                            </button>
                        )}
                    </div>

                    {showNew && canEdit && (
                        <div className="grid grid-cols-[1fr_80px_130px_auto] gap-2 items-center bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700 rounded-xl p-3">
                            <input className={`${inputClass} uppercase`} placeholder="Descrição do serviço" value={newDescription} onChange={e => setNewDescription(e.target.value)} />
                            <input className={`${inputClass} uppercase text-center`} placeholder="Un." value={newUnit} onChange={e => setNewUnit(e.target.value)} />
                            <input className={`${inputClass} text-right`} inputMode="decimal" placeholder="Preço (R$)" value={newPrice} onChange={e => setNewPrice(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') confirmNew(); }} />
                            <button type="button" onClick={confirmNew} className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-black uppercase">Salvar</button>
                        </div>
                    )}

                    {updates.length > 0 && (
                        <div className="rounded-xl border border-amber-200 dark:border-amber-900/40 bg-amber-50 dark:bg-amber-900/10 p-3">
                            <div className="flex items-start justify-between gap-4">
                                <div className="min-w-0">
                                    <p className="text-[11px] font-black text-amber-700 dark:text-amber-400 uppercase">
                                        {updates.length} {updates.length === 1 ? 'orçamento pendente está' : 'orçamentos pendentes estão'} com preço diferente da tabela
                                    </p>
                                    <div className="mt-1.5 space-y-0.5">
                                        {updates.map(update => (
                                            <p key={update.order.id} className="text-[11px] text-amber-700/80 dark:text-amber-300/80 uppercase">
                                                {update.order.id} · {update.changedItems.length} {update.changedItems.length === 1 ? 'item' : 'itens'} · R$ {formatMoney(update.totalBefore)} → R$ {formatMoney(update.totalAfter)}
                                            </p>
                                        ))}
                                    </div>
                                    <p className="mt-1.5 text-[11px] text-amber-700/70 dark:text-amber-300/70">
                                        Orçamentos aprovados não são alterados.
                                    </p>
                                </div>
                                {canEdit && (
                                    <button
                                        type="button"
                                        disabled={applying}
                                        onClick={onApplyUpdates}
                                        className="shrink-0 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white text-[11px] font-black uppercase flex items-center gap-2"
                                    >
                                        <RefreshCw className={`w-3.5 h-3.5 ${applying ? 'animate-spin' : ''}`} /> Atualizar orçamentos
                                    </button>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                <div className="flex-1 overflow-y-auto p-6">
                    {priceBook.size === 0 ? (
                        <p className="text-center text-sm text-slate-400 py-10">
                            Este cliente ainda não tem orçamento pendente ou aprovado com valores{canEdit ? '. Use "Novo preço" para cadastrar a tabela.' : '.'}
                        </p>
                    ) : list.length === 0 ? (
                        <p className="text-center text-sm text-slate-400 py-10">Nenhum serviço encontrado.</p>
                    ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {list.map(item => {
                                const open = openKey === item.key;
                                const editing = editKey === item.key;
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
                                                    <span className="flex items-center gap-2">
                                                        <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200 uppercase truncate">{item.description}</span>
                                                        {item.table && (
                                                            <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-black text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 rounded px-1.5 py-0.5 uppercase">
                                                                <Tag className="w-3 h-3" /> Tabela
                                                            </span>
                                                        )}
                                                    </span>
                                                    <span className="block text-[11px] text-slate-400 uppercase">
                                                        {item.table
                                                            ? `Tabela · ${formatPriceDate(item.last.date)}`
                                                            : `${formatPriceDate(item.last.date)} · ${item.last.orderId}`}
                                                        {item.unit ? ` · ${item.unit}` : ''}
                                                        {prices.length > 1 ? ` · ${prices.length} valores diferentes no histórico` : ''}
                                                    </span>
                                                </span>
                                            </button>

                                            {editing ? (
                                                <>
                                                    <input
                                                        autoFocus
                                                        className={`${inputClass} w-28 text-right`}
                                                        inputMode="decimal"
                                                        value={editValue}
                                                        onChange={e => setEditValue(e.target.value)}
                                                        onKeyDown={e => {
                                                            if (e.key === 'Enter') confirmEdit(item);
                                                            if (e.key === 'Escape') setEditKey(null);
                                                        }}
                                                    />
                                                    <button type="button" onClick={() => confirmEdit(item)} className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/20" title="Salvar na tabela do cliente">
                                                        <Check className="w-4 h-4" />
                                                    </button>
                                                    <button type="button" onClick={() => setEditKey(null)} className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500" title="Cancelar">
                                                        <X className="w-4 h-4" />
                                                    </button>
                                                </>
                                            ) : (
                                                <>
                                                    <span className="text-[11px] font-semibold tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">R$ {formatMoney(item.last.price)}</span>
                                                    {canEdit && (
                                                        <button type="button" onClick={() => startEdit(item)} className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors" title="Alterar preço na tabela do cliente">
                                                            <Pencil className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                    {canEdit && item.table && (
                                                        <button type="button" onClick={() => onRemovePrice(item.key)} className="p-1.5 rounded-lg text-slate-300 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 transition-colors" title="Tirar da tabela (volta a valer o histórico)">
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    )}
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
                                                </>
                                            )}
                                        </div>
                                        {open && (
                                            <div className="ml-6 mb-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 px-3 py-2 space-y-0.5">
                                                {item.entries.length === 0 && (
                                                    <p className="text-[11px] text-slate-400 uppercase">Ainda não cobrado em nenhum orçamento deste cliente.</p>
                                                )}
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
