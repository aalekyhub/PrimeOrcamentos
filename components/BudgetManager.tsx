import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  Plus,
  Search,
  X,
  Trash2,
  UserPlus,
  Package,
  FileText,
  Database,
  ChevronUp,
  ChevronDown,
  GripVertical,
  ScrollText,
  FileUp,
  Tag
} from 'lucide-react';
import { ServiceOrder, OrderStatus, Customer, ServiceItem, CatalogService, CompanyProfile, DescriptionBlock, UserAccount } from '../types';
import { useNotify } from './ToastProvider';
import { useConfirm } from './ConfirmProvider';
import CustomerManager from './CustomerManager';
import ServiceCatalog from './ServiceCatalog';
import { db } from '../services/db';
import BudgetList from './budget/BudgetList';
import BudgetDescriptionEditor from './budget/BudgetDescriptionEditor';
import BudgetSummarySidebar from './budget/BudgetSummarySidebar';
import ReportPreview from './ReportPreview';
import { isPdfFolderAvailable } from '../services/pdfFolder';
import BillingModal from './budget/BillingModal';
import ImportPdfModal, { PdfImportResult } from './budget/ImportPdfModal';
import ClientPricesModal from './budget/ClientPricesModal';
import { getTodayIsoDate, addDaysToDate } from '../services/dateService';
import { generateBudgetReportHtml } from '../services/budgetPdfService';
import { getContractHtml, getMaintenanceContractHtml } from '../services/contractPdfService';
import { roundMoney, toNumber } from '../services/formatUtils';
import { buildPaymentText, refreshPaymentText, buildMeasurementText, parseMeasurementPlan, DEFAULT_MEASUREMENT_PLAN, MeasurementPlan } from '../services/paymentTerms';
import { financeUtils } from '../services/financeUtils';
import { buildPriceBook, findPrice, formatPriceDate, buildPriceUpdates, clientPriceId, normalizeDescription, ClientPrice, CLIENT_PRICES_KEY } from '../services/clientPrices';
import { formatMoney } from '../services/formatUtils';
// DocumentPreview and BudgetDocument are replaced by the unified system

interface Props {
  orders: ServiceOrder[];
  setOrders: React.Dispatch<React.SetStateAction<ServiceOrder[]>>;
  customers: Customer[];
  setCustomers: React.Dispatch<React.SetStateAction<Customer[]>>;
  catalogServices: CatalogService[];
  setCatalogServices: React.Dispatch<React.SetStateAction<CatalogService[]>>;
  company: CompanyProfile;
  prefilledData: any;
  onPrefilledDataConsumed: () => void;
  currentUser: UserAccount;
}

const DEFAULT_PAYMENT_TERMS = '50% à vista, 25% com 30 dias, 25% restante na conclusão';
const DEFAULT_DELIVERY_TIME = '15 dias úteis';

const getFutureIsoDate = (days: number) => addDaysToDate(days);
const safeNumber = (value: string | number | null | undefined) => {
  return toNumber(value);
};

