import React from 'react';
import {
  ArrowUpRight,
  ArrowDownLeft,
  Coins,
  PieChart,
  Filter,
  FileText,
  Calendar,
  Tag,
  Paperclip,
  CheckCircle2,
  ChevronRight,
  Trash2,
  Pencil
} from 'lucide-react';
import { AccountEntry, Transaction, FinancialCategory, CompanyProfile, FinancialAccount } from '../../types';
import { isAporte, getDisplayStatus } from '../../services/financialHelpers';
import { buildFinancialReportHtml } from '../../services/financialPdfService';
import { getTodayIsoDate } from '../../services/dateService';
import { db } from '../../services/db';
import { useNotify } from '../ToastProvider';
import { useConfirm } from '../ConfirmProvider';

interface FinancialProvisionTabProps {
  accountEntries: AccountEntry[];
  setAccountEntries: React.Dispatch<React.SetStateAction<AccountEntry[]>>;
  transactions: Transaction[];
  setTransactions: React.Dispatch<React.SetStateAction<Transaction[]>>;
  categories: FinancialCategory[];
  company: CompanyProfile;
  entrySearch: string;
  setEntrySearch: (s: string) => void;
  entryTypeFilter: string;
  setEntryTypeFilter: (f: any) => void;
  setShowEntryForm: (show: boolean) => void;
  setFormData: (data: any) => void;
  initialFormData: any;
  setPrintData: (data: any) => void;
  setEditingItem: (item: any) => void;
  setViewingAttachment: (viewer: any) => void;
  handleToggleStatus: (entry: AccountEntry) => Promise<void>;
  accounts: FinancialAccount[];
}

