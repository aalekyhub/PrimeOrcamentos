import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { useNotify } from '../../ToastProvider';

interface AddServiceFormProps {
    onAdd: (service: any) => void;
    planId: string;
}

export const AddServiceForm: React.FC<AddServiceFormProps> = ({ onAdd, planId }) => {
    const [desc, setDesc] = useState('');
    const [unit, setUnit] = useState('');
    const [qty, setQty] = useState('');
    const [matCost, setMatCost] = useState('');
    const [labCost, setLabCost] = useState('');
    const { notify } = useNotify();

    const handleSubmit = () => {
        if (!desc) {
            notify('Descrição obrigatória', 'error');
            return;
        }

        const numericQty = Math.max(0, parseFloat(qty) || 0);
        const numericMat = Math.max(0, parseFloat(matCost) || 0);
        const numericLab = Math.max(0, parseFloat(labCost) || 0);

        onAdd({
            description: desc.toUpperCase(),
            unit: (unit || 'un').toUpperCase(),
            quantity: numericQty,
            unit_material_cost: numericMat,
            unit_labor_cost: numericLab,
            unit_indirect_cost: 0,
        });

        // Reset form
        setDesc('');
        setUnit('');
        setQty('');
        setMatCost('');
        setLabCost('');
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleSubmit();
        }
    };

    return (
        <div className="p-6 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
            <h3 className="font-medium text-slate-800 dark:text-slate-200 mb-4 flex items-center gap-2 text-sm uppercase tracking-wider">
                Adicionar Serviço
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                <div className="md:col-span-4">
                    <label className="block text-[0.75rem] font-medium text-slate-500 dark:text-slate-400 uppercase mb-1">
                        Descrição
                    </label>
                    <input
                        type="text"
                        value={desc}
                        onChange={(e) => setDesc(e.target.value)}
                        onKeyDown={handleKeyDown}
                        className="w-full p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-sm h-9 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900 outline-none text-slate-900 dark:text-slate-100"
                        placeholder="Ex: Pintura de Parede"
                    />
                </div>
                <div className="md:col-span-1">
                    <label className="block text-[0.75rem] font-medium text-slate-500 dark:text-slate-400 uppercase mb-1">
                        Qtd
                    </label>
                    <input
                        type="number" min="0"
                        value={qty}
                        onChange={(e) => setQty(e.target.value)}
                        onKeyDown={handleKeyDown}
                        className="w-full p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-sm h-9 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900 outline-none text-slate-900 dark:text-slate-100"
                        placeholder="0"
                    />
                </div>
                <div className="md:col-span-1">
                    <label className="block text-[0.75rem] font-medium text-slate-500 dark:text-slate-400 uppercase mb-1">
                        Un
                    </label>
                    <input
                        type="text"
                        value={unit}
                        onChange={(e) => setUnit(e.target.value)}
                        onKeyDown={handleKeyDown}
                        className="w-full p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-sm h-9 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900 outline-none text-slate-900 dark:text-slate-100"
                        placeholder="m²"
                    />
                </div>
                <div className="md:col-span-2">
                    <label className="block text-[0.75rem] font-medium text-slate-500 dark:text-slate-400 uppercase mb-1">
                        Unit. Mat.
                    </label>
                    <input
                        type="number" min="0"
                        value={matCost}
                        onChange={(e) => setMatCost(e.target.value)}
                        onKeyDown={handleKeyDown}
                        className="w-full p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-sm h-9 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900 outline-none text-slate-900 dark:text-slate-100"
                        placeholder="0.00"
                    />
                </div>
                <div className="md:col-span-2">
                    <label className="block text-[0.75rem] font-medium text-slate-500 dark:text-slate-400 uppercase mb-1">
                        Unit. M.O.
                    </label>
                    <input
                        type="number" min="0"
                        value={labCost}
                        onChange={(e) => setLabCost(e.target.value)}
                        onKeyDown={handleKeyDown}
                        className="w-full p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-sm h-9 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900 outline-none text-slate-900 dark:text-slate-100"
                        placeholder="0.00"
                    />
                </div>
                <div className="md:col-span-2">
                    <button
                        type="button"
                        onClick={handleSubmit}
                        className="w-full bg-blue-600 text-white p-2 rounded hover:bg-blue-700 font-medium text-xs h-9 flex items-center justify-center gap-1 shadow-md shadow-blue-950/20"
                    >
                        <Plus size={14} /> ADICIONAR
                    </button>
                </div>
            </div>
        </div>
    );
};