const BudgetManager: React.FC<Props> = ({
  orders,
  setOrders,
  customers,
  setCustomers,
  catalogServices,
  setCatalogServices,
  company,
  prefilledData,
  onPrefilledDataConsumed,
  currentUser,
  accountEntries,
  setAccountEntries
}) => {
  const isAdmin = currentUser?.role === 'admin';
  const [showForm, setShowForm] = useState(false);
  const [billingOrder, setBillingOrder] = useState<ServiceOrder | null>(null);
  const [showFullClientForm, setShowFullClientForm] = useState(false);
  const [showFullServiceForm, setShowFullServiceForm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [editingBudgetId, setEditingBudgetId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [previewBudget, setPreviewBudget] = useState<ServiceOrder | null>(null);
  const [previewContract, setPreviewContract] = useState<ServiceOrder | null>(null);
  const [previewMaintenanceContract, setPreviewMaintenanceContract] = useState<ServiceOrder | null>(null);
  const { notify } = useNotify();
  const confirm = useConfirm();

  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [proposalTitle, setProposalTitle] = useState('');
  const [paymentTerms, setPaymentTerms] = useState(DEFAULT_PAYMENT_TERMS);
  const [paymentEntryPercent, setPaymentEntryPercent] = useState<number>(30);
  const [deliveryTime, setDeliveryTime] = useState(DEFAULT_DELIVERY_TIME);
  const [items, setItems] = useState<ServiceItem[]>([]);
  const [descriptionBlocks, setDescriptionBlocks] = useState<DescriptionBlock[]>([]);

  const [currentDesc, setCurrentDesc] = useState('');
  const [currentUnit, setCurrentUnit] = useState('un');
  const [currentQty, setCurrentQty] = useState(1);
  const [currentPrice, setCurrentPrice] = useState(0);

  const [taxRate, setTaxRate] = useState<string | number>(0);
  const [bdiRate, setBdiRate] = useState<string | number>(0);
  const [inssRate, setInssRate] = useState<string | number>(0);
  const [discount, setDiscount] = useState<string | number>(0);
  const [discountType, setDiscountType] = useState<'PERCENT' | 'VALUE'>('PERCENT');
  const [showImportModal, setShowImportModal] = useState(false);
  const [showPdfImport, setShowPdfImport] = useState(false);
  const [showClientPrices, setShowClientPrices] = useState(false);
  const [clientPrices, setClientPrices] = useState<ClientPrice[]>(() => db.load(CLIENT_PRICES_KEY, []));
  const [applyingPrices, setApplyingPrices] = useState(false);
  const [autoSavePdf, setAutoSavePdf] = useState<ServiceOrder | null>(null);
  // Download de vários orçamentos: um por vez na pasta, ou todos num documento só.
  const [batch, setBatch] = useState<{ list: ServiceOrder[]; index: number; saved: number; errors: string[] } | null>(null);
  const [combinedBudgets, setCombinedBudgets] = useState<ServiceOrder[] | null>(null);
  const [importSearch, setImportSearch] = useState('');
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedCatalogId, setSelectedCatalogId] = useState('');

  const [draggedItemIndex, setDraggedItemIndex] = useState<number | null>(null);
  const [dragOverItemIndex, setDragOverItemIndex] = useState<number | null>(null);

  const resetForm = useCallback(() => {
    setEditingBudgetId(null);
    setSelectedCustomerId('');
    setProposalTitle('');
    setPaymentTerms(DEFAULT_PAYMENT_TERMS);
    setPaymentEntryPercent(30);
    setDeliveryTime(DEFAULT_DELIVERY_TIME);
    setItems([]);
    setDescriptionBlocks([]);
    setCurrentDesc('');
    setCurrentUnit('un');
    setCurrentQty(1);
    setCurrentPrice(0);
    setTaxRate(0);
    setBdiRate(0);
    setInssRate(0);
    setDiscount(0);
    setDiscountType('PERCENT');
    setSelectedCatalogId('');
  }, []);

  const budgets = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();

    return orders.filter(o => {
      const validStatus = o.status === OrderStatus.PENDING || o.status === OrderStatus.APPROVED;
      if (!validStatus) return false;
      if (!term) return true;

      return (
        o.customerName.toLowerCase().includes(term) ||
        o.id.toLowerCase().includes(term) ||
        (o.description || '').toLowerCase().includes(term)
      );
    });
  }, [orders, searchTerm]);

  useEffect(() => {
    if (!prefilledData) return;

    resetForm();

    const { plan, services, totalMaterial, totalLabor, totalIndirect } = prefilledData;

    setSelectedCustomerId(plan?.client_id || '');
    setProposalTitle(plan?.name || '');

    if (typeof prefilledData.bdiRate === 'number') setBdiRate(prefilledData.bdiRate);
    if (typeof prefilledData.taxRate === 'number') setTaxRate(prefilledData.taxRate);
    if (typeof prefilledData.inssRate === 'number') setInssRate(prefilledData.inssRate);

    const newItems: ServiceItem[] = [];

    if (Array.isArray(services) && services.length > 0) {
      services.forEach((s: any) => {
        newItems.push({
          id: db.generateId('ITEM'),
          description: s.description,
          quantity: safeNumber(s.quantity) || 1,
          unitPrice: roundMoney(safeNumber(s.unit_labor_cost) + safeNumber(s.unit_material_cost)),
          unit: s.unit || 'un',
          type: 'Serviço'
        });
      });
    }

    if (safeNumber(totalMaterial) > 0) {
      newItems.push({
        id: db.generateId('ITEM'),
        description: 'TOTAL DE MATERIAIS E INSUMOS (PREVISTO)',
        quantity: 1,
        unitPrice: roundMoney(safeNumber(totalMaterial)),
        unit: 'un',
        type: 'Material'
      });
    }

    if (safeNumber(totalLabor) > 0) {
      newItems.push({
        id: db.generateId('ITEM'),
        description: 'TOTAL DE MÃO DE OBRA (PREVISTO)',
        quantity: 1,
        unitPrice: roundMoney(safeNumber(totalLabor)),
        unit: 'un',
        type: 'Serviço'
      });
    }

    if (safeNumber(totalIndirect) > 0) {
      newItems.push({
        id: db.generateId('ITEM'),
        description: 'CUSTOS INDIRETOS E OPERACIONAIS (PREVISTO)',
        quantity: 1,
        unitPrice: roundMoney(safeNumber(totalIndirect)),
        unit: 'un',
        type: 'Serviço'
      });
    }

    setItems(newItems);
    setShowForm(true);
    setEditingBudgetId(null);
    onPrefilledDataConsumed();
    notify('Dados do planejamento importados com sucesso!');
  }, [prefilledData, onPrefilledDataConsumed, notify, resetForm]);

  // A tabela de preços dos clientes chega da nuvem na sincronização.
  useEffect(() => {
    const reload = () => setClientPrices(db.load(CLIENT_PRICES_KEY, []));
    window.addEventListener('db-sync-complete', reload);
    return () => window.removeEventListener('db-sync-complete', reload);
  }, []);

  // Tabela do cliente (editável) por cima dos valores já cobrados em orçamentos pendentes e aprovados
  // (o orçamento aberto não conta no histórico).
  const priceBook = useMemo(
    () => (selectedCustomerId ? buildPriceBook(orders, selectedCustomerId, editingBudgetId ? [editingBudgetId] : [], clientPrices) : null),
    [orders, selectedCustomerId, editingBudgetId, clientPrices]
  );

  // Orçamentos pendentes do cliente com preço diferente da tabela. O que está aberto no formulário
  // fica de fora: seus itens são atualizados na própria tela, para não sobrescrever ao salvar.
  const priceUpdates = useMemo(
    () => (selectedCustomerId ? buildPriceUpdates(orders, selectedCustomerId, clientPrices, editingBudgetId ? [editingBudgetId] : []) : []),
    [orders, selectedCustomerId, clientPrices, editingBudgetId]
  );

  const subtotal = useMemo(() => {
    const res = items.reduce((acc, i) => acc + safeNumber(i.unitPrice) * safeNumber(i.quantity), 0);
    return roundMoney(res);
  }, [items]);

  // Total com BDI e impostos, antes do desconto
  const grossTotal = useMemo(() => {
    const res = financeUtils.calculateGrossTotal(subtotal, safeNumber(bdiRate), safeNumber(taxRate), safeNumber(inssRate));
    return roundMoney(res);
  }, [subtotal, taxRate, bdiRate, inssRate]);

  const discountAmount = financeUtils.calculateDiscount(grossTotal, safeNumber(discount), discountType);
  const totalAmount = roundMoney(grossTotal - discountAmount);

  // Condição de pagamento gerada pelo sistema acompanha o total: se os valores mudarem
  // depois, o texto é recalculado (texto escrito à mão não é alterado).
  useEffect(() => {
    const updated = refreshPaymentText(paymentTerms, totalAmount, paymentEntryPercent);
    if (updated) setPaymentTerms(updated);
  }, [totalAmount, paymentTerms, paymentEntryPercent]);

  const buildBudgetFromForm = useCallback((): ServiceOrder | null => {
    const customer = customers.find(c => c.id === selectedCustomerId);
    if (!customer) return null;

    const existingBudget = editingBudgetId ? orders.find(o => o.id === editingBudgetId) : null;
    const validityDays = company.defaultProposalValidity || 15;

    return {
      id: editingBudgetId || db.generateId('ORC'),
      customerId: customer.id,
      customerName: customer.name,
      customerEmail: customer.email,
      description: (proposalTitle || 'REFORMA DE PINTURA').toUpperCase(),
      status: existingBudget?.status || OrderStatus.PENDING,
      items,
      descriptionBlocks,
      totalAmount,
      paymentTerms,
      deliveryTime,
      paymentEntryPercent,
      taxRate: safeNumber(taxRate),
      bdiRate: safeNumber(bdiRate),
      inssRate: safeNumber(inssRate),
      discount: Math.max(0, safeNumber(discount)),
      discountType,
      createdAt: existingBudget?.createdAt || getTodayIsoDate(),
      dueDate: existingBudget?.dueDate || getFutureIsoDate(validityDays)
    };
  }, [
    customers,
    selectedCustomerId,
    editingBudgetId,
    orders,
    company.defaultProposalValidity,
    proposalTitle,
    items,
    descriptionBlocks,
    totalAmount,
    paymentTerms,
    deliveryTime,
    paymentEntryPercent,
    taxRate,
    bdiRate,
    inssRate,
    discount,
    discountType
  ]);

  // Acrescenta ao orçamento o que foi conferido na importação do PDF; nada do que já existe é apagado.
  const handlePdfImport = useCallback((result: PdfImportResult) => {
    const stamp = Date.now();
    setItems(prev => [
      ...prev,
      ...result.items.map((item, index): ServiceItem => ({
        id: `ITEM-${stamp}-${index}`,
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice || 0,
        unit: item.unit,
        type: 'Serviço'
      }))
    ]);

    if (result.descriptionHtml) {
      const block: DescriptionBlock = { id: `BLK-${stamp}`, type: 'text', content: result.descriptionHtml };
      setDescriptionBlocks(prev => {
        const onlyEmptyText = prev.every(b => b.type === 'text' && !b.content.replace(/<[^>]*>/g, '').trim());
        return onlyEmptyText ? [block] : [...prev, block];
      });
    }

    if (result.title) setProposalTitle(prev => (prev.trim() ? prev : result.title));

    setShowPdfImport(false);
    const priced = result.items.filter(item => item.unitPrice > 0).length;
    notify(`${result.items.length} ${result.items.length === 1 ? 'item importado' : 'itens importados'}. ${priced > 0 ? `${priced} com valor do histórico do cliente; confira e preencha os demais.` : 'Agora preencha os preços.'}`);
  }, [notify]);

  const handleAddItem = useCallback(() => {
    if (!currentDesc.trim()) {
      notify('Informe a descrição do item.', 'error');
      return;
    }

    if (currentQty <= 0) {
      notify('A quantidade deve ser maior que zero.', 'error');
      return;
    }

    if (currentPrice <= 0) {
      notify('O preço deve ser maior que zero.', 'error');
      return;
    }

    const newItem: ServiceItem = {
      id: db.generateId('ITEM'),
      description: currentDesc.trim(),
      quantity: currentQty,
      unitPrice: roundMoney(currentPrice),
      unit: currentUnit || 'un',
      type: 'Serviço'
    };

    console.log('[BudgetManager] Adding item:', newItem);
    setItems(prev => [...prev, newItem]);
    setCurrentDesc('');
    setCurrentPrice(0);
    setCurrentQty(1);
    setCurrentUnit('un');
    setSelectedCatalogId('');
  }, [currentDesc, currentPrice, currentQty, currentUnit, notify]);

  const updateItem = useCallback((id: string, field: keyof ServiceItem | 'delete', value: any) => {
    if (field === 'delete') {
      setItems(prev => prev.filter(item => item.id !== id));
      return;
    }
    const finalValue = field === 'unitPrice' ? roundMoney(toNumber(value)) : value;
    setItems(prev => prev.map(item => (item.id === id ? { ...item, [field]: finalValue } : item)));
  }, []);

  const updateItemTotal = useCallback((id: string, total: number) => {
    setItems(prev =>
      prev.map(item => {
        if (item.id !== id) return item;

        const quantity = safeNumber(item.quantity);
        if (quantity <= 0) return item;

        return { ...item, unitPrice: roundMoney(total / quantity) };
      })
    );
  }, []);

  const moveItem = useCallback((index: number, direction: 'up' | 'down') => {
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= items.length) return;

    const newItems = [...items];
    [newItems[index], newItems[newIndex]] = [newItems[newIndex], newItems[index]];
    setItems(newItems);
  }, [items]);

  // Rola a lista de itens automaticamente quando o item arrastado chega perto
  // da borda de cima/baixo — sem isso não dá para levar o último item ao topo.
  const itemsListRef = useRef<HTMLDivElement | null>(null);
  const autoScrollWhileDragging = useCallback((e: React.DragEvent) => {
    const el = itemsListRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const edge = 48;
    const speed = 14;
    if (e.clientY < rect.top + edge) el.scrollTop -= speed;
    else if (e.clientY > rect.bottom - edge) el.scrollTop += speed;
  }, []);

  const reorderItems = useCallback((fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;

    setItems(prev => {
      const updated = [...prev];
      const [moved] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, moved);
      return updated;
    });
  }, []);

  const handlePreviewBudget = useCallback((budget: ServiceOrder) => {
    setPreviewBudget(budget);
  }, []);

  const handleSave = useCallback(async () => {
    if (editingBudgetId && !isAdmin) {
      notify("Você não tem permissão para alterar orçamentos salvos.", "error");
      return;
    }
    if (isSaving) return;

    if (safeNumber(taxRate) + safeNumber(inssRate) >= 100) {
      notify('A soma de Impostos + INSS não pode ser maior ou igual a 100%.', 'error');
      return;
    }

    const customer = customers.find(c => c.id === selectedCustomerId);
    if (!customer) {
      notify('Selecione um cliente', 'error');
      return;
    }

    if (items.length === 0) {
      notify('Adicione itens ao orçamento', 'error');
      return;
    }

    const data = buildBudgetFromForm();
    if (!data) {
      notify('Não foi possível montar o orçamento.', 'error');
      return;
    }

    if (editingBudgetId && !isAdmin) {
      notify('Somente administradores podem salvar alterações em orçamentos existentes.', 'error');
      return;
    }
    
    // Stabilize ID for new budgets
    if (!editingBudgetId) {
      setEditingBudgetId(data.id);
    }

    const newList = editingBudgetId ? orders.map(o => (o.id === editingBudgetId ? data : o)) : [data, ...orders];
    setOrders(newList);

    setIsSaving(true);
    try {
      const result = await db.save('serviflow_orders', newList, data);
      if (result?.success) {
        notify('Orçamento salvo e sincronizado!');
        setAutoSavePdf(data); // PDF na pasta Orçamentos (só se o programa Prime Salvar PDF estiver rodando)
      } else if ((result as any)?.error === 'quota_exceeded') {
        notify('ERRO DE ARMAZENAMENTO: limite excedido.', 'error');
      } else {
        notify(`Salvo localmente. Erro de sync: ${((result as any)?.error)?.message || JSON.stringify((result as any)?.error)}`, 'warning');
      }
    } catch (err) {
      notify(`Falha ao salvar o orçamento: ${(err as any)?.message || 'erro desconhecido'}. Os dados podem não ter sido sincronizados.`, 'error');
    } finally {
      setIsSaving(false);
    }
  }, [
    isSaving,
    taxRate,
    customers,
    selectedCustomerId,
    items.length,
    buildBudgetFromForm,
    editingBudgetId,
    orders,
    setOrders,
    setEditingBudgetId,
    notify
  ], [isSaving, taxRate, customers, selectedCustomerId, items.length, buildBudgetFromForm, editingBudgetId, orders, setOrders, setEditingBudgetId, notify]);



  const handlePreviewDraft = useCallback(() => {
    const budget = buildBudgetFromForm();
    if (!budget) {
      notify('Preencha os dados (cliente e itens) para visualizar o rascunho.', 'error');
      return;
    }
    setPreviewBudget(budget);
  }, [buildBudgetFromForm, notify]);

  const handleGenerateContractDraft = useCallback(() => {
    const budget = buildBudgetFromForm();
    if (!budget) {
      notify('Preencha os dados (cliente e itens) para gerar o contrato.', 'error');
      return;
    }
    setPreviewContract(budget);
  }, [buildBudgetFromForm, notify]);

  const handleGenerateMaintenanceContractDraft = useCallback(() => {
    const budget = buildBudgetFromForm();
    if (!budget) {
      notify('Preencha os dados (cliente e itens) para gerar o contrato.', 'error');
      return;
    }
    setPreviewMaintenanceContract(budget);
  }, [buildBudgetFromForm, notify]);

  const loadBudgetToForm = useCallback((budget: ServiceOrder, isClone = false) => {
    setShowImportModal(false);
    resetForm();

    setEditingBudgetId(isClone ? null : budget.id);
    setSelectedCustomerId(budget.customerId);
    setItems(budget.items.map(item => ({ ...item, id: db.generateId('ITEM'), unitPrice: roundMoney(item.unitPrice) })));
    setProposalTitle(isClone ? `${budget.description} (CÓPIA)` : budget.description || '');
    setDescriptionBlocks(
      budget.descriptionBlocks && budget.descriptionBlocks.length > 0
        ? budget.descriptionBlocks.map(block => ({ ...block, id: db.generateId('BLK') }))
        : []
    );

    if (budget.paymentTerms) setPaymentTerms(budget.paymentTerms);
    if (budget.deliveryTime) setDeliveryTime(budget.deliveryTime);
    setPaymentEntryPercent(budget.paymentEntryPercent ?? 30);

    const b: any = budget;
    const t = b.taxRate ?? b.taxrate ?? b.tax_rate ?? 0;
    const d = b.bdiRate ?? b.bdirate ?? b.bdi_rate ?? 0;
    const i = b.inssRate ?? b.inssrate ?? b.inss_rate ?? 0;

    setTaxRate(t);
    setBdiRate(d);
    setInssRate(i);
    setDiscount(budget.discount ?? 0);
    setDiscountType(budget.discountType === 'VALUE' ? 'VALUE' : 'PERCENT');
    setShowForm(true);

    if (isClone) notify('Orçamento clonado! Você está editando uma nova cópia.');
  }, [notify, resetForm]);

  const handleApproveBudget = useCallback(async (budget: ServiceOrder) => {
    if (!isAdmin) {
      notify("Somente administradores podem aprovar orçamentos.", "error");
      return;
    }
    if (!(await confirm('Deseja APROVAR este orçamento? Ele será convertido em Ordem de Serviço.'))) return;

    const updatedBudget = { ...budget, status: OrderStatus.APPROVED };
    const newList = orders.map(o => (o.id === budget.id ? updatedBudget : o));
    setOrders(newList);

    const result = await db.save('serviflow_orders', newList, updatedBudget);
    if (result?.success) {
      notify('Orçamento aprovado com sucesso!');
    } else {
      notify('Aprovado localmente, mas houve falha na sincronização.', 'warning');
    }
  }, [orders, setOrders, notify]);

  // Grava o preço na tabela do cliente. O orçamento que está aberto na tela já muda na hora;
  // os outros pendentes aparecem no aviso da janela para o administrador confirmar a atualização.
  const handleSaveClientPrice = useCallback(async (item: { key: string; description: string; unit: string }, price: number) => {
    if (!isAdmin) {
      notify('Somente administradores podem alterar a tabela de preços do cliente.', 'error');
      return;
    }
    if (!selectedCustomerId) return;

    const row: ClientPrice = {
      id: clientPriceId(selectedCustomerId, item.key),
      customer_id: selectedCustomerId,
      item_key: item.key,
      description: item.description,
      unit: item.unit || 'un',
      price,
      updated_at: new Date().toISOString()
    };
    const next = [...clientPrices.filter(r => r.id !== row.id), row];
    setClientPrices(next);

    const openOrder = editingBudgetId ? orders.find(o => o.id === editingBudgetId) : null;
    if (!openOrder || openOrder.status === OrderStatus.PENDING) {
      setItems(prev => prev.map(i =>
        normalizeDescription(i.description) === item.key && roundMoney(i.unitPrice) !== price ? { ...i, unitPrice: price } : i
      ));
    }

    const result = await db.save(CLIENT_PRICES_KEY, next, row);
    if (result?.success) notify('Preço salvo na tabela do cliente.');
    else notify(`Preço salvo só neste computador. Erro de sync: ${(result as any)?.error || 'desconhecido'}`, 'warning');
  }, [isAdmin, selectedCustomerId, clientPrices, editingBudgetId, orders, notify]);

  const handleRemoveClientPrice = useCallback(async (key: string) => {
    if (!isAdmin || !selectedCustomerId) return;
    if (!(await confirm({
      title: 'Tirar da tabela',
      message: 'Este serviço sai da tabela do cliente e volta a valer o último valor cobrado. Os orçamentos continuam como estão.',
      confirmLabel: 'Tirar da tabela',
      danger: false
    }))) return;

    const id = clientPriceId(selectedCustomerId, key);
    setClientPrices(prev => prev.filter(r => r.id !== id));
    const result = await db.remove(CLIENT_PRICES_KEY, id);
    if (result?.success) notify('Serviço removido da tabela do cliente.');
    else notify('Removido neste computador, mas houve falha na sincronização.', 'warning');
  }, [isAdmin, selectedCustomerId, confirm, notify]);

  // Aplica a tabela do cliente nos orçamentos pendentes (aprovados nunca mudam), depois de confirmar.
  const handleApplyPriceUpdates = useCallback(async () => {
    if (!isAdmin) {
      notify('Somente administradores podem atualizar orçamentos.', 'error');
      return;
    }
    if (priceUpdates.length === 0 || applyingPrices) return;

    const lines = priceUpdates
      .map(u => `${u.order.id}: R$ ${formatMoney(u.totalBefore)} → R$ ${formatMoney(u.totalAfter)}`)
      .join('\n');
    const ok = await confirm({
      title: 'Atualizar orçamentos',
      message: `Os preços da tabela do cliente serão aplicados em ${priceUpdates.length} ${priceUpdates.length === 1 ? 'orçamento pendente' : 'orçamentos pendentes'}, com os totais recalculados:\n\n${lines}\n\nOrçamentos aprovados não mudam.`,
      confirmLabel: 'Atualizar',
      danger: false
    });
    if (!ok) return;

    const byId = new Map(priceUpdates.map(u => [u.order.id, u.updated] as const));
    const newList = orders.map(o => byId.get(o.id) || o);
    setOrders(newList);

    setApplyingPrices(true);
    try {
      const result = await db.save('serviflow_orders', newList, Array.from(byId.values()));
      if (result?.success) notify(`${byId.size} ${byId.size === 1 ? 'orçamento atualizado' : 'orçamentos atualizados'} e sincronizado${byId.size === 1 ? '' : 's'}.`);
      else notify('Atualizado neste computador, mas houve falha na sincronização.', 'warning');
    } catch (err) {
      notify(`Falha ao atualizar os orçamentos: ${(err as any)?.message || 'erro desconhecido'}.`, 'error');
    } finally {
      setApplyingPrices(false);
    }
  }, [isAdmin, priceUpdates, applyingPrices, orders, setOrders, confirm, notify]);

  const handleDeleteBudget = useCallback(async (budget: ServiceOrder) => {
    if (!isAdmin) {
      notify("Somente administradores podem excluir orçamentos.", "error");
      return;
    }
    if (!(await confirm('Deseja excluir este orçamento? Esta ação também removerá os dados da nuvem.'))) return;

    const idToDelete = budget.id;
    setOrders(prev => prev.filter(o => o.id !== idToDelete));

    const result = await db.remove('serviflow_orders', idToDelete);
    if (result?.success) {
      notify('Orçamento removido da nuvem com sucesso.');
    } else {
      notify('Removido localmente, mas houve erro ao sincronizar.', 'error');
    }
  }, [setOrders, notify]);

  const handleNewBudget = useCallback(() => {
    resetForm();
    setShowForm(true);
  }, [resetForm]);

  const budgetHtml = useCallback(
    (budget: ServiceOrder) => generateBudgetReportHtml(budget, company, customers.find(c => c.id === budget.customerId)?.document),
    [company, customers]
  );
  const budgetFileName = (budget: ServiceOrder) => `${budget.customerName || 'CLIENTE'} - ${budget.id} - ${budget.description}`;

  // Com o programa Prime Salvar PDF, grava um arquivo por orçamento na pasta. Sem ele (outro
  // computador, celular), abre um documento único para salvar pela janela de impressão.
  const handleDownloadBudgets = useCallback(async (list: ServiceOrder[]) => {
    if (list.length === 0) return;
    if (await isPdfFolderAvailable()) setBatch({ list, index: 0, saved: 0, errors: [] });
    else setCombinedBudgets(list);
  }, []);

  useEffect(() => {
    if (!batch || batch.index < batch.list.length) return;
    if (batch.errors.length === 0) notify(`${batch.saved} ${batch.saved === 1 ? 'PDF salvo' : 'PDFs salvos'} na pasta Orçamentos.`);
    else notify(`${batch.saved} de ${batch.list.length} PDFs salvos. Falharam: ${batch.errors.join('; ')}`, 'warning');
    setBatch(null);
  }, [batch, notify]);

  const combinedHtml = useMemo(
    () => (combinedBudgets || [])
      .map((budget, index) => (index === 0 ? budgetHtml(budget) : `<div class="force-page-break lote-item">${budgetHtml(budget)}</div>`))
      .join('') + '<style>@media screen { .lote-item { margin-top: 30px; } }</style>',
    [combinedBudgets, budgetHtml]
  );

  const batchBudget = batch && batch.index < batch.list.length ? batch.list[batch.index] : null;

  const handleGenerateContract = (budget: ServiceOrder) => {
    setPreviewContract(budget);
  };

  const handleGenerateMaintenanceContract = (budget: ServiceOrder) => {
    setPreviewMaintenanceContract(budget);
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      {!showForm && (
        <BudgetList
          onDownload={handleDownloadBudgets}
          downloadProgress={batchBudget ? `Salvando PDF ${batch!.index + 1} de ${batch!.list.length}...` : ''}
          orders={budgets}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          onNewBudget={handleNewBudget}
          onApprove={handleApproveBudget}
          onDuplicate={(budget) => loadBudgetToForm(budget, true)}
          onEdit={(budget) => loadBudgetToForm(budget)}
          onPrint={handlePreviewBudget}
          onGenerateContract={handleGenerateContract}
          onGenerateMaintenanceContract={handleGenerateMaintenanceContract}
          onBill={setBillingOrder}
          onDelete={handleDeleteBudget}
          isAdmin={isAdmin}
        />
      )}

      {previewContract && (
        <ReportPreview
          title={`CONTRATO - ${previewContract.id} - ${(previewContract.description || '').toUpperCase()}`}
          htmlContent={getContractHtml(
            previewContract,
            customers.find(c => c.id === previewContract.customerId) || {
              name: previewContract.customerName,
              document: 'N/A',
              address: 'Endereço não informado',
              city: '',
              state: '',
              cep: '',
              number: ''
            },
            company
          )}
          filename={`CONTRATO - ${previewContract.customerName || 'CLIENTE'} - ${previewContract.id} - ${(previewContract.description || '').toUpperCase()}`}
          onClose={() => setPreviewContract(null)}
        />
      )}

      {previewMaintenanceContract && (
        <ReportPreview
          title={`CONTRATO DE MANUTENÇÃO - ${previewMaintenanceContract.id} - ${(previewMaintenanceContract.description || '').toUpperCase()}`}
          htmlContent={getMaintenanceContractHtml(
            previewMaintenanceContract,
            customers.find(c => c.id === previewMaintenanceContract.customerId) || {
              name: previewMaintenanceContract.customerName,
              document: 'N/A',
              address: 'Endereço não informado',
              city: '',
              state: '',
              cep: '',
              number: ''
            },
            company
          )}
          filename={`CONTRATO DE MANUTENÇÃO - ${previewMaintenanceContract.customerName || 'CLIENTE'} - ${previewMaintenanceContract.id} - ${(previewMaintenanceContract.description || '').toUpperCase()}`}
          onClose={() => setPreviewMaintenanceContract(null)}
        />
      )}

      {showForm && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-950 w-full max-w-[1560px] h-[95vh] rounded-[2rem] shadow-[0_0_100px_rgba(0,0,0,0.5)] overflow-hidden flex flex-col animate-in zoom-in-95">
            <div className="px-8 py-4 border-b dark:border-slate-800 flex justify-between items-center bg-white dark:bg-slate-900 shrink-0">
              <div className="flex items-center gap-3">
                <div className="bg-blue-600 p-2 rounded-xl text-white shadow-md shadow-blue-950/20"><FileText className="w-5 h-5" /></div>
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white uppercase tracking-tighter mb-0.5">Elaboração de Orçamento Prime</h3>
                  <p className="text-[11px] text-slate-400 dark:text-slate-500 font-black uppercase tracking-[0.2em]">Configuração de Documento Comercial</p>
                </div>
              </div>
              <div className="flex items-center gap-6">
                {editingBudgetId && (
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-800 text-[12px] font-black uppercase tracking-widest text-slate-400">
                    ID: {editingBudgetId}
                  </div>
                )}
                {selectedCustomerId && (
                  <button onClick={() => setShowClientPrices(true)} className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400 px-4 py-2 rounded-xl text-[12px] font-black uppercase flex items-center gap-2 transition-all" title="Valores já cobrados deste cliente">
                    <Tag className="w-4 h-4" /> Preços do cliente
                  </button>
                )}
                {(!editingBudgetId || isAdmin) && (
                  <button onClick={() => setShowPdfImport(true)} className="bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 px-4 py-2 rounded-xl text-[12px] font-black uppercase flex items-center gap-2 transition-all">
                    <FileUp className="w-4 h-4" /> Importar PDF
                  </button>
                )}
                {!editingBudgetId && (
                  <button onClick={() => setShowImportModal(true)} className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400 px-4 py-2 rounded-xl text-[12px] font-black uppercase flex items-center gap-2 transition-all">
                    <Database className="w-4 h-4" /> Importar de Existente
                  </button>
                )}
                <button onClick={() => setShowForm(false)} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors"><X className="w-6 h-6 text-slate-300 dark:text-slate-600" /></button>
              </div>
            </div>

            <div className="flex-1 flex flex-col lg:flex-row overflow-hidden overflow-y-auto lg:overflow-y-hidden relative">
              <div className="flex-1 lg:overflow-y-auto p-6 bg-[#f8fafc] dark:bg-slate-950 space-y-6 no-scrollbar">
                <div className="bg-white dark:bg-slate-900/50 p-6 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <div className="flex justify-between items-center mb-2">
                        <label className="text-[12px] font-black text-blue-700 dark:text-blue-400 uppercase ml-1">Cliente</label>
                        {(!editingBudgetId || isAdmin) && (
                          <button onClick={() => setShowFullClientForm(true)} className="text-blue-600 dark:text-blue-400 text-[12px] font-black uppercase flex items-center gap-1 hover:underline">
                            <UserPlus className="w-3 h-3" /> Cadastrar Cliente
                          </button>
                        )}
                      </div>
                      <select className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 text-sm font-bold text-slate-900 dark:text-slate-100 outline-none" value={selectedCustomerId} onChange={e => setSelectedCustomerId(e.target.value)} disabled={editingBudgetId !== null && !isAdmin}>
                        <option value="">Selecione o cliente...</option>
                        {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-[12px] font-black text-blue-700 dark:text-blue-400 uppercase mb-2 block ml-1">Título da Proposta</label>
                      <input type="text" placeholder="Ex: Reforma Geral de Ar-Condicionado" className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 text-sm font-bold text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-500" value={proposalTitle} onChange={e => setProposalTitle(e.target.value)} disabled={editingBudgetId !== null && !isAdmin} />
                    </div>
                  </div>
                </div>

                <BudgetDescriptionEditor blocks={descriptionBlocks} setBlocks={setDescriptionBlocks} />

                <div className="bg-white dark:bg-slate-900/50 p-6 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
                  <div className="flex justify-between items-center">
                    <h4 className="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest border-b dark:border-slate-800 pb-2 grow mr-6">ITENS DO ORÇAMENTO</h4>
                    {(!editingBudgetId || isAdmin) && (
                      <button onClick={() => setShowFullServiceForm(true)} className="text-blue-600 dark:text-blue-400 text-[11px] font-black uppercase flex items-center gap-1 hover:underline tracking-widest"><Package className="w-3 h-3" /> CATÁLOGO</button>
                    )}
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-100 dark:border-slate-700 space-y-4">
                    <div>
                      <label className="text-[11px] font-black text-blue-600 dark:text-blue-400 uppercase tracking-widest block mb-1.5">Puxar do Catálogo</label>
                      <select
                        className="w-full bg-white dark:bg-slate-800 border-none rounded-xl p-2.5 text-[12px] font-bold text-slate-500 dark:text-slate-400 outline-none"
                        value={selectedCatalogId}
                        onChange={e => {
                          const id = e.target.value;
                          setSelectedCatalogId(id);
                          const s = catalogServices.find(x => x.id === id);
                          if (s) {
                            setCurrentDesc(s.name);
                            setCurrentPrice(roundMoney(s.basePrice));
                            setCurrentUnit(s.unit || 'un');
                          }
                        }}
                        disabled={editingBudgetId !== null && !isAdmin}
                      >
                        <option value="">Selecione para preencher...</option>
                        {catalogServices.map(s => (
                          <option key={s.id} value={s.id}>
                            {s.name} (R$ {s.basePrice.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-[1fr_64px_64px_96px_56px] gap-2 items-start">
                      <div className="min-w-0">
                        <label className="text-[12px] font-black text-blue-700 dark:text-blue-400 uppercase mb-1.5 h-4 flex items-center ml-1">Descrição</label>
                        <textarea
                          placeholder="Ex: Reforma Geral de Ar-Condicionado"
                          className={`w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl py-2 px-4 text-xs font-bold text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-500 resize-none h-[44px] ${editingBudgetId !== null && !isAdmin ? 'opacity-70' : ''}`}
                          value={currentDesc}
                          onChange={e => setCurrentDesc(e.target.value)}
                          disabled={editingBudgetId !== null && !isAdmin}
                        />
                      </div>
                      <div className="text-center">
                        <label className="text-[12px] font-black text-blue-700 dark:text-blue-400 uppercase mb-1.5 h-4 flex items-center justify-center">Unit</label>
                        <input type="text" className={`w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl h-[44px] text-xs font-black text-center outline-none uppercase text-slate-900 dark:text-slate-100 ${editingBudgetId !== null && !isAdmin ? 'opacity-70' : ''}`} value={currentUnit} onChange={e => setCurrentUnit(e.target.value)} disabled={editingBudgetId !== null && !isAdmin} />
                      </div>
                      <div className="text-center">
                        <label className="text-[12px] font-black text-blue-700 dark:text-blue-400 uppercase mb-1.5 h-4 flex items-center justify-center">Qtd</label>
                        <input type="number" min={1} className={`w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl h-[44px] text-xs font-black text-center outline-none text-slate-900 dark:text-slate-100 ${editingBudgetId !== null && !isAdmin ? 'opacity-70' : ''}`} value={currentQty} onChange={e => setCurrentQty(Math.max(0, toNumber(e.target.value)))} disabled={editingBudgetId !== null && !isAdmin} />
                      </div>
                      <div className="text-center">
                        <label className="text-[12px] font-black text-blue-700 dark:text-blue-400 uppercase mb-1.5 h-4 flex items-center justify-center">Preço</label>
                        <input type="number" min={0} step="0.01" className={`w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl h-[44px] text-xs font-black text-center outline-none text-slate-900 dark:text-slate-100 placeholder:text-slate-500 ${editingBudgetId !== null && !isAdmin ? 'opacity-70' : ''}`} value={currentPrice} onChange={e => { setCurrentPrice(Math.max(0, toNumber(e.target.value))); }} disabled={editingBudgetId !== null && !isAdmin} />
                      </div>
                      <div>
                        <label className="mb-1.5 h-4 block"></label>
                        <button onClick={handleAddItem} className="bg-blue-600 text-white w-full h-[44px] rounded-xl flex items-center justify-center hover:scale-105 transition-all shadow-md shadow-blue-950/30" disabled={editingBudgetId !== null && !isAdmin}><Plus className="w-6 h-6" /></button>
                      </div>
                    </div>

                    <div
                      ref={itemsListRef}
                      onDragOver={(e) => { e.preventDefault(); autoScrollWhileDragging(e); }}
                      className="space-y-1.5 max-h-72 overflow-y-auto"
                    >
                      {items.map((item, index) => (
                        <div
                          key={item.id}
                          onDragEnter={() => setDragOverItemIndex(index)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (draggedItemIndex !== null) reorderItems(draggedItemIndex, index);
                            setDraggedItemIndex(null);
                            setDragOverItemIndex(null);
                          }}
                          onDragEnd={() => {
                            setDraggedItemIndex(null);
                            setDragOverItemIndex(null);
                          }}
                          className={`grid grid-cols-[44px_1fr_64px_64px_96px_100px_32px] items-center p-2 rounded-lg border group gap-2 transition-all ${dragOverItemIndex === index ? 'bg-blue-50 dark:bg-blue-900/20 border-blue-200' : 'bg-white dark:bg-slate-900/50 border-slate-100 dark:border-slate-800 hover:border-blue-200 cursor-default'}`}
                        >
                          <div className="flex items-center justify-center gap-0.5 shrink-0">
                            <div
                              draggable
                              onDragStart={() => {
                                setDraggedItemIndex(index);
                                setDragOverItemIndex(index);
                              }}
                              className="cursor-grab active:cursor-grabbing text-slate-300 dark:text-slate-600 hover:text-slate-500 dark:hover:text-slate-400 flex items-center justify-center"
                              title="Arraste para reordenar"
                            >
                              <GripVertical size={14} />
                            </div>
                            <div className="flex flex-col">
                              <button
                                type="button"
                                onClick={() => moveItem(index, 'up')}
                                disabled={index === 0 || (editingBudgetId !== null && !isAdmin)}
                                className="text-slate-300 hover:text-blue-600 disabled:opacity-30 disabled:hover:text-slate-300 transition-colors"
                                title="Mover para cima"
                              >
                                <ChevronUp size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveItem(index, 'down')}
                                disabled={index === items.length - 1 || (editingBudgetId !== null && !isAdmin)}
                                className="text-slate-300 hover:text-blue-600 disabled:opacity-30 disabled:hover:text-slate-300 transition-colors"
                                title="Mover para baixo"
                              >
                                <ChevronDown size={12} />
                              </button>
                            </div>
                          </div>

                          <div className="min-w-0">
                            <textarea
                              className="w-full bg-transparent text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:bg-slate-50 dark:focus:bg-slate-800/50 rounded px-1 transition-all resize-none break-words leading-[15px] h-[32px] py-0"
                              title={item.description}
                              value={item.description}
                              onChange={e => updateItem(item.id, 'description', e.target.value)}
                              disabled={editingBudgetId !== null && !isAdmin}
                              rows={1}
                            />
                          </div>

                          <div className="text-center">
                            <input type="text" className="w-full bg-slate-50 dark:bg-slate-800 border border-transparent focus:border-slate-200 dark:focus:border-slate-700 rounded h-[32px] text-[12px] font-bold text-center outline-none uppercase text-slate-900 dark:text-slate-100" value={item.unit} onChange={e => updateItem(item.id, 'unit', e.target.value)} />
                          </div>

                          <div className="text-center">
                            <input type="number" min={1} className="w-full bg-slate-50 dark:bg-slate-800 border border-transparent focus:border-slate-200 dark:focus:border-slate-700 rounded h-[32px] text-[12px] font-bold text-center outline-none text-slate-900 dark:text-slate-100" value={item.quantity} onChange={e => updateItem(item.id, 'quantity', Math.max(1, Number(e.target.value)))} />
                          </div>

                          <div className="text-center">
                            <input type="number" min={0} step="0.01" className="w-full bg-slate-50 dark:bg-slate-800 border border-transparent focus:border-slate-200 dark:focus:border-slate-700 rounded h-[32px] text-[12px] font-bold text-center outline-none text-slate-900 dark:text-slate-100" value={item.unitPrice} onChange={e => updateItem(item.id, 'unitPrice', Math.max(0, toNumber(e.target.value)))} />
                            {(() => {
                              const known = findPrice(priceBook, item.description);
                              if (!known || (known.exact && roundMoney(item.unitPrice) === known.item.last.price)) return null;
                              return (
                                <button
                                  type="button"
                                  disabled={editingBudgetId !== null && !isAdmin}
                                  onClick={() => updateItem(item.id, 'unitPrice', known.item.last.price)}
                                  className="mt-0.5 block w-full text-[10px] leading-tight font-medium text-amber-600 hover:underline"
                                  title={`${known.exact ? (known.item.table ? 'Valor da tabela' : 'Último valor') : `Item parecido (${known.item.description})`} neste cliente: R$ ${formatMoney(known.item.last.price)} em ${formatPriceDate(known.item.last.date)} (${known.item.last.orderId}). Clique para usar.`}
                                >
                                  {known.exact ? (known.item.table ? 'tabela' : 'último') : 'parecido'}: {formatMoney(known.item.last.price)}
                                </button>
                              );
                            })()}
                          </div>

                          <div className="text-right">
                            <div className="bg-blue-50/50 dark:bg-blue-900/10 border border-blue-100/50 dark:border-blue-900/20 rounded h-[32px] flex items-center justify-end px-2 text-[12px] font-black text-blue-600 dark:text-blue-400">
                              {Number((safeNumber(item.unitPrice) * safeNumber(item.quantity)).toFixed(2)).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                            </div>
                          </div>

                          <div className="flex justify-center">
                            <button onClick={() => updateItem(item.id, 'delete', true)} className={`transition-colors ${editingBudgetId !== null && !isAdmin ? 'text-slate-100 dark:text-slate-900 cursor-not-allowed' : 'text-slate-300 dark:text-slate-700 hover:text-rose-500'}`} disabled={editingBudgetId !== null && !isAdmin}>
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {items.length > 0 && (
                      <div className="flex justify-end pt-2">
                        <div className="bg-white dark:bg-slate-900 border-2 border-slate-100 dark:border-slate-800 rounded-2xl px-6 py-3 flex items-center gap-4 shadow-sm">
                          <span className="text-[12px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Subtotal dos Itens</span>
                          <span className="text-lg font-black text-slate-900 dark:text-white whitespace-nowrap">R$ {subtotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {showFullClientForm && (
                  <div className="fixed inset-0 z-[60] bg-white overflow-y-auto p-6">
                    <CustomerManager customers={customers} setCustomers={setCustomers} orders={orders} defaultOpenForm={true} onSuccess={(c) => { setSelectedCustomerId(c.id); setShowFullClientForm(false); }} onCancel={() => setShowFullClientForm(false)} />
                  </div>
                )}

                {showFullServiceForm && (
                  <div className="fixed inset-0 z-[60] bg-white overflow-y-auto p-6">
                    <ServiceCatalog services={catalogServices} setServices={setCatalogServices} company={company} defaultOpenForm={true} onSuccess={(s) => { setCurrentDesc(s.name); setCurrentPrice(s.basePrice); setCurrentUnit(s.unit || 'un'); setShowFullServiceForm(false); }} />
                  </div>
                )}
              </div>

              <BudgetSummarySidebar
                bdiRate={bdiRate}
                setBdiRate={setBdiRate}
                taxRate={taxRate}
                setTaxRate={setTaxRate}
                inssRate={inssRate}
                setInssRate={setInssRate}
                discount={discount}
                setDiscount={setDiscount}
                discountType={discountType}
                setDiscountType={setDiscountType}
                discountAmount={discountAmount}
                grossTotal={grossTotal}
                subtotal={subtotal}
                totalAmount={totalAmount}
                paymentTerms={paymentTerms}
                setPaymentTerms={setPaymentTerms}
                deliveryTime={deliveryTime}
                setDeliveryTime={setDeliveryTime}
                onShowPayment={() => setShowPaymentModal(true)}
                onPrint={handlePreviewDraft}
                onSave={handleSave}
                onGenerateContract={handleGenerateContractDraft}
                onGenerateMaintenanceContract={handleGenerateMaintenanceContractDraft}
                isAdmin={isAdmin}
                isEditing={editingBudgetId !== null}
                isSaving={isSaving}
              />
            </div>
          </div>
        </div>
      )}

      {billingOrder && (
        <BillingModal 
          order={billingOrder} 
          onClose={() => setBillingOrder(null)} 
          currentEntries={accountEntries}
          onSuccess={(newList) => {
            setAccountEntries(newList);
            notify(`Orçamento faturado com sucesso!`);
          }}
        />
      )}

      {showPdfImport && (
        <ImportPdfModal onClose={() => setShowPdfImport(false)} onImport={handlePdfImport} priceBook={priceBook} customerName={customers.find(c => c.id === selectedCustomerId)?.name} />
      )}

      {showClientPrices && priceBook && (
        <ClientPricesModal
          customerName={customers.find(c => c.id === selectedCustomerId)?.name || ''}
          priceBook={priceBook}
          canAdd={editingBudgetId === null || isAdmin}
          canEdit={isAdmin}
          updates={priceUpdates}
          applying={applyingPrices}
          onSavePrice={handleSaveClientPrice}
          onRemovePrice={handleRemoveClientPrice}
          onApplyUpdates={handleApplyPriceUpdates}
          onClose={() => setShowClientPrices(false)}
          onAdd={entry => {
            setItems(prev => [...prev, {
              id: db.generateId('ITEM'),
              description: entry.description,
              quantity: 1,
              unitPrice: entry.last.price,
              unit: entry.unit || 'un',
              type: 'Serviço'
            }]);
            notify('Item adicionado com o último valor deste cliente.');
          }}
        />
      )}

      {showPaymentModal && (
        <PaymentTypeModal
          onClose={() => setShowPaymentModal(false)}
          onConfirm={(text, percent) => {
            setPaymentTerms(text);
            setPaymentEntryPercent(percent);
            setShowPaymentModal(false);
          }}
          totalValue={totalAmount}
          initialPercent={paymentEntryPercent}
          currentText={paymentTerms}
        />
      )}

      {showImportModal && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md z-[70] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 flex flex-col max-h-[80vh] border dark:border-slate-800">
            <div className="p-6 border-b dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-800/50">
              <div>
                <h3 className="font-black text-slate-800 dark:text-white uppercase tracking-tight">Importar Dados de Orçamento</h3>
                <p className="text-[12px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-widest">Selecione um orçamento para copiar itens e descrição</p>
              </div>
              <button onClick={() => setShowImportModal(false)}><X className="w-5 h-5 text-slate-400 hover:text-rose-500" /></button>
            </div>

            <div className="p-4 bg-white dark:bg-slate-900 border-b dark:border-slate-800">
              <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Pesquisar por cliente ou título..."
                  className="w-full bg-slate-100 dark:bg-slate-800 border-none rounded-2xl py-3 pl-12 pr-4 text-sm font-bold text-slate-700 dark:text-slate-200 outline-none focus:ring-2 focus:ring-blue-500"
                  value={importSearch}
                  onChange={e => setImportSearch(e.target.value)}
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2 no-scrollbar bg-white dark:bg-slate-900">
              {orders
                .filter(o => {
                  const validStatus = o.status === OrderStatus.PENDING || o.status === OrderStatus.APPROVED;
                  if (!validStatus) return false;

                  const term = importSearch.trim().toLowerCase();
                  if (!term) return true;

                  return (
                    o.customerName.toLowerCase().includes(term) ||
                    (o.description || '').toLowerCase().includes(term) ||
                    o.id.toLowerCase().includes(term)
                  );
                })
                .map(budget => (
                  <button
                    key={budget.id}
                    onClick={() => loadBudgetToForm(budget, true)}
                    className="w-full text-left p-4 rounded-2xl border border-slate-100 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-all group flex justify-between items-center"
                  >
                    <div>
                      <p className="text-[12px] font-black text-blue-600 dark:text-blue-400 uppercase tracking-widest mb-1">{budget.id}</p>
                      <p className="font-bold text-slate-900 dark:text-slate-100">{budget.description}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">{budget.customerName}</p>
                    </div>
                    <Plus className="w-5 h-5 text-slate-300 group-hover:text-blue-600 transition-colors" />
                  </button>
                ))}

              {orders.filter(o => o.status === OrderStatus.PENDING || o.status === OrderStatus.APPROVED).length === 0 && (
                <div className="text-center py-12">
                  <Database className="w-12 h-12 text-slate-200 mx-auto mb-4" />
                  <p className="text-slate-400 font-bold uppercase text-[12px] tracking-widest">Nenhum orçamento disponível para importação</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {batchBudget && (
        <ReportPreview
          key={batchBudget.id}
          autoSave
          title={`${batchBudget.id} - ${batchBudget.description}`}
          htmlContent={budgetHtml(batchBudget)}
          filename={budgetFileName(batchBudget)}
          onResult={ok => setBatch(prev => prev && (ok
            ? { ...prev, saved: prev.saved + 1 }
            : { ...prev, errors: [...prev.errors, batchBudget.id] }))}
          onClose={() => setBatch(prev => prev && { ...prev, index: prev.index + 1 })}
        />
      )}

      {combinedBudgets && (
        <ReportPreview
          title={`${combinedBudgets.length} ${combinedBudgets.length === 1 ? 'orçamento' : 'orçamentos'} em um documento`}
          htmlContent={combinedHtml}
          filename={`Orçamentos - ${new Set(combinedBudgets.map(b => b.customerId)).size === 1 ? combinedBudgets[0].customerName : 'vários clientes'} (${combinedBudgets.length})`}
          onClose={() => setCombinedBudgets(null)}
        />
      )}

      {autoSavePdf && (
        <ReportPreview
          autoSave
          title={`${autoSavePdf.id} - ${autoSavePdf.description}`}
          htmlContent={generateBudgetReportHtml(
            autoSavePdf,
            company,
            customers.find(c => c.id === autoSavePdf.customerId)?.document
          )}
          filename={`${autoSavePdf.customerName || 'CLIENTE'} - ${autoSavePdf.id} - ${autoSavePdf.description}`}
          onClose={() => setAutoSavePdf(null)}
        />
      )}

      {previewBudget && (
        <ReportPreview
          saveToFolder
          title={`${previewBudget.id} - ${previewBudget.description}`}
          htmlContent={generateBudgetReportHtml(
            previewBudget,
            company,
            customers.find(c => c.id === previewBudget.customerId)?.document
          )}
          filename={`${previewBudget.customerName || 'CLIENTE'} - ${previewBudget.id} - ${previewBudget.description}`}
          onClose={() => setPreviewBudget(null)}
        />
      )}
    </div>
  );
};

const PaymentTypeModal: React.FC<{
  onClose: () => void;
  onConfirm: (text: string, percent: number) => void;
  totalValue: number;
  initialPercent?: number;
  currentText?: string;
}> = ({ onClose, onConfirm, totalValue, initialPercent, currentText }) => {
  const currentPlan = parseMeasurementPlan(currentText);
  const [type, setType] = useState<'vista' | 'parcelado' | 'conclusao' | 'medicao'>(currentPlan ? 'medicao' : 'parcelado');
  const [plan, setPlan] = useState<MeasurementPlan>(currentPlan || DEFAULT_MEASUREMENT_PLAN);
  const [entryValue, setEntryValue] = useState(0);
  const [percentValue, setPercentValue] = useState(initialPercent || 30);
  const [installments, setInstallments] = useState(1);
  const [preview, setPreview] = useState('');

  useEffect(() => {
    if (totalValue > 0) {
      const p = initialPercent || 30;
      setEntryValue(totalValue * (p / 100));
      setPercentValue(p);
    }
  }, [totalValue, initialPercent]);

  useEffect(() => {
    const text = type === 'medicao'
      ? buildMeasurementText(totalValue, plan)
      : buildPaymentText(type, totalValue, entryValue, installments);
    setPreview(text);
  }, [type, entryValue, installments, totalValue, plan]);

  return (
    <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-[70] flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 border dark:border-slate-800">
        <div className="px-8 py-6 border-b dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-800/50 shrink-0">
          <h3 className="text-xl font-black text-slate-800 dark:text-white uppercase tracking-tight">Condição de Pagamento</h3>
          <button onClick={onClose}><X className="w-5 h-5 text-slate-400 hover:text-rose-500" /></button>
        </div>

        <div className="p-8 space-y-7 overflow-y-auto flex-1">
          <div>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-3">Tipo de Negociação</label>
            <div className="grid grid-cols-4 gap-3">
              <button onClick={() => setType('vista')} className={`p-4 rounded-xl border text-xs font-bold uppercase transition-all ${type === 'vista' ? 'bg-blue-600 border-blue-600 text-white ring-2 ring-blue-200' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'}`}>À Vista</button>
              <button onClick={() => setType('parcelado')} className={`p-4 rounded-xl border text-xs font-bold uppercase transition-all ${type === 'parcelado' ? 'bg-blue-600 border-blue-600 text-white ring-2 ring-blue-200' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'}`}>Parcelado</button>
              <button onClick={() => setType('conclusao')} className={`p-4 rounded-xl border text-xs font-bold uppercase transition-all ${type === 'conclusao' ? 'bg-blue-600 border-blue-600 text-white ring-2 ring-blue-200' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'}`}>Entrega</button>
              <button onClick={() => setType('medicao')} className={`p-4 rounded-xl border text-xs font-bold uppercase transition-all ${type === 'medicao' ? 'bg-blue-600 border-blue-600 text-white ring-2 ring-blue-200' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'}`}>Medição</button>
            </div>
          </div>

          {type === 'parcelado' && (
            <div className="grid grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-100 dark:border-slate-700">
              <div className="col-span-2">
                <div className="flex justify-between mb-1">
                  <span className="text-[12px] font-bold text-slate-400 uppercase">Valor Total</span>
                  <span className="text-[12px] font-black text-slate-900 dark:text-white whitespace-nowrap">{totalValue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>
                </div>
                <div className="h-1 w-full bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div className="h-full bg-blue-500" style={{ width: `${totalValue > 0 ? Math.min(100, (entryValue / totalValue) * 100) : 0}%` }}></div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 col-span-2">
                <div>
                  <label className="text-[12px] font-bold text-slate-500 dark:text-slate-400 uppercase block mb-1">Entrada (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-sm font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
                    value={percentValue}
                    onChange={e => {
                      const val = Math.max(0, Math.min(100, toNumber(e.target.value)));
                      setPercentValue(val);
                      setEntryValue(totalValue * (val / 100));
                    }}
                  />
                </div>
                <div>
                  <label className="text-[12px] font-bold text-slate-500 dark:text-slate-400 uppercase block mb-1">Entrada (R$)</label>
                  <input
                    type="number"
                    min={0}
                    max={totalValue}
                    step="0.01"
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-sm font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
                    value={entryValue}
                    onChange={e => {
                      const val = Math.max(0, Math.min(totalValue, toNumber(e.target.value)));
                      setEntryValue(val);
                      if (totalValue > 0) setPercentValue(Number(((val / totalValue) * 100).toFixed(1)));
                    }}
                  />
                </div>
              </div>

              <div className="col-span-2">
                <label className="text-[12px] font-bold text-slate-500 dark:text-slate-400 uppercase block mb-1">Parcelas</label>
                <div className="flex items-center gap-2">
                  <button onClick={() => setInstallments(Math.max(1, installments - 1))} className="w-8 h-8 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-700 font-bold text-slate-600 dark:text-slate-400">-</button>
                  <span className="flex-1 text-center font-black text-slate-900 dark:text-white text-lg">{installments}x</span>
                  <button onClick={() => setInstallments(installments + 1)} className="w-8 h-8 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-700 font-bold text-slate-600 dark:text-slate-400">+</button>
                </div>
              </div>
            </div>
          )}

          {type === 'medicao' && (
            <div className="grid grid-cols-2 gap-x-5 gap-y-4 bg-slate-50 dark:bg-slate-800/50 p-6 rounded-xl border border-slate-100 dark:border-slate-700">
              {([
                ['entryPercent', 'Entrada (%)', 0, 100],
                ['intervalDays', 'Medição a cada (dias corridos)', 1, 365],
                ['approvalDays', 'Aprovar em até (dias úteis)', 1, 60],
                ['paymentDays', 'Pagar em até (dias úteis)', 1, 60]
              ] as const).map(([key, label, min, max]) => (
                <div key={key}>
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase block mb-2 sm:min-h-[2.25rem]">{label}</label>
                  <input
                    type="number"
                    min={min}
                    max={max}
                    step={key === 'entryPercent' ? 0.5 : 1}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-4 py-3 text-base font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
                    value={plan[key]}
                    onChange={e => {
                      const raw = toNumber(e.target.value);
                      const val = key === 'entryPercent' ? Math.max(min, Math.min(max, raw)) : Math.max(min, Math.min(max, Math.round(raw)));
                      setPlan({ ...plan, [key]: val });
                      if (key === 'entryPercent') setPercentValue(val);
                    }}
                  />
                </div>
              ))}
              <p className="col-span-2 text-xs text-slate-400">No contrato, esta condição vira a cláusula 4.2 completa, com entrada, saldo e regras de medição.</p>
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-3">Prévia do Texto</label>
            <div className="bg-slate-800 text-slate-200 p-5 rounded-xl text-base font-medium leading-relaxed border border-slate-700 min-h-[110px] whitespace-pre-line">
              {preview}
            </div>
          </div>
        </div>

        <div className="px-8 py-5 bg-slate-50 dark:bg-slate-800/50 border-t dark:border-slate-800 flex gap-4 shrink-0">
          <button onClick={onClose} className="flex-1 py-4 text-sm font-bold uppercase text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors">Cancelar</button>
          <button onClick={() => onConfirm(preview, type === 'medicao' ? plan.entryPercent : percentValue)} className="flex-1 py-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-black uppercase tracking-wide shadow-md shadow-blue-950/20 transition-all active:scale-95">Aplicar Texto</button>
        </div>
      </div>
    </div>
  );
};

export default BudgetManager;