const FinancialProvisionTab: React.FC<FinancialProvisionTabProps> = ({
  accountEntries,
  setAccountEntries,
  transactions,
  setTransactions,
  categories,
  company,
  entrySearch,
  setEntrySearch,
  entryTypeFilter,
  setEntryTypeFilter,
  setShowEntryForm,
  setFormData,
  initialFormData,
  setPrintData,
  setEditingItem,
  setViewingAttachment,
  handleToggleStatus,
  accounts
}) => {
  const { notify } = useNotify();
  const confirm = useConfirm();

  const totalBalance = accounts.reduce((a, c) => a + c.currentBalance, 0);
  const pendingReceivables = accountEntries.filter(e => e.type === 'RECEBER' && !isAporte(e.category) && e.status !== 'PAGO').reduce((a, c) => a + c.amount, 0);
  const pendingPayables = accountEntries.filter(e => e.type === 'PAGAR' && !isAporte(e.category) && e.status !== 'PAGO').reduce((a, c) => a + c.amount, 0);
  const pendingInvestments = accountEntries.filter(e => (e.type === 'INVESTIMENTO' || isAporte(e.category)) && e.status !== 'PAGO').reduce((a, c) => a + c.amount, 0);
  const finalProjection = totalBalance + pendingReceivables - pendingPayables + pendingInvestments;

  const filteredEntries = accountEntries.filter(entry => {
    if (entry.status === 'PAGO') return false;
    const matchesSearch = entry.description.toLowerCase().includes(entrySearch.toLowerCase()) ||
      (entry.customerName?.toLowerCase().includes(entrySearch.toLowerCase())) ||
      (entry.supplierName?.toLowerCase().includes(entrySearch.toLowerCase()));
    const matchesType = entryTypeFilter === 'ALL' || entry.type === entryTypeFilter;
    return matchesSearch && matchesType;
  });

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div
          onClick={() => {
            setFormData({ ...initialFormData, type: 'PAGAR' as any });
            setShowEntryForm(true);
          }}
          className="p-6 bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm cursor-pointer hover:scale-[1.02] active:scale-[0.98] transition-all group"
        >
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-rose-50 rounded-xl flex items-center justify-center text-rose-500 group-hover:rotate-12 transition-transform">
              <ArrowDownLeft className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[12px] font-black text-slate-400 uppercase tracking-widest">A Pagar</p>
              <p className="text-xl font-black text-slate-900 dark:text-white">R$ {pendingPayables.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
            </div>
          </div>
        </div>
        <div
          onClick={() => {
            setFormData({ ...initialFormData, type: 'RECEBER' as any });
            setShowEntryForm(true);
          }}
          className="p-6 bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm cursor-pointer hover:scale-[1.02] active:scale-[0.98] transition-all group"
        >
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-blue-500 group-hover:rotate-12 transition-transform">
              <ArrowUpRight className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[12px] font-black text-slate-400 uppercase tracking-widest">A Receber</p>
              <p className="text-xl font-black text-slate-900 dark:text-white">R$ {pendingReceivables.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
            </div>
          </div>
        </div>
        <div
          onClick={() => {
            const aporteCat = categories.find(c => isAporte(c.name))?.name || 'Aporte de Sócios';
            setFormData({ ...initialFormData, type: 'INVESTIMENTO' as any, category: aporteCat });
            setShowEntryForm(true);
          }}
          className="p-6 bg-white dark:bg-slate-800 rounded-3xl border border-indigo-100 shadow-sm cursor-pointer hover:scale-[1.02] active:scale-[0.98] transition-all group"
        >
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-500 group-hover:rotate-12 transition-transform">
              <Coins className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[12px] font-black text-indigo-400 uppercase tracking-widest">Empréstimos de Sócios</p>
              <p className="text-xl font-black text-indigo-600">R$ {pendingInvestments.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
            </div>
          </div>
        </div>
        <div className="p-6 bg-slate-900 rounded-3xl border border-slate-800 shadow-xl shadow-slate-200 dark:shadow-none">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center text-white">
              <PieChart className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[12px] font-black text-slate-400 uppercase tracking-widest">Projeção Final</p>
              <p className="text-xl font-black text-white">R$ {finalProjection.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-800 rounded-[2.5rem] border border-slate-200 dark:border-slate-700 overflow-hidden shadow-sm">
        <div className="p-6 border-b dark:border-slate-700 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="relative flex-1">
            <Filter className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Pesquisar por descrição, cliente ou fornecedor..."
              className="w-full bg-slate-50 dark:bg-slate-900/50 border-none rounded-2xl py-3 pl-12 text-sm outline-none focus:ring-2 focus:ring-blue-500 font-medium"
              value={entrySearch}
              onChange={e => setEntrySearch(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-900/50 p-1.5 rounded-2xl">
            {[
              { id: 'ALL', label: 'Todos' },
              { id: 'RECEBER', label: 'A Receber' },
              { id: 'PAGAR', label: 'A Pagar' }
            ].map(f => (
              <button
                key={f.id}
                onClick={() => setEntryTypeFilter(f.id as any)}
                className={`px-4 py-2 rounded-xl text-[12px] font-black uppercase tracking-widest transition-all ${entryTypeFilter === f.id ? 'bg-white dark:bg-slate-800 text-blue-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
              >
                {f.label}
              </button>
            ))}
            <div className="flex items-center gap-3">
              <button
                onClick={() => setPrintData({
                  html: buildFinancialReportHtml(transactions, accountEntries, accounts, categories, company, 'PROVISAO', 'Pendente'),
                  title: 'Relatório de Provisões',
                  filename: `PROVISOES_${getTodayIsoDate()}`
                })}
                className="bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-white px-4 py-2.5 rounded-xl text-[12px] font-black uppercase flex items-center gap-2 hover:bg-slate-200 transition-all"
              >
                <FileText className="w-4 h-4" /> Exportar Provisões
              </button>
            </div>
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-700">
          {filteredEntries.map(entry => {
            const isContribution = isAporte(entry.category);
            return (
              <div key={entry.id} className="px-5 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-2 md:gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${isContribution ? 'bg-indigo-50 text-indigo-400' :
                      entry.type === 'RECEBER' ? 'bg-emerald-50 text-emerald-400' : 'bg-rose-50 text-rose-400'
                    }`}>
                    {isContribution ? <Coins className="w-3.5 h-3.5" /> :
                      entry.type === 'RECEBER' ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownLeft className="w-3.5 h-3.5" />}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 uppercase truncate" title={entry.description}>{entry.description}</span>
                      {entry.attachment && (
                        <button
                          onClick={() => setViewingAttachment({ content: entry.attachment!, name: entry.attachmentName || 'Anexo' })}
                          className="text-slate-400 hover:text-blue-600 shrink-0"
                        >
                          <Paperclip className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {!isContribution && (
                        <span className="inline-flex items-center gap-1.5 text-[11px] uppercase text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          <span className={`w-1.5 h-1.5 rounded-full ${getDisplayStatus(entry, getTodayIsoDate()) === 'ATRASADO' ? 'bg-rose-500' : 'bg-amber-400'}`} />
                          {getDisplayStatus(entry, getTodayIsoDate())}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 uppercase truncate">
                      {[`${isContribution ? 'Entrada' : 'Venc.'} ${entry.dueDate.split('-').reverse().join('/')}`, isContribution ? '' : entry.category, entry.customerName || entry.supplierName, entry.id].filter(Boolean).join('  ·  ')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between md:justify-end gap-4 shrink-0">
                  <p className={`text-[11px] font-semibold tabular-nums whitespace-nowrap ${isContribution ? 'text-indigo-600' : entry.type === 'RECEBER' ? 'text-emerald-600' : 'text-rose-600'}`}>
                    R$ {entry.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </p>

                  <div className="flex items-center gap-1">
                    {entry.status === 'PENDENTE' && (
                      <button
                        onClick={() => handleToggleStatus(entry)}
                        className="px-2 py-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 transition-colors flex items-center gap-1.5 text-[11px] font-semibold uppercase whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-4 h-4" /> Baixar Título
                      </button>
                    )}
                    <button onClick={() => setEditingItem(entry)} className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors" title="Editar">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={async () => {
                        if (!(await confirm("Remover este lançamento permanentemente?"))) return;
                        const newList = accountEntries.filter(e => e.id !== entry.id);
                        setAccountEntries(newList);
                        const result = await db.remove('serviflow_account_entries', entry.id);
                        if (result?.success) {
                          notify("Lançamento removido.");
                        } else {
                          notify("Removido localmente, mas houve erro ao sincronizar com a nuvem.", "warning");
                        }
                      }}
                      className="p-2 rounded-lg text-slate-300 dark:text-slate-600 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20 transition-colors"
                      title="Excluir"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          {filteredEntries.length === 0 && (
            <div className="py-20 text-center opacity-40">
              <Calendar className="w-12 h-12 mx-auto mb-4" />
              <p className="text-xs font-black uppercase tracking-widest text-slate-400">Nenhum lançamento pendente encontrado.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default FinancialProvisionTab;
