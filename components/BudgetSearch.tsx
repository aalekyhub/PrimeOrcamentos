
import React, { useState, useMemo } from 'react';
import Skeleton from './ui/Skeleton';
import { Search, Calendar, User, FileText, ChevronRight } from 'lucide-react';
import { ServiceOrder, OrderStatus, Customer, CompanyProfile, CatalogService, UserAccount } from '../types';
import { useNotify } from './ToastProvider';
import { db } from '../services/db';

interface Props {
  orders: ServiceOrder[];
  setOrders: React.Dispatch<React.SetStateAction<ServiceOrder[]>>;
  customers: Customer[];
  company: CompanyProfile;
  catalogServices: CatalogService[];
  setCatalogServices: React.Dispatch<React.SetStateAction<CatalogService[]>>;
  isLoading?: boolean;
  currentUser: UserAccount;
}

const BudgetSearch: React.FC<Props> = ({ orders, setOrders, customers, company, catalogServices, setCatalogServices, currentUser, isLoading = false }) => {
  const isAdmin = currentUser?.role === 'admin';
  const [searchBy, setSearchBy] = useState<'client' | 'date'>('client');
  const [clientTerm, setClientTerm] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const { notify } = useNotify();

  const filteredOrders = useMemo(() => {
    return orders.filter(o => {
      // Filtra apenas orçamentos (status Pendente ou Aprovado)
      const isBudget = o.status === OrderStatus.PENDING || o.status === OrderStatus.APPROVED;
      if (!isBudget) return false;

      if (searchBy === 'client') {
        if (!clientTerm) return true; // Mostra todos se o campo estiver vazio
        return o.customerName.toLowerCase().includes(clientTerm.toLowerCase());
      } else {
        // Normaliza a data de criação para YYYY-MM-DD para comparação correta
        const createdDate = o.createdAt.split('T')[0];
        const matchesStart = !startDate || createdDate >= startDate;
        const matchesEnd = !endDate || createdDate <= endDate;
        return matchesStart && matchesEnd;
      }
    });
  }, [orders, searchBy, clientTerm, startDate, endDate]);


  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-2xl font-medium text-slate-900 dark:text-white">Consultar</h2>
          <p className="text-slate-500 dark:text-slate-400 text-sm">Localize rapidamente propostas por cliente ou período.</p>
        </div>
        {!isAdmin && (
          <div className="bg-slate-100 dark:bg-slate-800 text-slate-500 px-4 py-2 rounded-xl text-[0.75rem] font-semibold uppercase tracking-widest border border-slate-200 dark:border-slate-700">
            Modo de Consulta
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Opção 1: Busca por Cliente */}
        <div
          className={`p-8 rounded-3xl border-2 transition-all cursor-pointer ${searchBy === 'client' ? 'border-blue-600 bg-white dark:bg-slate-800 shadow-xl shadow-blue-50 dark:shadow-black/20' : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 opacity-60'}`}
          onClick={() => { setSearchBy('client'); }}
        >
          <div className="flex items-center gap-4 mb-6">
            <div className={`p-3 rounded-2xl ${searchBy === 'client' ? 'bg-blue-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-400 dark:text-slate-500'}`}>
              <User className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-medium text-lg text-slate-900 dark:text-white">Busca por Cliente</h3>
              <p className="text-xs text-slate-400 dark:text-slate-500 font-medium uppercase tracking-widest">Filtrar orçamentos de um cliente específico</p>
            </div>
          </div>
          <div className="relative group">
            <Search className="absolute left-3 top-3 w-5 h-5 text-slate-400" />
            <input
              type="text"
              placeholder="Digite o nome do cliente..."
              className="w-full pl-11 pr-4 py-3 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-900 dark:text-white"
              value={clientTerm}
              onChange={e => setClientTerm(e.target.value)}
              disabled={searchBy !== 'client'}
              onClick={e => e.stopPropagation()}
            />
            {/* Autocomplete Dropdown */}
            {searchBy === 'client' && clientTerm.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-slate-800 rounded-xl shadow-2xl border border-slate-100 dark:border-slate-700 max-h-60 overflow-y-auto z-20 empty:hidden">
                {customers
                  .filter(c => c.name.toLowerCase().includes(clientTerm.toLowerCase()))
                  .slice(0, 5)
                  .map(c => (
                    <div
                      key={c.id}
                      className="p-3 hover:bg-blue-50 dark:hover:bg-blue-900/20 cursor-pointer border-b border-slate-50 dark:border-slate-700 last:border-none transition-colors"
                      onClick={(e) => {
                        e.stopPropagation();
                        setClientTerm(c.name);
                      }}
                    >
                      <p className="text-xs font-medium text-slate-900 dark:text-white uppercase">{c.name}</p>
                      <p className="text-[0.75rem] text-slate-400 dark:text-slate-500">{c.city || 'Cidade não inf.'} - {c.phone || c.whatsapp || 'Sem contato'}</p>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>

        {/* Opção 2: Busca por Período */}
        <div
          className={`p-8 rounded-3xl border-2 transition-all cursor-pointer ${searchBy === 'date' ? 'border-blue-600 bg-white dark:bg-slate-800 shadow-xl shadow-blue-50 dark:shadow-black/20' : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 opacity-60'}`}
          onClick={() => setSearchBy('date')}
        >
          <div className="flex items-center gap-4 mb-6">
            <div className={`p-3 rounded-2xl ${searchBy === 'date' ? 'bg-blue-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-400 dark:text-slate-500'}`}>
              <Calendar className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-medium text-lg text-slate-900 dark:text-white">Busca por Período</h3>
              <p className="text-xs text-slate-400 dark:text-slate-500 font-medium uppercase tracking-widest">Consultar orçamentos por data ou intervalo</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[0.75rem] font-medium text-slate-400 uppercase mb-1">De:</label>
              <input
                type="date"
                className="w-full p-3 bg-white border border-slate-200 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                disabled={searchBy !== 'date'}
                onClick={e => e.stopPropagation()}
              />
            </div>
            <div>
              <label className="block text-[0.75rem] font-medium text-slate-400 uppercase mb-1">Até:</label>
              <input
                type="date"
                className="w-full p-3 bg-white border border-slate-200 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                disabled={searchBy !== 'date'}
                onClick={e => e.stopPropagation()}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-100 dark:border-slate-700 flex justify-between items-center bg-slate-50/50 dark:bg-slate-900/20">
          <h4 className="font-medium text-slate-900 dark:text-white flex items-center gap-2">
            <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            {isLoading ? <Skeleton width={150} height={20} /> : `Resultados Encontrados (${filteredOrders.length})`}
          </h4>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-700">
          {isLoading ? (
            [1, 2, 3].map(i => (
              <div key={i} className="p-6 flex items-center justify-between">
                <div className="flex items-center gap-6">
                  <Skeleton width={48} height={48} className="rounded-2xl" />
                  <div className="space-y-2">
                    <Skeleton width={200} height={16} />
                    <Skeleton width={150} height={12} />
                  </div>
                </div>
                <div className="text-right space-y-2">
                  <Skeleton width={100} height={16} />
                  <Skeleton width={80} height={10} />
                </div>
              </div>
            ))
          ) : filteredOrders.map(order => (
            <div key={order.id} className="p-6 hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors flex items-center justify-between group">
              <div className="flex items-center gap-6">
                <div className={`w-12 h-12 bg-white dark:bg-slate-800 border rounded-2xl flex items-center justify-center font-medium shadow-sm ${order.status === OrderStatus.APPROVED ? 'text-emerald-600 border-emerald-200 dark:border-emerald-900' : 'text-blue-600 border-slate-200 dark:border-slate-700'}`}>
                  {order.id.split('-')[1] || order.id}
                </div>
                <div>
                  <h5 className="font-medium text-slate-900 dark:text-white leading-tight">{order.customerName}</h5>
                  <p className="text-xs text-slate-400 dark:text-slate-500 font-medium mt-1">{order.description} • Emissão: {new Date(order.createdAt).toLocaleDateString('pt-BR')}</p>
                </div>
              </div>
              <div className="flex items-center gap-8">
                <div className="text-right">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">R$ {order.totalAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
                  <p className={`text-[0.75rem] font-medium uppercase tracking-widest ${order.status === OrderStatus.APPROVED ? 'text-emerald-600' : 'text-blue-600'}`}>{order.status === OrderStatus.APPROVED ? 'Orçamento Aprovado' : 'Orçamento Pendente'}</p>
                </div>
                <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <p className="text-[0.75rem] text-blue-600 dark:text-blue-400 font-medium">Gerencie na aba Orçamentos</p>
                  <ChevronRight className="w-5 h-5 text-slate-300 dark:text-slate-600" />
                </div>
              </div>
            </div>
          ))}
          {filteredOrders.length === 0 && (
            <div className="p-20 text-center space-y-4">
              <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto">
                <Search className="w-8 h-8 text-slate-200" />
              </div>
              <p className="text-slate-400 font-medium">Nenhum orçamento encontrado com esses critérios.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default BudgetSearch;
