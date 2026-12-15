import React from 'react';
import {
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  TrendingUp,
  PieChart,
  Coins,
  CheckCircle2,
  DollarSign
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';
import { Transaction, FinancialAccount, FinancialCategory } from '../../types';
import { RealizedItem, selectDashboardTotals, selectChartData, selectTopExpenses, selectTotalBalance } from '../../services/financialSelectors';
import { isAporte } from '../../services/financialHelpers';

interface FinancialDashboardProps {
  allRealized: RealizedItem[];
  accounts: FinancialAccount[];
  categories: FinancialCategory[];
  transactions: Transaction[];
  selectedYear: number;
  setSelectedYear: (year: number) => void;
  setActiveTab: (tab: any) => void;
}

const FinancialDashboard: React.FC<FinancialDashboardProps> = ({
  allRealized,
  accounts,
  categories,
  transactions,
  selectedYear,
  setSelectedYear,
  setActiveTab
}) => {
  const totals = selectDashboardTotals(allRealized, selectedYear);
  const chartData = selectChartData(allRealized, selectedYear);
  const totalInBank = selectTotalBalance(accounts);
  const topExpenses = selectTopExpenses(allRealized, categories, selectedYear);

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="flex flex-col lg:flex-row gap-8">
        {/* Main Dash Area */}
        <div className="flex-1 space-y-8">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-black text-slate-900 dark:text-white uppercase tracking-widest">Dashboard Executivo</h3>
            <div className="flex items-center gap-2 bg-white dark:bg-slate-800 p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
              {[selectedYear - 1, selectedYear, selectedYear + 1].map(y => (
                <button
                  key={y}
                  onClick={() => setSelectedYear(y)}
                  className={`px-4 py-1.5 rounded-lg text-xs font-black transition-all ${selectedYear === y ? 'bg-slate-900 text-white shadow-md' : 'text-slate-400 hover:bg-slate-50'}`}
                >
                  {y}
                </button>
              ))}
            </div>
          </div>

          {/* Summary Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* 1. Faturamento Card */}
            <div className="bg-white dark:bg-slate-800 px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between">
              <div className="flex items-start justify-between relative z-10">
                <div>
                  <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-0.5">1. Faturamento (Prest. Serviços)</p>
                  <h4 className="text-lg font-semibold tabular-nums text-emerald-600">
                    R$ {totals.faturamento.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </h4>
                </div>
                <div className="p-2 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 rounded-xl">
                  <ArrowUpRight className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 pt-2 border-t border-slate-50 dark:border-slate-700/50">
                <p className="text-[11px] font-medium text-slate-400 uppercase">Recebimento Operacional</p>
              </div>
            </div>

            {/* 2. Despesas Card */}
            <div className="bg-white dark:bg-slate-800 px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between">
              <div className="flex items-start justify-between relative z-10">
                <div>
                  <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-0.5">2. Despesas (Operacional)</p>
                  <h4 className="text-lg font-semibold tabular-nums text-rose-600">
                    R$ {totals.despesas.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </h4>
                </div>
                <div className="p-2 bg-rose-50 dark:bg-rose-900/30 text-rose-600 rounded-xl">
                  <ArrowDownLeft className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 pt-2 border-t border-slate-50 dark:border-slate-700/50">
                <p className="text-[11px] font-medium text-slate-400 uppercase">Saídas da Operação</p>
              </div>
            </div>

            {/* 3. Resultado Operacional Card */}
            <div className="bg-white dark:bg-slate-800 px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between">
              <div className="flex items-start justify-between relative z-10">
                <div>
                  <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-0.5">3. Resultado Operacional</p>
                  <h4 className={`text-lg font-semibold tabular-nums ${totals.resultadoOperacional >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    R$ {totals.resultadoOperacional.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </h4>
                </div>
                <div className="p-2 bg-slate-50 dark:bg-slate-700 text-slate-500 rounded-xl">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 pt-2 border-t border-slate-50 dark:border-slate-700/50">
                <p className="text-[11px] font-medium text-slate-400 uppercase mb-1">Sobrevivência da Operação</p>
                <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div 
                    className={`h-full transition-all duration-1000 ${totals.margemSeguranca >= 100 ? 'bg-emerald-500' : 'bg-rose-500'}`} 
                    style={{ width: `${Math.min(100, totals.margemSeguranca)}%` }}
                  ></div>
                </div>
              </div>
            </div>

            {/* 4. Aportes Card */}
            <div className="bg-white dark:bg-slate-800 px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between">
              <div className="flex items-start justify-between relative z-10">
                <div>
                  <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-0.5">4. Aportes (Sócios)</p>
                  <h4 className="text-lg font-semibold tabular-nums text-indigo-600">
                    R$ {totals.aportes.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </h4>
                </div>
                <div className="p-2 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 rounded-xl">
                  <Coins className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 pt-2 border-t border-slate-50 dark:border-slate-700/50">
                <div className="flex items-center gap-2 text-[11px] font-semibold text-indigo-500 uppercase">
                  <CheckCircle2 className="w-3 h-3" /> Capital dos Sócios
                </div>
              </div>
            </div>

            {/* 5. Saldo Final Card */}
            <div className="bg-slate-50 dark:bg-slate-800 px-4 py-3 rounded-2xl border border-slate-300 dark:border-slate-600 flex flex-col justify-between">
              <div className="flex items-start justify-between relative z-10">
                <div>
                  <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-0.5">5. Saldo Final de Caixa</p>
                  <h4 className={`text-lg font-semibold tabular-nums ${totals.saldoFinal >= 0 ? 'text-slate-800 dark:text-white' : 'text-rose-600'}`}>
                    R$ {totals.saldoFinal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </h4>
                </div>
                <div className="p-2 bg-white dark:bg-slate-700 text-slate-500 rounded-xl">
                  <Wallet className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 pt-2 border-t border-slate-200 dark:border-slate-600">
                <p className="text-[11px] font-medium text-slate-400 uppercase">Acompanhamento Profissional</p>
              </div>
            </div>
          </div>

          {/* Fluxo Mensal Chart */}
          <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
            <h4 className="text-[11px] font-black text-slate-400 uppercase tracking-[0.2em] mb-4">Fluxo de Caixa Mensal ({selectedYear})</h4>
            <div className="h-[250px] w-full mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#94A3B8', fontSize: 12, fontWeight: 700 }}
                    dy={10}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#94A3B8', fontSize: 12, fontWeight: 700 }}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '16px',
                      border: 'none',
                      boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
                      fontSize: '10px',
                      fontWeight: 'bold'
                    }}
                  />
                  <Bar dataKey="ent" name="Entradas" fill="#10B981" radius={[4, 4, 0, 0]} barSize={20} />
                  <Bar dataKey="sai" name="Saídas" fill="#F43F5E" radius={[4, 4, 0, 0]} barSize={20} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Side Panel: Banks & Top Expenses */}
        <div className="lg:w-72 space-y-5">
          {/* Saldo em Bancos Sidebar */}
          <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Saldo em Bancos</h4>
              <div className="w-6 h-6 bg-slate-50 dark:bg-slate-700 text-slate-500 rounded-lg flex items-center justify-center">
                <DollarSign className="w-3 h-3" />
              </div>
            </div>
            <div className="mb-5">
              <p className="text-lg font-semibold tabular-nums text-slate-800 dark:text-white">R$ {totalInBank.toLocaleString('pt-BR')}</p>
              <p className="text-[11px] text-emerald-600 font-medium mt-0.5 uppercase">Saldo Consolidado</p>
            </div>
            <div className="space-y-2">
              {accounts.map(acc => (
                <div key={acc.id} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-700/40 rounded-xl hover:bg-slate-100 transition-all cursor-pointer">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 bg-blue-50 text-blue-500 rounded-lg flex items-center justify-center font-semibold text-[11px]">
                      {acc.name.substring(0, 2).toUpperCase()}
                    </div>
                    <span className="text-[11px] font-medium uppercase text-slate-600 dark:text-slate-300">{acc.name}</span>
                  </div>
                  <span className="text-[11px] font-semibold tabular-nums text-slate-700 dark:text-slate-200">R$ {acc.currentBalance.toLocaleString('pt-BR')}</span>
                </div>
              ))}
              <button
                onClick={() => setActiveTab('config')}
                className="w-full py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-[11px] font-semibold text-slate-400 hover:text-blue-600 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all uppercase"
              >
                Gerenciar Contas
              </button>
            </div>
          </div>

          {/* Top Expenses */}
          <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm transition-all hover:shadow-md">
            <h4 className="text-[11px] font-black text-slate-400 uppercase tracking-widest mb-4">Maiores Despesas</h4>
            <div className="space-y-4">
              {topExpenses.map((item, idx) => (
                <div key={idx}>
                  <div className="flex justify-between text-[12px] font-black text-slate-500 uppercase mb-1.5">
                    <span>{item.name}</span>
                    <span className="text-slate-900 dark:text-white">R$ {item.value.toLocaleString('pt-BR')}</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                    <div
                      className="bg-rose-500 h-full rounded-full transition-all duration-1000"
                      style={{ width: `${item.percent}%` }}
                    ></div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Partner Contributions Summary (Added) */}
          <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-indigo-100 dark:border-indigo-900/30 shadow-sm transition-all hover:shadow-md">
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-[11px] font-black text-indigo-500 uppercase tracking-widest">Aportes por Sócio</h4>
              <Coins className="w-3.5 h-3.5 text-indigo-500" />
            </div>
            <div className="space-y-4">
              {(() => {
                const partnerMap: Record<string, number> = {};
                allRealized
                  .filter(t => isAporte(t.category) && t.date.startsWith(selectedYear.toString()))
                  .forEach(t => {
                    const name = t.supplierName || 'Não Identificado';
                    partnerMap[name] = (partnerMap[name] || 0) + t.amount;
                  });
                const partners = Object.entries(partnerMap).sort((a, b) => b[1] - a[1]);

                if (partners.length === 0) {
                  return <p className="text-[11px] font-bold text-slate-400 uppercase italic">Nenhum aporte este ano.</p>;
                }

                return partners.slice(0, 3).map(([name, total]) => (
                  <div key={name} className="flex items-center justify-between group cursor-help">
                    <div className="space-y-0.5">
                      <p className="text-[12px] font-black text-slate-600 dark:text-slate-400 uppercase leading-tight">{name}</p>
                      <p className="text-xs font-black text-indigo-600">R$ {total.toLocaleString('pt-BR')}</p>
                    </div>
                    <div className="w-8 h-8 bg-indigo-50 dark:bg-indigo-900/50 rounded-lg flex items-center justify-center text-indigo-400 group-hover:scale-110 transition-transform">
                      <TrendingUp className="w-4 h-4" />
                    </div>
                  </div>
                ));
              })()}
              <button
                onClick={() => setActiveTab('relatorios')}
                className="w-full py-2 bg-indigo-50 dark:bg-indigo-900/20 rounded-xl text-[11px] font-black text-indigo-600 hover:bg-indigo-100 transition-all uppercase tracking-widest"
              >
                Ver Relatório Completo
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FinancialDashboard;
