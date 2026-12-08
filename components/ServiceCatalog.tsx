
import React, { useState } from 'react';
import { Plus, Search, Trash2, Pencil, Briefcase, DollarSign, Tag, X, Scale, Database, Calculator, Upload, Filter, List } from 'lucide-react';
import { CatalogService, CompanyProfile, UserAccount } from '../types';
import { useNotify } from './ToastProvider';
import { useConfirm } from './ConfirmProvider';
import { checkDuplicateService } from '../services/validation';
import { db } from '../services/db';
import SinapiImporterInsumos from './sinapi/SinapiImporterInsumos';
import SinapiImporterComposicoes from './sinapi/SinapiImporterComposicoes';
import SinapiImporterAnalitico from './sinapi/SinapiImporterAnalitico';
import SinapiSearchAnalitico from './sinapi/SinapiSearchAnalitico';
import BdiCalculator from './BdiCalculator';
import { AnaliticoResult } from '../services/sinapiAnalitico';

interface Props {
  services: CatalogService[];
  setServices: React.Dispatch<React.SetStateAction<CatalogService[]>>;
  company: CompanyProfile;
  defaultOpenForm?: boolean;
  onSuccess?: (service: CatalogService) => void;
  currentUser: UserAccount;
}

const ServiceCatalog: React.FC<Props> = ({ services, setServices, company, currentUser, defaultOpenForm = false, onSuccess }) => {
  const isAdmin = currentUser?.role === 'admin';
  const [showForm, setShowForm] = useState(defaultOpenForm);
  const [activeTab, setActiveTab] = useState<'catalog' | 'sinapi' | 'bdi'>('catalog');
  const [sinapiView, setSinapiView] = useState<'search' | 'import'>('search');
  const [searchTerm, setSearchTerm] = useState('');
  const [editingService, setEditingService] = useState<CatalogService | null>(null);
  const { notify } = useNotify();
  const confirm = useConfirm();

  const [formData, setFormData] = useState<Partial<CatalogService>>({
    name: '',
    description: '',
    basePrice: 0,
    unit: 'un',
    category: 'Geral'
  });



  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingService && !isAdmin) {
      notify("Você não tem permissão para editar itens de catálogo.", "error");
      return;
    }
    if (!formData.name || formData.basePrice === undefined) return;

    const duplicate = checkDuplicateService(formData.name || '', services, editingService?.id);
    if (duplicate) {
      notify(`Já existe um serviço cadastrado com este nome: "${duplicate.name}"`, "error");
      return;
    }

    let serviceResult: CatalogService;
    let newList: CatalogService[];

    if (editingService) {
      serviceResult = { ...editingService, ...formData as CatalogService };
      newList = services.map(s => s.id === editingService.id ? serviceResult : s);
    } else {
      serviceResult = {
        id: db.generateId('SER'),
        name: formData.name || '',
        description: formData.description || '',
        basePrice: formData.basePrice || 0,
        unit: formData.unit || 'un',
        category: formData.category || 'Geral',
      };
      newList = [serviceResult, ...services];
    }

    setServices(newList);
    const result = await db.save('serviflow_catalog', newList, serviceResult);

    if (result?.success) {
      notify(editingService ? "Serviço atualizado!" : "Serviço adicionado!");
      if (onSuccess) onSuccess(serviceResult);
      setShowForm(false);
      setEditingService(null);
      setFormData({ name: '', description: '', basePrice: 0, unit: 'un', category: 'Geral' });
    } else {
      notify("Erro ao salvar.", "error");
    }
  };

  const handleSinapiCopy = (result: AnaliticoResult) => {
    setFormData({
      name: result.composicao?.descricao || (result.itens.length > 0 ? result.itens[0].descricao_item : ''),
      description: `Ref. SINAPI (BOM Calc): ${result.composicao?.codigo || 'N/A'}. Custo Analítico Base: R$ ${(result.total || 0).toFixed(2)}`,
      basePrice: result.total,
      unit: result.composicao?.unidade || 'un',
      category: 'SINAPI (Analítico)'
    });
    setActiveTab('catalog');
    setShowForm(true);
    notify("Composição analítica copiada para o catálogo!");
  };

  const filtered = services.filter(s => s.name.toLowerCase().includes(searchTerm.toLowerCase()));

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Header with Navigation */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div>
          <h2 className="text-3xl font-semibold text-slate-900 dark:text-white tracking-tighter uppercase">Gestão de Custos</h2>
          <p className="text-slate-500 dark:text-slate-400 text-sm font-medium">Catálogo próprio e Referências Analíticas SINAPI.</p>
        </div>

        <div className="flex bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl shadow-inner">
          <TabButton
            active={activeTab === 'catalog'}
            onClick={() => setActiveTab('catalog')}
            icon={<Briefcase className="w-4 h-4" />}
            label="Meu Catálogo"
          />
          <TabButton
            active={activeTab === 'sinapi'}
            onClick={() => setActiveTab('sinapi')}
            icon={<Database className="w-4 h-4" />}
            label="SINAPI Analítico"
          />
          <TabButton
            active={activeTab === 'bdi'}
            onClick={() => setActiveTab('bdi')}
            icon={<Calculator className="w-4 h-4" />}
            label="Cálculo BDI"
          />
        </div>
      </div>

      {activeTab === 'catalog' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center bg-white dark:bg-slate-900/50 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-4 top-3 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar em serviços..."
                className="w-full pl-11 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 outline-none focus:ring-2 focus:ring-indigo-500"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
              />
            </div>
            {!isAdmin && (
              <p className="text-[0.75rem] font-semibold text-indigo-500 uppercase tracking-widest bg-indigo-50 dark:bg-indigo-900/20 px-3 py-1.5 rounded-lg border border-indigo-100 dark:border-indigo-800">
                Somente Leitura: Administrativo necessário para editar ou excluir
              </p>
            )}
            <button
              onClick={() => {
                setEditingService(null);
                setFormData({ name: '', description: '', basePrice: 0, unit: 'un', category: 'Geral' });
                setShowForm(true);
              }}
              className="bg-indigo-600 text-white px-5 py-2.5 rounded-xl flex items-center gap-2 hover:bg-indigo-700 transition-all shadow-md shadow-indigo-950/20 font-medium text-sm"
            >
              <Plus className="w-4 h-4" /> Novo Item
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900/50 rounded-[2rem] border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-50/50 dark:bg-slate-800/30 border-b border-slate-100 dark:border-slate-800">
                  <th className="px-8 py-5 text-[0.75rem] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-widest pl-10">Descrição</th>
                  <th className="px-8 py-5 text-[0.75rem] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-widest text-center">Und</th>
                  <th className="px-8 py-5 text-[0.75rem] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Categoria</th>
                  <th className="px-8 py-5 text-[0.75rem] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Preço Base</th>
                  <th className="px-8 py-5 text-[0.75rem] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-widest text-right pr-10">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                {filtered.map(service => (
                  <tr key={service.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors group">
                    <td className="px-8 py-5 pl-10">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 uppercase tracking-tight">{service.name}</p>
                      <p className="text-[0.75rem] text-slate-400 dark:text-slate-500 font-medium line-clamp-1">{service.description || 'Sem descrição.'}</p>
                    </td>
                    <td className="px-8 py-5 text-center text-[0.75rem] font-semibold text-slate-400 dark:text-slate-500 uppercase">{service.unit}</td>
                    <td className="px-8 py-5">
                      <span className={`px-2 py-0.5 rounded text-[0.6875rem] font-semibold tracking-widest uppercase ${service.category.includes('SINAPI') ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                        }`}>
                        {service.category}
                      </span>
                    </td>
                    <td className="px-8 py-5 text-sm font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      R$ {service.basePrice.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-8 py-5 pr-10 text-right">
                      {isAdmin ? (
                        <div className="flex justify-end gap-2">
                          <button onClick={() => { setEditingService(service); setFormData(service); setShowForm(true); }} className="p-2 text-slate-400 hover:text-indigo-600 transition-colors"><Pencil className="w-4 h-4" /></button>
                          <button onClick={async () => {
                            if (await confirm("Excluir item do catálogo?")) {
                              setServices(services.filter(s => s.id !== service.id));
                              await db.remove('serviflow_catalog', service.id);
                              notify("Item removido.");
                            }
                          }} className="p-2 text-slate-400 hover:text-rose-500 transition-colors"><Trash2 className="w-4 h-4" /></button>
                        </div>
                      ) : (
                        <span className="text-[0.75rem] font-semibold text-slate-400 uppercase">Privado</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'sinapi' && (
        <div className="space-y-6">
          <div className="flex justify-center mb-4">
            <div className="flex bg-white dark:bg-slate-800 p-1 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
              <button
                onClick={() => setSinapiView('search')}
                className={`px-8 py-2 rounded-xl text-[0.75rem] font-semibold uppercase tracking-widest transition-all ${sinapiView === 'search' ? 'bg-indigo-600 text-white shadow-md shadow-indigo-950/30' : 'text-slate-400'
                  }`}
              >
                Consultar Analítico
              </button>
              {isAdmin && (
                <button
                  onClick={() => setSinapiView('import')}
                  className={`px-8 py-2 rounded-xl text-[0.75rem] font-semibold uppercase tracking-widest transition-all ${sinapiView === 'import' ? 'bg-indigo-600 text-white shadow-md shadow-indigo-950/30' : 'text-slate-400'
                    }`}
                >
                  Gerenciar Tabelas
                </button>
              )}
            </div>
          </div>

          {sinapiView === 'search' ? (
            <SinapiSearchAnalitico onCopyComposition={handleSinapiCopy} />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-in fade-in duration-300">
              <SinapiImporterInsumos />
              <SinapiImporterComposicoes />
              <SinapiImporterAnalitico />
            </div>
          )}
        </div>
      )}

      {activeTab === 'bdi' && (
        <div className="max-w-4xl mx-auto py-8">
          <BdiCalculator onSave={(config) => notify(`BDI de ${config.total}% calculado para referência.`)} />
        </div>
      )}

      {/* Item Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSubmit} className="bg-white dark:bg-slate-900 rounded-[2.5rem] p-10 w-full max-w-xl shadow-2xl border border-white/5 animate-in zoom-in-95 duration-300">
            <div className="flex items-center justify-between mb-8">
              <h3 className="text-2xl font-semibold text-slate-900 dark:text-white uppercase tracking-tighter">
                {editingService ? 'Editar Item' : 'Novo Item de Catálogo'}
              </h3>
              <button type="button" onClick={() => { setShowForm(false); setEditingService(null); }} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                <X className="w-6 h-6 text-slate-400" />
              </button>
            </div>

            <div className="space-y-6">
              <div>
                <label className="block text-[0.75rem] font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-widest mb-2 ml-1">Descrição do Serviço/Material</label>
                <input
                  type="text"
                  className={`w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 text-sm font-medium text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 outline-none transition-all ${editingService && !isAdmin ? 'opacity-70' : ''}`}
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Ex: Alvenaria de tijolo, Pintura..."
                  disabled={editingService && !isAdmin}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[0.75rem] font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-widest mb-2 ml-1">Preço/Custo Base (R$)</label>
                  <input
                    type="number"
                    step="0.0001"
                    className={`w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 text-sm font-medium text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 outline-none ${editingService && !isAdmin ? 'opacity-70' : ''}`}
                    value={formData.basePrice}
                    onChange={e => setFormData({ ...formData, basePrice: Number(e.target.value) })}
                    disabled={editingService && !isAdmin}
                    required
                  />
                </div>
                <div>
                  <label className="block text-[0.75rem] font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-widest mb-2 ml-1">Medida</label>
                  <input
                    type="text"
                    className={`w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 text-sm font-medium text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 outline-none uppercase ${editingService && !isAdmin ? 'opacity-70' : ''}`}
                    value={formData.unit}
                    onChange={e => setFormData({ ...formData, unit: e.target.value })}
                    placeholder="UND, M2, M3..."
                    disabled={editingService && !isAdmin}
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-[0.75rem] font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-widest mb-2 ml-1">Notas Adicionais / Referência</label>
                <textarea
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 text-sm font-medium text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 outline-none h-24 resize-none"
                  value={formData.description}
                  onChange={e => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Detalhes técnicos, referências..."
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 mt-10">
              <div className="flex-1">
                {(editingService && !isAdmin) && (
                  <p className="text-[0.75rem] font-semibold text-rose-500 uppercase tracking-widest bg-rose-50 px-4 py-2 rounded-lg border border-rose-100 w-fit">
                    Apenas Consulta
                  </p>
                )}
              </div>
              <div className="flex gap-4">
                <button
                  type="button"
                  onClick={() => { setShowForm(false); setEditingService(null); }}
                  className="px-6 py-4 rounded-2xl font-semibold uppercase text-xs text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
                >
                  { (editingService && !isAdmin) ? 'Fechar' : 'Descartar' }
                </button>
                { (isAdmin || !editingService) && (
                  <button type="submit" className="bg-indigo-600 text-white px-6 py-4 rounded-2xl font-semibold uppercase tracking-widest text-xs hover:bg-indigo-700 transition-all shadow-md shadow-indigo-950/20">
                    {editingService ? 'Salvar Mudanças' : 'Confirmar e Adicionar'}
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

interface TabButtonProps {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}

const TabButton: React.FC<TabButtonProps> = ({ active, onClick, icon, label }) => (
  <button
    onClick={onClick}
    className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-[0.75rem] font-semibold uppercase tracking-widest transition-all ${active ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-sm' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
      }`}
  >
    {icon} {label}
  </button>
);

export default ServiceCatalog;
