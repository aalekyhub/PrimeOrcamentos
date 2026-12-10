import React, { useState } from 'react';
import { X, FileUp, Loader2, AlertTriangle } from 'lucide-react';
import { parseMaterialWorkbook, MaterialSheet, SheetMaterial } from '../../services/materialSheetParser';
import { toNumber, formatMoney } from '../../services/formatUtils';

export interface ImportedMaterial {
    material_name: string;
    unit: string;
    quantity: number;
    unit_cost: number;
}

interface ImportMaterialsModalProps {
    onClose: () => void;
    onImport: (materials: ImportedMaterial[]) => void;
}

type ReviewItem = SheetMaterial & { selected: boolean };

const fieldClass = 'w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500';
const gridClass = 'grid grid-cols-[20px_1fr_80px_110px_100px] items-center gap-2';

export const ImportMaterialsModal: React.FC<ImportMaterialsModalProps> = ({ onClose, onImport }) => {
    const [isReading, setIsReading] = useState(false);
    const [error, setError] = useState('');
    const [sheet, setSheet] = useState<MaterialSheet | null>(null);
    const [items, setItems] = useState<ReviewItem[]>([]);

    const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;

        setError('');
        setIsReading(true);
        try {
            const XLSX = await import('xlsx');
            const workbook = XLSX.read(await file.arrayBuffer(), { cellFormula: true, sheetStubs: true });
            const parsed = parseMaterialWorkbook(workbook);
            if (!parsed) {
                setError('Não encontrei a lista de materiais. A planilha precisa ter uma tabela com as colunas Material, Quantidade, Unidade e Valor unitário.');
                return;
            }
            setSheet(parsed);
            setItems(parsed.items.map(item => ({ ...item, selected: true })));
        } catch (err) {
            console.error('Erro ao ler a planilha:', err);
            setError('Não foi possível abrir este arquivo. Confira se é uma planilha Excel (.xlsx ou .xls).');
        } finally {
            setIsReading(false);
        }
    };

    const updateItem = (index: number, changes: Partial<ReviewItem>) =>
        setItems(prev => prev.map((item, i) => (i === index ? { ...item, ...changes } : item)));

    const selected = items.filter(item => item.selected && item.name.trim());
    const total = selected.reduce((sum, item) => sum + item.quantity * item.unitCost, 0);

    const handleConfirm = () => {
        onImport(selected.map(item => ({
            material_name: item.name.trim().toUpperCase(),
            unit: (item.unit.trim() || 'un').toUpperCase(),
            quantity: item.quantity,
            unit_cost: item.unitCost
        })));
    };

    return (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-[70] flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 w-full max-w-5xl max-h-[90vh] rounded-3xl shadow-2xl overflow-hidden flex flex-col border dark:border-slate-800">
                <div className="p-6 border-b dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-800/50 shrink-0">
                    <div>
                        <h3 className="font-black text-slate-800 dark:text-white uppercase tracking-tight">Importar Materiais do Excel</h3>
                        <p className="text-[11px] text-slate-400 font-bold uppercase tracking-widest">
                            {sheet ? `Aba "${sheet.sheetName}": confira antes de importar` : 'O arquivo é lido no seu computador'}
                        </p>
                    </div>
                    <button type="button" onClick={onClose} title="Fechar"><X className="w-5 h-5 text-slate-400 hover:text-rose-500" /></button>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-3">
                    {error && (
                        <div className="flex gap-3 p-4 rounded-xl bg-rose-50 dark:bg-rose-900/20 text-rose-700 dark:text-rose-300 text-sm font-medium">
                            <AlertTriangle className="w-5 h-5 shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    {!sheet ? (
                        <label className="cursor-pointer flex flex-col items-center gap-3 py-14 w-full border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-2xl hover:border-blue-400 transition-colors">
                            {isReading ? <Loader2 className="w-8 h-8 text-blue-600 animate-spin" /> : <FileUp className="w-8 h-8 text-blue-600" />}
                            <span className="text-sm font-black text-slate-700 dark:text-slate-300 uppercase tracking-widest">
                                {isReading ? 'Lendo a planilha...' : 'Selecionar planilha Excel'}
                            </span>
                            <input type="file" className="hidden" accept=".xlsx,.xls,.xlsm" onChange={handleFile} disabled={isReading} />
                        </label>
                    ) : (
                        <div className="space-y-1.5">
                            <div className={`${gridClass} text-[11px] font-black text-blue-700 dark:text-blue-400 uppercase tracking-widest`}>
                                <span />
                                <span>Descrição</span>
                                <span className="text-center">Qtd</span>
                                <span className="text-center">Unidade</span>
                                <span className="text-center">Valor unit.</span>
                            </div>
                            {items.map((item, index) => (
                                <React.Fragment key={index}>
                                    {item.section && item.section !== items[index - 1]?.section && (
                                        <p className="text-[11px] font-black text-slate-400 uppercase tracking-widest pt-2">{item.section}</p>
                                    )}
                                    <div className={`${gridClass} ${item.selected ? '' : 'opacity-40'}`}>
                                        <input type="checkbox" checked={item.selected} onChange={e => updateItem(index, { selected: e.target.checked })} aria-label={`Importar ${item.name}`} />
                                        <input className={fieldClass} value={item.name} title={item.name} onChange={e => updateItem(index, { name: e.target.value })} aria-label="Descrição" />
                                        <input type="number" min={0} step="any" className={`${fieldClass} text-center ${item.quantity === 0 ? '!border-amber-500' : ''}`} value={item.quantity} onChange={e => updateItem(index, { quantity: Math.max(0, toNumber(e.target.value)) })} aria-label="Quantidade" />
                                        <input className={`${fieldClass} text-center`} value={item.unit} onChange={e => updateItem(index, { unit: e.target.value })} aria-label="Unidade" />
                                        <input type="number" min={0} step="any" className={`${fieldClass} text-center ${item.unitCost === 0 ? '!border-amber-500' : ''}`} value={item.unitCost} onChange={e => updateItem(index, { unitCost: Math.max(0, toNumber(e.target.value)) })} aria-label="Valor unitário" />
                                    </div>
                                </React.Fragment>
                            ))}
                            {items.some(item => item.quantity === 0 || item.unitCost === 0) && (
                                <p className="pt-2 text-[12px] font-bold text-amber-600">
                                    Campos com borda amarela estão zerados: confira. Se quase tudo veio zerado, abra a planilha no Excel, salve e importe de novo.
                                </p>
                            )}
                        </div>
                    )}
                </div>

                {sheet && (
                    <div className="px-6 py-2 border-t dark:border-slate-800 text-right text-sm font-bold text-slate-700 dark:text-slate-200 shrink-0">
                        Total dos marcados: R$ {formatMoney(total)}
                    </div>
                )}

                <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t dark:border-slate-800 flex gap-3 shrink-0">
                    <button type="button" onClick={onClose} className="flex-1 py-3 text-xs font-bold uppercase text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors">Cancelar</button>
                    {sheet && (
                        <>
                            <button type="button" onClick={() => { setSheet(null); setError(''); }} className="flex-1 py-3 text-xs font-bold uppercase text-slate-600 dark:text-slate-300 bg-slate-200 dark:bg-slate-700 rounded-xl">Outro arquivo</button>
                            <button type="button" onClick={handleConfirm} disabled={selected.length === 0} className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-xl text-xs font-black uppercase tracking-wide shadow-md">
                                Importar {selected.length} {selected.length === 1 ? 'material' : 'materiais'}
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};
