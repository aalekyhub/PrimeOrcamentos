import React, { useState } from 'react';
import { GripVertical, Pencil, Trash2, Check, X, ChevronUp, ChevronDown } from 'lucide-react';
import { PlannedMaterial } from '../types';

interface EditableMaterialRowProps {
    material: PlannedMaterial;
    index: number;
    isDragged: boolean;
    onDragStart: (index: number) => void;
    onDragOver: (e: React.DragEvent, index: number) => void;
    onDragEnd: () => void;
    onMove: (index: number, direction: 'up' | 'down') => void;
    onDelete: (id: string) => void;
    onUpdate: (updated: PlannedMaterial) => void;
    isFirst: boolean;
    isLast: boolean;
    isSelected: boolean;
    onSelect: (id: string, selected: boolean) => void;
}

export const EditableMaterialRow: React.FC<EditableMaterialRowProps> = ({
    material,
    index,
    isDragged,
    onDragStart,
    onDragOver,
    onDragEnd,
    onMove,
    onDelete,
    onUpdate,
    isFirst,
    isLast,
    isSelected,
    onSelect,
}) => {
    const [isEditing, setIsEditing] = useState(false);
    const [editName, setEditName] = useState(material.material_name);
    const [editUnit, setEditUnit] = useState(material.unit);
    const [editQty, setEditQty] = useState(material.quantity);
    const [editCost, setEditCost] = useState(material.unit_cost);

    const handleSave = () => {
        onUpdate({
            ...material,
            material_name: editName.toUpperCase(),
            unit: editUnit.toUpperCase(),
            quantity: editQty,
            unit_cost: editCost,
            total_cost: editQty * editCost,
        });
        setIsEditing(false);
    };

    return (
        <div
            onDragOver={(e) => onDragOver(e, index)}
            onDragEnd={onDragEnd}
            onKeyDown={(e) => {
                if (!isEditing) return;
                if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSave();
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setIsEditing(false);
                }
            }}
            className={`bg-white dark:bg-slate-900/50 p-3 rounded-lg border flex justify-between items-center text-sm transition-all ${isDragged
                ? 'opacity-50 bg-blue-50 dark:bg-blue-900/20 border-blue-200'
                : isSelected
                    ? 'border-blue-300 bg-blue-50/30'
                    : 'border-slate-200 dark:border-slate-800 shadow-sm'
                } ${isEditing ? 'ring-2 ring-blue-400/30' : ''}`}
        >
            {isEditing ? (
                <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-2 items-center mr-2">
                    <div className="md:col-span-5">
                        <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-full p-2 bg-white dark:bg-slate-800 border border-slate-200 rounded text-xs font-medium uppercase"
                        />
                    </div>
                    <div className="md:col-span-2">
                        <input
                            type="number" min="0"
                            value={editQty}
                            onChange={(e) => setEditQty(Math.max(0, parseFloat(e.target.value) || 0))}
                            className="w-full p-2 bg-white dark:bg-slate-800 border border-slate-200 rounded text-xs"
                        />
                    </div>
                    <div className="md:col-span-1">
                        <input
                            type="text"
                            value={editUnit}
                            onChange={(e) => setEditUnit(e.target.value)}
                            className="w-full p-2 bg-white dark:bg-slate-800 border border-slate-200 rounded text-xs"
                        />
                    </div>
                    <div className="md:col-span-3">
                        <input
                            type="number" min="0"
                            value={editCost}
                            onChange={(e) => setEditCost(Math.max(0, parseFloat(e.target.value) || 0))}
                            className="w-full p-2 bg-white dark:bg-slate-800 border border-slate-200 rounded text-xs"
                        />
                    </div>
                    <div className="md:col-span-1 flex gap-1">
                        <button onClick={handleSave} className="text-green-600 p-1 hover:bg-green-50 rounded">
                            <Check size={16} />
                        </button>
                        <button onClick={() => setIsEditing(false)} className="text-red-600 p-1 hover:bg-red-50 rounded">
                            <X size={16} />
                        </button>
                    </div>
                </div>
            ) : (
                <>
                    <div className="flex items-center gap-2 grow">
                        <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => onSelect(material.id, e.target.checked)}
                            className="w-4 h-4 rounded border-slate-300 text-blue-600"
                        />
                        <div
                            draggable
                            onDragStart={() => onDragStart(index)}
                            className="cursor-grab active:cursor-grabbing text-slate-300 hover:text-slate-500 shrink-0"
                        >
                            <GripVertical size={16} />
                        </div>
                        <div className="grow">
                            <p className="font-medium text-slate-800 dark:text-slate-100">{material.material_name}</p>
                            <p className="text-[0.75rem] text-emerald-600 dark:text-emerald-400 font-medium uppercase tracking-wider mb-1">
                                {material.quantity} {material.unit} x R$ {(material.unit_cost || 0).toFixed(2)}
                            </p>
                        </div>
                    </div>
                    <div className="w-24 text-right mr-4 font-medium text-slate-800 dark:text-slate-100">
                        R$ {(material.total_cost || 0).toFixed(2)}
                    </div>
                    <div className="flex gap-1">
                        <button onClick={() => onMove(index, 'up')} disabled={isFirst} className="text-slate-300 hover:text-blue-500 disabled:opacity-0">
                            <ChevronUp size={14} />
                        </button>
                        <button onClick={() => onMove(index, 'down')} disabled={isLast} className="text-slate-300 hover:text-blue-500 disabled:opacity-0">
                            <ChevronDown size={14} />
                        </button>
                        <button onClick={() => setIsEditing(true)} className="text-slate-300 hover:text-blue-500 p-1">
                            <Pencil size={14} />
                        </button>
                        <button onClick={() => onDelete(material.id)} className="text-slate-300 hover:text-red-500 p-1">
                            <Trash2 size={14} />
                        </button>
                    </div>
                </>
            )}
        </div>
    );
};
