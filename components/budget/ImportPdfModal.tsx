import React, { useState } from 'react';
import { X, FileUp, Loader2, AlertTriangle } from 'lucide-react';
import {
    parseScopeDocument,
    suggestProposalTitle,
    buildScopeDescriptionHtml,
    ScopeDocument,
    ScopeItem
} from '../../services/scopePdfParser';
import { toNumber, formatMoney, roundMoney } from '../../services/formatUtils';
import { PriceBook, PriceMatch, findPrice, formatPriceDate } from '../../services/clientPrices';

export interface PdfImportResult {
    title: string;
    descriptionHtml: string;
    items: { description: string; unit: string; quantity: number; unitPrice: number }[];
}

interface ImportPdfModalProps {
    onClose: () => void;
    onImport: (result: PdfImportResult) => void;
    /** Preços já cobrados deste cliente; vazio quando o cliente ainda não foi escolhido. */
    priceBook?: PriceBook | null;
    customerName?: string;
}

type ReviewItem = ScopeItem & { selected: boolean; unitPrice: number; match: PriceMatch | null };

const fieldClass = 'w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500';
const labelClass = 'text-[11px] font-black text-blue-700 dark:text-blue-400 uppercase tracking-widest block mb-1.5';

const ImportPdfModal: React.FC<ImportPdfModalProps> = ({ onClose, onImport, priceBook, customerName }) => {
    const [isReading, setIsReading] = useState(false);
    const [error, setError] = useState('');
    const [document_, setDocument] = useState<ScopeDocument | null>(null);
    const [title, setTitle] = useState('');
    const [objective, setObjective] = useState('');
    const [includeDescription, setIncludeDescription] = useState(true);
    const [items, setItems] = useState<ReviewItem[]>([]);

    const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;

        setError('');
        setIsReading(true);
        try {
            const { readPdfText } = await import('../../services/pdfText');
            const pages = await readPdfText(file);

            if (pages.every(page => page.every(item => !item.str.trim()))) {
                setError('Este PDF não tem texto para ler: parece ser uma foto ou um documento digitalizado.');
                return;
            }

            const parsed = parseScopeDocument(pages);
            if (parsed.items.length === 0) {
                setError('Não encontrei a tabela de serviços. A importação procura uma tabela com as colunas "Serviço", "UND." e "QNT.", com itens numerados (1.1, 1.2...).');
                return;
            }

            setDocument(parsed);
            setTitle(suggestProposalTitle(parsed));
            setObjective(parsed.objective);
            // Serviço igual a um já cobrado deste cliente entra com o último valor; o parecido só é sugerido.
            setItems(parsed.items.map(item => {
                const match = findPrice(priceBook, item.description);
                return { ...item, selected: true, match, unitPrice: match?.exact ? match.item.last.price : 0 };
            }));
        } catch (err) {
            console.error('Erro ao ler o PDF:', err);
            setError('Não foi possível abrir este arquivo. Confira se é um PDF válido e sem senha.');
        } finally {
            setIsReading(false);
        }
    };

    const updateItem = (index: number, changes: Partial<ReviewItem>) =>
        setItems(prev => prev.map((item, i) => (i === index ? { ...item, ...changes } : item)));

    const selected = items.filter(item => item.selected && item.description.trim());
    const withPrice = selected.filter(item => item.unitPrice > 0).length;
    const total = selected.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    const hasHistory = !!priceBook && priceBook.size > 0;

    const handleConfirm = () => {
        onImport({
            title: title.trim(),
            descriptionHtml: includeDescription ? buildScopeDescriptionHtml(objective, selected) : '',
            items: selected.map(item => ({
                description: item.description.trim(),
                unit: item.unit.trim() || 'un',
                quantity: item.quantity,
                unitPrice: roundMoney(item.unitPrice)
            }))
        });
    };

    return (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-[70] flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 w-full max-w-4xl max-h-[90vh] rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 flex flex-col border dark:border-slate-800">
                <div className="p-6 border-b dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-800/50 shrink-0">
                    <div>
                        <h3 className="font-black text-slate-800 dark:text-white uppercase tracking-tight">Importar Escopo em PDF</h3>
                        <p className="text-[11px] text-slate-400 font-bold uppercase tracking-widest">
                            {document_ ? 'Confira o que foi lido antes de importar' : 'O arquivo é lido no seu computador'}
                        </p>
                    </div>
                    <button onClick={onClose} title="Fechar"><X className="w-5 h-5 text-slate-400 hover:text-rose-500" /></button>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-5">
                    {error && (
                        <div className="flex gap-3 p-4 rounded-xl bg-rose-50 dark:bg-rose-900/20 text-rose-700 dark:text-rose-300 text-sm font-medium">
                            <AlertTriangle className="w-5 h-5 shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    {!document_ ? (
                        <label className="cursor-pointer flex flex-col items-center gap-3 py-14 w-full border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-2xl hover:border-blue-400 transition-colors">
                            {isReading ? <Loader2 className="w-8 h-8 text-blue-600 animate-spin" /> : <FileUp className="w-8 h-8 text-blue-600" />}
                            <span className="text-sm font-black text-slate-700 dark:text-slate-300 uppercase tracking-widest">
                                {isReading ? 'Lendo o documento...' : 'Selecionar PDF do escopo'}
                            </span>
                            <input type="file" className="hidden" accept="application/pdf,.pdf" onChange={handleFile} disabled={isReading} />
                        </label>
                    ) : (
                        <>
                            {(document_.address || document_.inspectionDate || document_.responsible) && (
                                <div className="flex flex-wrap gap-x-6 gap-y-1 text-[12px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3">
                                    {document_.address && <span><b>Endereço:</b> {document_.address}</span>}
                                    {document_.inspectionDate && <span><b>Vistoria:</b> {document_.inspectionDate}</span>}
                                    {document_.responsible && <span><b>Responsável:</b> {document_.responsible}</span>}
                                </div>
                            )}

                            <div>
                                <label className={labelClass}>Título da proposta</label>
                                <input className={fieldClass} value={title} onChange={e => setTitle(e.target.value)} />
                            </div>

                            <div>
                                <label className="flex items-center gap-2 mb-1.5 cursor-pointer">
                                    <input type="checkbox" checked={includeDescription} onChange={e => setIncludeDescription(e.target.checked)} />
                                    <span className="text-[11px] font-black text-blue-700 dark:text-blue-400 uppercase tracking-widest">
                                        Criar a descrição técnica (apresentação + escopo por etapa)
                                    </span>
                                </label>
                                {includeDescription && (
                                    <textarea
                                        className={`${fieldClass} h-24 resize-y leading-relaxed font-medium`}
                                        placeholder="Texto de apresentação (opcional)"
                                        value={objective}
                                        onChange={e => setObjective(e.target.value)}
                                    />
                                )}
                            </div>

                            <div>
                                <label className={labelClass}>Serviços encontrados ({selected.length} de {items.length} marcados)</label>
                                <div className="space-y-1.5">
                                    {items.map((item, index) => (
                                        <React.Fragment key={`${item.code}-${index}`}>
                                            {item.section && item.section !== items[index - 1]?.section && (
                                                <p className="text-[11px] font-black text-slate-400 uppercase tracking-widest pt-2">{item.section}</p>
                                            )}
                                            <div className={`grid grid-cols-[20px_36px_1fr_70px_80px_100px] items-center gap-2 ${item.selected ? '' : 'opacity-40'}`}>
                                                <input type="checkbox" checked={item.selected} onChange={e => updateItem(index, { selected: e.target.checked })} aria-label={`Importar item ${item.code}`} />
                                                <span className="text-[12px] font-bold text-slate-400">{item.code}</span>
                                                <input className={fieldClass} value={item.description} onChange={e => updateItem(index, { description: e.target.value })} aria-label={`Descrição do item ${item.code}`} />
                                                <input className={`${fieldClass} text-center`} value={item.unit} onChange={e => updateItem(index, { unit: e.target.value })} aria-label={`Unidade do item ${item.code}`} />
                                                <input
                                                    type="number"
                                                    min={0}
                                                    step="any"
                                                    className={`${fieldClass} text-center ${item.quantityMissing ? '!border-amber-500' : ''}`}
                                                    title={item.quantityMissing ? 'Quantidade não encontrada no PDF: confira' : undefined}
                                                    value={item.quantity}
                                                    onChange={e => updateItem(index, { quantity: toNumber(e.target.value), quantityMissing: false })}
                                                    aria-label={`Quantidade do item ${item.code}`}
                                                />
                                                <input
                                                    type="number"
                                                    min={0}
                                                    step="0.01"
                                                    className={`${fieldClass} text-center ${item.selected && item.unitPrice === 0 ? '!border-amber-500' : ''}`}
                                                    title="Valor unitário"
                                                    value={item.unitPrice}
                                                    onChange={e => updateItem(index, { unitPrice: Math.max(0, toNumber(e.target.value)) })}
                                                    aria-label={`Valor unitário do item ${item.code}`}
                                                />
                                            </div>
                                            {item.match && (
                                                <p className={`pl-[66px] text-[11px] font-medium ${item.match.exact ? 'text-emerald-600' : 'text-amber-600'}`}>
                                                    {item.match.exact
                                                        ? `Último valor deste cliente: R$ ${formatMoney(item.match.item.last.price)} em ${formatPriceDate(item.match.item.last.date)} (${item.match.item.last.orderId})`
                                                        : (
                                                            <>
                                                                Parecido com «{item.match.item.description}»: R$ {formatMoney(item.match.item.last.price)} em {formatPriceDate(item.match.item.last.date)}.{' '}
                                                                <button type="button" className="underline font-bold" onClick={() => updateItem(index, { unitPrice: item.match!.item.last.price })}>Usar este valor</button>
                                                            </>
                                                        )}
                                                </p>
                                            )}
                                        </React.Fragment>
                                    ))}
                                </div>
                                {items.some(item => item.quantityMissing) && (
                                    <p className="mt-2 text-[12px] font-bold text-amber-600">Quantidades com borda amarela não estavam no PDF e foram preenchidas com 1.</p>
                                )}
                                <p className="mt-2 text-[12px] text-slate-400">
                                    {!priceBook
                                        ? 'Cliente não escolhido: os preços entram zerados. Escolha o cliente no orçamento antes de importar para trazer os valores já cobrados dele.'
                                        : hasHistory
                                            ? `${withPrice} de ${selected.length} itens com valor do histórico${customerName ? ` de ${customerName}` : ''}. Itens com borda amarela estão sem valor: preencha aqui ou na lista do orçamento.`
                                            : 'Este cliente ainda não tem orçamento pendente ou aprovado com valores: os preços entram zerados. Preencha aqui ou na lista do orçamento.'}
                                </p>
                            </div>
                        </>
                    )}
                </div>

                {document_ && total > 0 && (
                    <div className="px-6 py-2 border-t dark:border-slate-800 text-right text-sm font-bold text-slate-700 dark:text-slate-200 shrink-0">
                        Total dos marcados: R$ {formatMoney(total)}
                    </div>
                )}

                <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t dark:border-slate-800 flex gap-3 shrink-0">
                    <button onClick={onClose} className="flex-1 py-3 text-xs font-bold uppercase text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors">Cancelar</button>
                    {document_ && (
                        <>
                            <button onClick={() => { setDocument(null); setError(''); }} className="flex-1 py-3 text-xs font-bold uppercase text-slate-600 dark:text-slate-300 bg-slate-200 dark:bg-slate-700 rounded-xl">Outro arquivo</button>
                            <button onClick={handleConfirm} disabled={selected.length === 0} className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-xl text-xs font-black uppercase tracking-wide shadow-md">
                                Importar {selected.length} {selected.length === 1 ? 'item' : 'itens'}
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};

export default ImportPdfModal;
