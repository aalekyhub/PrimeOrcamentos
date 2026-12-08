import React, { useState, useEffect } from 'react';
import {
    Building2, Calendar, Search, Filter, Plus, FileText,
    ArrowRight, HardHat, PieChart, TrendingUp, AlertTriangle, CheckCircle,
    Trash2, Copy, LayoutGrid, List as ListIcon
} from 'lucide-react';
import { db } from '../services/db';
import { PlanningHeader, Customer, UserAccount, AccountEntry } from '../types';
import PlanningManager from './planning/PlanningManager';
import WorksManager from './WorksManager';
import { useNotify } from './ToastProvider';
import { useConfirm } from './ConfirmProvider';
interface Props {
    customers: Customer[];
    company: any;
    currentUser: UserAccount;
    accountEntries?: AccountEntry[];
    setAccountEntries?: React.Dispatch<React.SetStateAction<AccountEntry[]>>;
    onGenerateBudget?: (
        plan: any,
        services: any[],
        totalMat: number,
        totalLab: number,
        totalInd: number,
        bdiRate: number,
        taxRate: number,
        inssRate: number
    ) => void;
}

const UnifiedWorksManager: React.FC<Props> = ({ 
    customers, 
    company: propsCompany, 
    onGenerateBudget, 
    currentUser,
    accountEntries = [],
    setAccountEntries
}) => {
    const isAdmin = currentUser?.role === 'admin';
    const [view, setView] = useState<'list' | 'detail'>('list');
    const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
    const [activeModule, setActiveModule] = useState<'planning' | 'execution'>('planning');
    const { notify } = useNotify();
    const confirm = useConfirm();

    const [plans, setPlans] = useState<PlanningHeader[]>([]);
    const [company, setCompany] = useState<any>(propsCompany);
    const [searchTerm, setSearchTerm] = useState('');
    const [layout, setLayout] = useState<'grid' | 'list'>('list');

    useEffect(() => {
        loadPlans();
        loadCompany();

        // Listen for cloud sync completion to refresh list
        const handleSync = () => {
            loadPlans();
            loadCompany();
        };
        window.addEventListener('db-sync-complete', handleSync);
        return () => window.removeEventListener('db-sync-complete', handleSync);
    }, []);

    const loadCompany = () => {
        const loaded = db.load('serviflow_company', null);
        if (loaded) setCompany(loaded);
    };

    const loadPlans = () => {
        const allPlans = db.load('serviflow_plans', []) as PlanningHeader[];
        setPlans(allPlans.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
    };

    const handleSelectPlan = (planId: string) => {
        setSelectedPlanId(planId);
        setActiveModule('planning'); // Default to planning
        setView('detail');
    };

    const handleBack = () => {
        setView('list');
        setSelectedPlanId(null);
        loadPlans(); // Refresh list on back
    };

    const handleDeletePlan = async (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!isAdmin) {
            notify("Somente administradores podem excluir projetos.", "error");
            return;
        }
        if (!(await confirm('Deseja excluir permanentemente este planejamento e todos os dados de execução vinculados?'))) return;

        try {
            // 1. Identify linked Work Data
            const allWorks = db.load('serviflow_works', []) as any[];
            const linkedWork = allWorks.find(w => w.plan_id === id);

            // 2. Delete ALL sub-items FIRST to avoid Foreign Key constraint failures
            const planSubTables = [
                'serviflow_plan_services',
                'serviflow_plan_materials',
                'serviflow_plan_labor',
                'serviflow_plan_indirects',
                'serviflow_plan_taxes'
            ];

            for (const table of planSubTables) {
                await (db as any).deleteByCondition(table, 'plan_id', id);
            }

            if (linkedWork) {
                const workSubTables = [
                    'serviflow_work_services',
                    'serviflow_work_materials',
                    'serviflow_work_labor',
                    'serviflow_work_indirects',
                    'serviflow_work_taxes'
                ];
                for (const table of workSubTables) {
                    await (db as any).deleteByCondition(table, 'work_id', linkedWork.id);
                }
                // Delete Work parent
                await (db as any).deleteByCondition('serviflow_works', 'id', linkedWork.id);
            }

            // 3. Delete Planning Parent LAST
            await (db as any).deleteByCondition('serviflow_plans', 'id', id);

            loadPlans();
            notify("Projeto e todos os seus itens foram excluídos permanentemente.", "success");
        } catch (error: any) {
            console.error(error);
            notify("Erro ao excluir projeto: " + (error.message || "Falha na conexão"), "error");
        }
    };

    const handleDuplicatePlan = async (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!isAdmin) {
            notify("Somente administradores podem duplicar projetos.", "error");
            return;
        }
        if (!(await confirm('Deseja criar uma cópia deste planejamento?'))) return;

        try {
            const allPlans = db.load('serviflow_plans', []) as any[];
            const sourcePlan = allPlans.find(p => p.id === id);
            if (!sourcePlan) return;

            const newPlanId = db.generateId('PLAN');
            const newPlan = {
                ...sourcePlan,
                id: newPlanId,
                name: `CÓPIA - ${sourcePlan.name}`,
                created_at: new Date().toISOString()
            };

            // Duplicate items
            const mapping = [
                { table: 'serviflow_plan_services', idPrefix: 'PSVC' },
                { table: 'serviflow_plan_materials', idPrefix: 'PMAT' },
                { table: 'serviflow_plan_labor', idPrefix: 'PLAB' },
                { table: 'serviflow_plan_indirects', idPrefix: 'PIND' },
                { table: 'serviflow_plan_taxes', idPrefix: 'TAX' }
            ];

            for (const map of mapping) {
                const allItems = db.load(map.table, []) as any[];
                const sourceItems = allItems.filter(item => item.plan_id === id);
                const newItems = sourceItems.map(item => ({
                    ...item,
                    id: db.generateId(map.idPrefix),
                    plan_id: newPlanId
                }));
                // Using full list here since it's multiple new items, but still better than nothing
                await db.save(map.table, [...allItems, ...newItems], newItems);
            }

            await db.save('serviflow_plans', [newPlan, ...allPlans], newPlan);
            loadPlans();
            notify('Projeto duplicado com sucesso!');
        } catch (error) {
            console.error(error);
            notify('Erro ao duplicar projeto.', 'error');
        }
    };

    const getRealizedTotal = (plan: PlanningHeader): number => {
        const allWorks = db.load('serviflow_works', []) as any[];
        const linkedWorks = allWorks.filter(w => w.plan_id === plan.id);
        return linkedWorks.reduce((sum, w) => sum + (w.total_real_cost || 0), 0);
    };

    const getBudgetedTotal = (plan: PlanningHeader) => {
        // 1. Prefer stored header value if available
        if (plan.total_real_cost && plan.total_real_cost > 0) {
            return plan.total_real_cost;
        }

        // 2. Fallback: Manually sum items using Gross Up if header is absent or 0
        const svcs = (db.load('serviflow_plan_services', []) as any[]).filter(s => s.plan_id === plan.id);
        const mats = (db.load('serviflow_plan_materials', []) as any[]).filter(m => m.plan_id === plan.id);
        const labs = (db.load('serviflow_plan_labor', []) as any[]).filter(l => l.plan_id === plan.id);
        const inds = (db.load('serviflow_plan_indirects', []) as any[]).filter(i => i.plan_id === plan.id);
        const txs = (db.load('serviflow_plan_taxes', []) as any[]).filter(t => t.plan_id === plan.id);

        const totalSvc = svcs.reduce((acc, s) => acc + (s.total_cost || 0), 0);
        const totalMat = mats.reduce((acc, m) => acc + (m.total_cost || 0), 0);
        const totalLab = labs.reduce((acc, l) => acc + (l.total_cost || 0), 0);
        const totalInd = inds.reduce((acc, i) => acc + (i.value || 0), 0);

        const totDirect = totalSvc + totalMat + totalLab + totalInd;

        const bdiTx = txs.find(t => t.name === 'BDI');
        const otherTxs = txs.filter(t => t.name !== 'BDI');

        const bdiVal = bdiTx ? (bdiTx.rate > 0 ? (totDirect * (bdiTx.rate / 100)) : (bdiTx.value || 0)) : 0;
        const liqDesired = totDirect + bdiVal;

        const ratesSum = otherTxs.reduce((acc, t) => acc + (t.rate > 0 ? (t.rate / 100) : 0), 0);
        const factorGrossUp = Math.max(0.01, 1 - ratesSum);

        const fixedSum = otherTxs.reduce((acc, t) => acc + (t.rate > 0 ? 0 : (t.value || 0)), 0);

        return (liqDesired + fixedSum) / factorGrossUp;
    };

    if (view === 'detail' && selectedPlanId) {
        return (
            <div className="h-full flex flex-col">
                {/* Unified Header with Module Toggles */}
                <div className="bg-white border-b border-slate-200 px-8 py-4 flex justify-between items-center sticky top-0 z-10 shadow-sm">
                    <div className="flex items-center gap-4">
                        <button onClick={handleBack} className="text-slate-400 hover:text-slate-600 font-medium text-sm">
                            ← Voltar
                        </button>
                        <div className="h-6 w-px bg-slate-200"></div>
                        <h2 className="text-xl font-medium text-slate-800">Gerenciar Obra</h2>
                    </div>

                    {/* Module Switcher - The Core Unification Feature */}
                    <div className="bg-slate-100 p-1 rounded-lg flex shadow-inner">
                        <button
                            onClick={() => setActiveModule('planning')}
                            className={`px-6 py-2 rounded-md text-sm font-medium transition-all flex items-center gap-2 ${activeModule === 'planning'
                                ? 'bg-white text-blue-600 shadow-sm ring-1 ring-black/5'
                                : 'text-slate-500 hover:text-slate-700'
                                }`}
                        >
                            <Calendar size={16} /> Planejamento (Previsto)
                        </button>
                        <button
                            onClick={() => setActiveModule('execution')}
                            className={`px-6 py-2 rounded-md text-sm font-medium transition-all flex items-center gap-2 ${activeModule === 'execution'
                                ? 'bg-white text-emerald-600 shadow-sm ring-1 ring-black/5'
                                : 'text-slate-500 hover:text-slate-700'
                                }`}
                        >
                            <HardHat size={16} /> Execução (Realizado)
                        </button>
                    </div>
                </div>

                {/* Content Area */}
                <div className="flex-1 overflow-auto bg-slate-50 relative">
                    {activeModule === 'planning' ? (
                        <div className="h-full">
                            <PlanningManager
                                customers={customers}
                                company={company}
                                embeddedPlanId={selectedPlanId}
                                onBack={handleBack} // This might be redundant if we hide the internal back button
                                onPlanCreated={(newPlan) => {
                                    setSelectedPlanId(newPlan.id);
                                    loadPlans(); // Refresh the list
                                }}
                                onGenerateBudget={onGenerateBudget}
                                currentUser={currentUser}
                            />
                        </div>
                    ) : (
                        <div className="h-full">
                            <WorksManager
                                customers={customers}
                                company={company}
                                embeddedPlanId={selectedPlanId}
                                onBack={handleBack}
                                currentUser={currentUser}
                                accountEntries={accountEntries}
                                setAccountEntries={setAccountEntries}
                            />
                        </div>
                    )}
                </div>
            </div>
        );
    }

    // List View (Unified "Gestão de Obras" List)
    return (
        <div className="p-8 max-w-7xl mx-auto space-y-8">
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-3xl font-medium text-slate-800 flex items-center gap-3">
                        <Building2 className="text-emerald-600" size={32} /> Gestão de Obras
                    </h1>
                    <p className="text-slate-500 mt-1">Gerencie o planejamento e a execução dos seus projetos em um só lugar.</p>
                </div>
                <button
                    onClick={() => {
                        // Create new plan/work -> actually we should probably defer this to PlanningManager's creation logic
                        // But since we wrap it, we can switch to Detail mode with 'new' ID or similar?
                        // For simplicity, let's open PlanningManager in 'new' mode via a special null ID or handle it inside PlanningManager
                        // A simple way is to invoke PlanningManager's create mode.
                        setSelectedPlanId('new');
                        setActiveModule('planning');
                        setView('detail');
                    }}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-xl font-medium shadow-lg flex items-center gap-2 transition-all transform hover:scale-105"
                >
                    <Plus size={20} /> Nova Obra
                </button>
            </div>

            {/* Search and Filters */}
            <div className="flex gap-4 items-center bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                <div className="flex-1 relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
                    <input
                        type="text"
                        placeholder="Buscar obras por nome, cliente ou endereço..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-10 pr-4 py-3 bg-slate-50 border-none rounded-lg focus:ring-2 focus:ring-emerald-200 outline-none transition-all"
                    />
                </div>
                <div className="flex bg-slate-100 p-1 rounded-lg shrink-0 border border-slate-200 shadow-inner">
                    <button
                        onClick={() => setLayout('grid')}
                        className={`p-2 rounded-md transition-all ${layout === 'grid' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                        title="Visualização em Grade"
                    >
                        <LayoutGrid size={20} />
                    </button>
                    <button
                        onClick={() => setLayout('list')}
                        className={`p-2 rounded-md transition-all ${layout === 'list' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                        title="Visualização em Lista"
                    >
                        <ListIcon size={20} />
                    </button>
                </div>
                <button className="p-3 text-slate-500 hover:bg-slate-50 rounded-lg transition-colors relative">
                    <Filter size={20} />
                </button>
            </div>

            {/* List View / Projects Grid */}
            {layout === 'list' ? (
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-slate-50 border-b border-slate-100">
                                    <th className="px-6 py-4 text-[0.75rem] font-semibold text-slate-400 uppercase tracking-widest">Código</th>
                                    <th className="px-6 py-4 text-[0.75rem] font-semibold text-slate-400 uppercase tracking-widest">Cliente / Razão Social</th>
                                    <th className="px-6 py-4 text-[0.75rem] font-semibold text-slate-400 uppercase tracking-widest">Descrição do Projeto</th>
                                    <th className="px-6 py-4 text-[0.75rem] font-semibold text-slate-400 uppercase tracking-widest text-right">Total Orçado</th>
                                    <th className="px-6 py-4 text-[0.75rem] font-semibold text-slate-400 uppercase tracking-widest text-right">Realizado</th>
                                    <th className="px-6 py-4 text-[0.75rem] font-semibold text-slate-400 uppercase tracking-widest text-right">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50">
                                {plans.filter(p =>
                                    p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                                    (p.client_name || customers.find(c => c.id === p.client_id)?.name || '').toLowerCase().includes(searchTerm.toLowerCase())
                                ).map(plan => (
                                    <tr
                                        key={plan.id}
                                        onClick={() => handleSelectPlan(plan.id)}
                                        className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                                    >
                                        <td className="px-6 py-3 whitespace-nowrap">
                                            <span className="text-sm font-semibold text-blue-600 tracking-tight">
                                                {plan.id}
                                            </span>
                                        </td>
                                        <td className="px-6 py-3">
                                            <div className="max-w-[320px]">
                                                <p className="font-semibold text-slate-800 text-sm truncate uppercase tracking-tight">
                                                    {plan.client_name || customers.find(c => c.id === plan.client_id)?.name || 'Cliente não informado'}
                                                </p>
                                                <div className="flex items-center gap-2 mt-0.5">
                                                    <div className={`w-1.5 h-1.5 rounded-full ${plan.status === 'Concluído' ? 'bg-emerald-500' : 'bg-blue-500'}`}></div>
                                                    <span className="text-[0.6875rem] font-semibold text-slate-400 uppercase tracking-tighter">{plan.status}</span>
                                                    {!isAdmin && <span className="text-[0.6875rem] font-semibold text-rose-500 uppercase tracking-tighter ml-2 bg-rose-50 px-1 rounded">BLOQUEADO</span>}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-3">
                                            <div className="max-w-[450px]">
                                                <p className="text-slate-500 text-xs font-medium uppercase leading-relaxed tracking-tight line-clamp-2 italic">
                                                    {plan.name}
                                                </p>
                                            </div>
                                        </td>
                                        <td className="px-6 py-3 text-right whitespace-nowrap">
                                            <span className="font-semibold text-slate-800 text-sm">
                                                R$ {getBudgetedTotal(plan).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </span>
                                        </td>
                                        <td className="px-6 py-3 text-right whitespace-nowrap">
                                            {getRealizedTotal(plan) > 0 ? (
                                                <span className="font-semibold text-emerald-600 text-sm">
                                                    R$ {getRealizedTotal(plan).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </span>
                                            ) : (
                                                <span className="text-slate-300 text-xs font-medium uppercase">—</span>
                                            )}
                                        </td>
                                        <td className="px-6 py-3">
                                            <div className="flex items-center justify-end gap-1">
                                                <button
                                                    type="button"
                                                    onClick={(e) => handleDuplicatePlan(plan.id, e)}
                                                    className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all"
                                                    title="Duplicar"
                                                >
                                                    <Copy size={16} />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={(e) => handleDeletePlan(plan.id, e)}
                                                    className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                                                    title="Excluir"
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                                <div className="w-8 h-8 flex items-center justify-center text-emerald-600 bg-emerald-50 rounded-lg ml-2 hover:bg-emerald-100 transition-colors">
                                                    <ArrowRight size={18} />
                                                </div>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {plans.filter(p =>
                        p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        (p.client_name || customers.find(c => c.id === p.client_id)?.name || '').toLowerCase().includes(searchTerm.toLowerCase())
                    ).map(plan => (
                        <div
                            key={plan.id}
                            onClick={() => handleSelectPlan(plan.id)}
                            className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 hover:shadow-md transition-all cursor-pointer group relative overflow-hidden"
                        >
                            <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500 group-hover:bg-emerald-600 transition-colors"></div>

                            <div className="flex justify-between items-start mb-4 pl-3">
                                <div className="flex-1 min-w-0 pr-2">
                                    <h3 className="font-medium text-slate-800 text-lg group-hover:text-emerald-700 transition-colors truncate">{plan.name}</h3>
                                    <p className="text-sm text-slate-500 font-medium truncate">
                                        {plan.client_name || customers.find(c => c.id === plan.client_id)?.name || 'Cliente não informado'}
                                    </p>
                                </div>
                                <div className="flex flex-col items-end gap-2 shrink-0">
                                    <span className={`px-3 py-1 rounded-full text-xs font-medium ${plan.status === 'Concluído' ? 'bg-green-100 text-green-700' :
                                        plan.status === 'Cancelado' ? 'bg-red-100 text-red-700' :
                                            'bg-blue-100 text-blue-700'
                                        }`}>
                                        {plan.status}
                                    </span>
                                    <div className="flex gap-1">
                                        <button
                                            type="button"
                                            onClick={(e) => handleDuplicatePlan(plan.id, e)}
                                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg"
                                            title="Duplicar Projeto"
                                        >
                                            <Copy size={16} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={(e) => handleDeletePlan(plan.id, e)}
                                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                                            title="Excluir Projeto"
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div className="pl-3 space-y-3 mb-6">
                                <div className="flex items-center text-sm text-slate-500">
                                    <Calendar size={14} className="mr-2" />
                                    <span>Criado em {new Date(plan.created_at).toLocaleDateString()}</span>
                                </div>
                                <div className="flex items-center text-sm text-slate-500">
                                    <HardHat size={14} className="mr-2" />
                                    <span>{plan.type || 'Geral'}</span>
                                </div>
                            </div>

                            <div className="pl-3 border-t border-slate-100 pt-4 flex justify-between items-center text-sm">
                                <div className="flex flex-col">
                                    <span className="text-xs font-medium text-slate-400 uppercase">Orçado</span>
                                    <span className="font-medium text-slate-700">R$ {getBudgetedTotal(plan).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                </div>
                                {getRealizedTotal(plan) > 0 && (
                                    <div className="flex flex-col">
                                        <span className="text-xs font-medium text-slate-400 uppercase">Realizado</span>
                                        <span className="font-medium text-emerald-600">R$ {getRealizedTotal(plan).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                    </div>
                                )}
                                <div className="flex items-center text-emerald-600 font-medium group-hover:translate-x-1 transition-transform">
                                    Abrir <ArrowRight size={16} className="ml-1" />
                                </div>
                            </div>
                        </div>
                    ))}

                    {plans.length === 0 && (
                        <div className="col-span-full py-20 text-center text-slate-400">
                            <Building2 size={48} className="mx-auto mb-4 opacity-20" />
                            <p>Nenhuma obra encontrada. Comece criando um novo planejamento.</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default UnifiedWorksManager;

