import React, { Suspense, useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  LayoutDashboard,
  FileText,
  Wallet,
  Search,
  Menu,
  X,
  Users,
  Briefcase,
  ClipboardList,
  Zap,
  Settings,
  Building2,
  Lock,
  LogOut,
  RefreshCw,
  Cloud,
  CloudOff,
  Database,
  HardHat,
  Check,
  KeyRound,
  AlertCircle,
  Loader2,
} from 'lucide-react';

import Login from './components/Login';
import { lazyWithReload } from './services/lazyWithReload';
import ChangePasswordModal from './components/ChangePasswordModal';

import { ToastProvider, useNotify } from './components/ToastProvider';
import { ConfirmProvider, useConfirm } from './components/ConfirmProvider';


import {
  ServiceOrder,
  Transaction,
  OrderStatus,
  Customer,
  CatalogService,
  CompanyProfile,
  UserAccount,
  FinancialAccount,
  FinancialCategory,
  AccountEntry,
} from './types';

import { db, supabase, initPromise, startRealtimeSync, stopRealtimeSync } from './services/db';
import { getTodayIsoDate } from './services/dateService';
import { APP_VERSION } from './services/version';

const STORAGE_KEYS = {
  CUSTOMERS: 'serviflow_customers',
  CATALOG: 'serviflow_catalog',
  COMPANY: 'serviflow_company',
  ORDERS: 'serviflow_orders',
  TRANSACTIONS: 'serviflow_transactions',
  PROFILES: 'serviflow_profiles',
  DARK_MODE: 'serviflow_dark_mode',
  FINANCIAL_ACCOUNTS: 'serviflow_financial_accounts',
  FINANCIAL_CATEGORIES: 'serviflow_financial_categories',
  ACCOUNT_ENTRIES: 'serviflow_account_entries',
} as const;

const INITIAL_COMPANY: CompanyProfile = {
  id: 'CMP-001',
  name: 'PRIME SERVIÇOS E MANUTENÇÃO LTDA',
  tagline: 'SOLUÇÕES EM GESTÃO E MANUTENÇÃO PROFISSIONAL',
  cnpj: '57.886.036/0001-31',
  email: 'contato@primeservicosbr.com.br',
  phone: '(61) 99993-2676',
  address: 'AVENIDA SÃO JOÃO QD.23 LT.38, APARECIDA DE GOIANIA - GO',
  nameFontSize: 24,
  logoSize: 80,
  customUnits: [{ label: 'Unidade', value: 'un' }],
};

type TabId =
  | 'dashboard'
  | 'customers'
  | 'catalog'
  | 'construction'
  | 'budgets'
  | 'orders'
  | 'works'
  | 'financial_mgmt'
  | 'search'
  | 'users'
  | 'settings';

// Cada módulo é baixado só quando a aba é aberta (ou quando o mouse passa no menu).
const moduleLoaders = {
  dashboard: () => import('./components/Dashboard'),
  customers: () => import('./components/CustomerManager'),
  catalog: () => import('./components/ServiceCatalog'),
  construction: () => import('./components/UnifiedWorksManager'),
  budgets: () => import('./components/BudgetManager'),
  orders: () => import('./components/ServiceOrderManager'),
  works: () => import('./components/WorkOrderManager'),
  financial_mgmt: () => import('./components/FinancialManager'),
  search: () => import('./components/BudgetSearch'),
  users: () => import('./components/UserManager'),
  settings: () => import('./components/CompanySettings'),
} as const;

const Dashboard = lazyWithReload(moduleLoaders.dashboard);
const CustomerManager = lazyWithReload(moduleLoaders.customers);
const ServiceCatalog = lazyWithReload(moduleLoaders.catalog);
const UnifiedWorksManager = lazyWithReload(moduleLoaders.construction);
const BudgetManager = lazyWithReload(moduleLoaders.budgets);
const ServiceOrderManager = lazyWithReload(moduleLoaders.orders);
const WorkOrderManager = lazyWithReload(moduleLoaders.works);
const FinancialManager = lazyWithReload(moduleLoaders.financial_mgmt);
const BudgetSearch = lazyWithReload(moduleLoaders.search);
const UserManager = lazyWithReload(moduleLoaders.users);
const CompanySettings = lazyWithReload(moduleLoaders.settings);

const preloadModule = (tabId: TabId) => {
  const loader = (moduleLoaders as Record<string, (() => Promise<unknown>) | undefined>)[tabId];
  loader?.().catch(() => {
    /* sem rede agora: o carregamento normal tenta de novo ao abrir a aba */
  });
};

const AppContent: React.FC = () => {
  const { notify } = useNotify();
  const confirm = useConfirm();

  const notifyRef = useRef(notify);
  const syncInFlightRef = useRef(false);
  const hasBootedRef = useRef(false);
  const hasSyncedAfterLoginRef = useRef(false);
  const tabsRestoredRef = useRef(false);

  useEffect(() => {
    notifyRef.current = notify;
  }, [notify]);

  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [openTabs, setOpenTabs] = useState<TabId[]>(['dashboard']);
  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);

  const [darkMode, setDarkMode] = useState<boolean>(() => db.load(STORAGE_KEYS.DARK_MODE, false));

  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [users, setUsers] = useState<UserAccount[]>(() =>
    db.load(STORAGE_KEYS.PROFILES, [])
  );
  const [orders, setOrders] = useState<ServiceOrder[]>(() =>
    db.load(STORAGE_KEYS.ORDERS, [])
  );
  const [transactions, setTransactions] = useState<Transaction[]>(() =>
    db.load(STORAGE_KEYS.TRANSACTIONS, [])
  );
  const [customers, setCustomers] = useState<Customer[]>(() =>
    db.load(STORAGE_KEYS.CUSTOMERS, [])
  );
  const [catalog, setCatalog] = useState<CatalogService[]>(() =>
    db.load(STORAGE_KEYS.CATALOG, [])
  );
  const [company, setCompany] = useState<CompanyProfile>(() =>
    db.load(STORAGE_KEYS.COMPANY, INITIAL_COMPANY)
  );

  const [financialAccounts, setFinancialAccounts] = useState<FinancialAccount[]>(() => {
    const loaded = db.load(STORAGE_KEYS.FINANCIAL_ACCOUNTS, []);
    return loaded.length > 0 ? loaded : [
      { id: 'ACC-001', name: 'Caixa Empresa', type: 'Caixa', initialBalance: 0, currentBalance: 0 }
    ];
  });
  const [financialCategories, setFinancialCategories] = useState<FinancialCategory[]>(() => {
    const loaded = db.load(STORAGE_KEYS.FINANCIAL_CATEGORIES, []);
    return loaded.length > 0 ? loaded : [
      { id: 'CAT-001', name: 'Prestação de Serviços', type: 'RECEITA', nature: 'OPERACIONAL' },
      { id: 'CAT-002', name: 'Aporte de Sócios', type: 'RECEITA', nature: 'APORTE' },
      { id: 'CAT-003', name: 'Materiais', type: 'DESPESA', nature: 'OPERACIONAL' },
      { id: 'CAT-004', name: 'Mão de Obra', type: 'DESPESA', nature: 'OPERACIONAL' },
      { id: 'CAT-005', name: 'Aluguel', type: 'DESPESA', nature: 'OPERACIONAL' },
      { id: 'CAT-006', name: 'Geral', type: 'DESPESA', nature: 'OPERACIONAL' },
      { id: 'CAT-007', name: 'Imposto', type: 'DESPESA', nature: 'IMPOSTO' },
      { id: 'CAT-008', name: 'Luz / Água / Internet', type: 'DESPESA', nature: 'OPERACIONAL' },
      { id: 'CAT-009', name: 'Tarifas Bancárias', type: 'DESPESA', nature: 'OPERACIONAL' },
      { id: 'CAT-010', name: 'Marketing / Anúncios', type: 'DESPESA', nature: 'OPERACIONAL' },
      { id: 'CAT-011', name: 'Ferramentas / Equipamentos', type: 'DESPESA', nature: 'OPERACIONAL' },
      { id: 'CAT-012', name: 'Outros', type: 'DESPESA', nature: 'OPERACIONAL' },
    ];
  });
  const [accountEntries, setAccountEntries] = useState<AccountEntry[]>(() =>
    db.load(STORAGE_KEYS.ACCOUNT_ENTRIES, [])
  );
  const [prefilledBudgetData, setPrefilledBudgetData] = useState<any>(null);

  // Migration: Rename categories and entries
  useEffect(() => {
    const migrateData = async () => {
      let changed = false;
      
      const currentCats = db.load(STORAGE_KEYS.FINANCIAL_CATEGORIES, []);
      if (currentCats.some(c => c.name === 'Venda de Serviços')) {
        const newCats = currentCats.map(c => c.name === 'Venda de Serviços' ? { ...c, name: 'Prestação de Serviços' } : c);
        setFinancialCategories(newCats);
        await db.saveLocal(STORAGE_KEYS.FINANCIAL_CATEGORIES, newCats);
        changed = true;
      }

      const currentEntries = db.load(STORAGE_KEYS.ACCOUNT_ENTRIES, []);
      if (currentEntries.some(e => e.category === 'Venda de Serviços')) {
        const newEntries = currentEntries.map(e => e.category === 'Venda de Serviços' ? { ...e, category: 'Prestação de Serviços' } : e);
        setAccountEntries(newEntries);
        await db.saveLocal(STORAGE_KEYS.ACCOUNT_ENTRIES, newEntries);
        changed = true;
      }

      // Correção de tipos legados incompatíveis no Contas a Pagar/Receber ('RECEITA' -> 'RECEBER' e 'DESPESA' -> 'PAGAR')
      const entriesToMigrate = db.load(STORAGE_KEYS.ACCOUNT_ENTRIES, []);
      let fixedEntries = [...entriesToMigrate];
      if (entriesToMigrate.some((e: any) => e.type === 'RECEITA' || e.type === 'DESPESA')) {
        fixedEntries = entriesToMigrate.map((e: any) => {
          const updated = { ...e };
          if (e.type === 'RECEITA') updated.type = 'RECEBER';
          if (e.type === 'DESPESA') updated.type = 'PAGAR';
          return updated;
        });
        setAccountEntries(fixedEntries);
        await db.save(STORAGE_KEYS.ACCOUNT_ENTRIES, fixedEntries);
        changed = true;
      }

      const currentTrans = db.load(STORAGE_KEYS.TRANSACTIONS, []);
      let fixedTrans = [...currentTrans];
      let transChanged = false;

      // Correção das transações vinculadas que herdaram o tipo errado na baixa ('RECEITA' como 'DESPESA')
      const transToMigrate = currentTrans.map((t: any) => {
        if (t.entryId) {
          const assocEntry = fixedEntries.find((e: any) => e.id === t.entryId);
          if (assocEntry) {
            const correctType = (assocEntry.type === 'RECEBER' || assocEntry.type === 'INVESTIMENTO') ? 'RECEITA' : 'DESPESA';
            if (t.type !== correctType) {
              transChanged = true;
              return { ...t, type: correctType };
            }
          }
        }
        return t;
      });

      if (transChanged) {
        fixedTrans = transToMigrate;
        setTransactions(fixedTrans);
        await db.save(STORAGE_KEYS.TRANSACTIONS, fixedTrans);
        changed = true;
      }

      if (fixedTrans.some(t => t.category === 'Venda de Serviços')) {
        const newTrans = fixedTrans.map(t => t.category === 'Venda de Serviços' ? { ...t, category: 'Prestação de Serviços' } : t);
        setTransactions(newTrans);
        await db.save(STORAGE_KEYS.TRANSACTIONS, newTrans);
        changed = true;
      }

      const defaultCategories = [
        { id: 'CAT-001', name: 'Prestação de Serviços', type: 'RECEITA', nature: 'OPERACIONAL' },
        { id: 'CAT-002', name: 'Aporte de Sócios', type: 'RECEITA', nature: 'APORTE' },
        { id: 'CAT-003', name: 'Materiais', type: 'DESPESA', nature: 'OPERACIONAL' },
        { id: 'CAT-004', name: 'Mão de Obra', type: 'DESPESA', nature: 'OPERACIONAL' },
        { id: 'CAT-005', name: 'Aluguel', type: 'DESPESA', nature: 'OPERACIONAL' },
        { id: 'CAT-006', name: 'Geral', type: 'DESPESA', nature: 'OPERACIONAL' },
        { id: 'CAT-007', name: 'Imposto', type: 'DESPESA', nature: 'IMPOSTO' },
        { id: 'CAT-008', name: 'Luz / Água / Internet', type: 'DESPESA', nature: 'OPERACIONAL' },
        { id: 'CAT-009', name: 'Tarifas Bancárias', type: 'DESPESA', nature: 'OPERACIONAL' },
        { id: 'CAT-010', name: 'Marketing / Anúncios', type: 'DESPESA', nature: 'OPERACIONAL' },
        { id: 'CAT-011', name: 'Ferramentas / Equipamentos', type: 'DESPESA', nature: 'OPERACIONAL' },
        { id: 'CAT-012', name: 'Outros', type: 'DESPESA', nature: 'OPERACIONAL' },
      ];

      if (currentCats.length < 5) {
        setFinancialCategories(defaultCategories);
        await db.save(STORAGE_KEYS.FINANCIAL_CATEGORIES, defaultCategories);
        changed = true;
        console.log('[Migration] Categorias financeiras padrões reiniciadas e enviadas ao Supabase.');
      } else {
        // Garantir que todas as padrões existam caso a lista local tenha sido mantida
        let catsUpdated = false;
        const newCats = [...currentCats];
        for (const defCat of defaultCategories) {
          if (!newCats.some(c => c.name.toLowerCase() === defCat.name.toLowerCase())) {
            newCats.push({
              id: db.generateId('CAT'),
              name: defCat.name,
              type: defCat.type,
              nature: defCat.nature
            });
            catsUpdated = true;
          }
        }
        if (catsUpdated) {
          setFinancialCategories(newCats);
          await db.save(STORAGE_KEYS.FINANCIAL_CATEGORIES, newCats);
          changed = true;
          console.log('[Migration] Categorias financeiras ausentes adicionadas.');
        }
      }

      // Correção de lançamentos do David e categoria das calhas
      const davidCalhasFixFlag = localStorage.getItem('serviflow_migration_david_calhas_v1');
      if (!davidCalhasFixFlag) {
        let dbChanged = false;

        // 1. Corrigir entries (Contas a Pagar/Receber)
        const entriesToFix = db.load(STORAGE_KEYS.ACCOUNT_ENTRIES, []);
        let entriesFixed = false;
        const fixedEntries = entriesToFix.map((e: any) => {
          const isDavid = e.description?.toUpperCase().includes('DAVID') || 
                          e.customerName?.toUpperCase().includes('DAVID') || 
                          e.supplierName?.toUpperCase().includes('DAVID');
          if (isDavid && e.type === 'RECEBER') {
            entriesFixed = true;
            return { ...e, type: 'PAGAR' };
          }
          return e;
        });
        if (entriesFixed) {
          setAccountEntries(fixedEntries);
          await db.save(STORAGE_KEYS.ACCOUNT_ENTRIES, fixedEntries);
          dbChanged = true;
        }

        // 2. Corrigir transactions (Fluxo de Caixa) e registrar diferenças bancárias
        const transToFix = db.load(STORAGE_KEYS.TRANSACTIONS, []);
        let transFixed = false;
        const accountDiffs: Record<string, number> = {};

        const fixedTrans = transToFix.map((t: any) => {
          const isDavid = t.description?.toUpperCase().includes('DAVID') || 
                          t.customerName?.toUpperCase().includes('DAVID') || 
                          t.supplierName?.toUpperCase().includes('DAVID');
          let updated = { ...t };
          
          if (isDavid && t.type === 'RECEITA') {
            transFixed = true;
            updated.type = 'DESPESA';
            const assocEntry = fixedEntries.find((e: any) => e.id === t.entryId);
            const accId = t.accountId || assocEntry?.accountId || 'ACC-001';
            accountDiffs[accId] = (accountDiffs[accId] || 0) - (2 * t.amount);
          }

          const isCalhas = t.description?.toUpperCase().includes('CALHAS');
          if (isCalhas && t.category?.toUpperCase() === 'GERAL') {
            transFixed = true;
            updated.category = 'Prestação de Serviços';
          }

          return updated;
        });

        if (transFixed) {
          setTransactions(fixedTrans);
          await db.save(STORAGE_KEYS.TRANSACTIONS, fixedTrans);
          dbChanged = true;
        }

        // 3. Ajustar saldo das contas bancárias
        if (Object.keys(accountDiffs).length > 0) {
          const currentAccs = db.load(STORAGE_KEYS.FINANCIAL_ACCOUNTS, []);
          let accsFixed = false;
          const fixedAccs = currentAccs.map((acc: any) => {
            if (accountDiffs[acc.id]) {
              accsFixed = true;
              return {
                ...acc,
                currentBalance: acc.currentBalance + accountDiffs[acc.id]
              };
            }
            return acc;
          });
          if (accsFixed) {
            setFinancialAccounts(fixedAccs);
            await db.save(STORAGE_KEYS.FINANCIAL_ACCOUNTS, fixedAccs);
            dbChanged = true;
          }
        }

        localStorage.setItem('serviflow_migration_david_calhas_v1', 'true');
        if (dbChanged) {
          changed = true;
          console.log('[Migration] Lançamentos de David e categoria de Calhas corrigidos com sucesso.');
        }
      }

      // Recálculo e sincronização completa dos saldos bancários com base nas transações reais
      const balanceRecalcFlag = localStorage.getItem('serviflow_migration_balance_recalc_v3');
      if (!balanceRecalcFlag) {
        const currentAccs = db.load(STORAGE_KEYS.FINANCIAL_ACCOUNTS, []);
        const currentTrans = db.load(STORAGE_KEYS.TRANSACTIONS, []);
        const currentEntries = db.load(STORAGE_KEYS.ACCOUNT_ENTRIES, []);

        let accountsRecalced = false;
        const fixedAccs = currentAccs.map((acc: any) => {
          let calculatedBalance = acc.initialBalance || 0;

          currentTrans.forEach((t: any) => {
            const assocEntry = currentEntries.find((e: any) => e.id === t.entryId);
            const accId = assocEntry?.accountId || 'ACC-001';

            if (accId === acc.id) {
              const isContribution = t.type === 'EMPRESTIMO_SOCIO' || 
                                     t.category?.toLowerCase().includes('aporte') || 
                                     t.category?.toLowerCase().includes('emprestimo') || 
                                     t.category?.toLowerCase().includes('empréstimo');
              
              if (t.type === 'RECEITA' || isContribution) {
                calculatedBalance += t.amount;
              } else if (t.type === 'DESPESA') {
                calculatedBalance -= t.amount;
              }
            }
          });

          if (acc.currentBalance !== calculatedBalance) {
            accountsRecalced = true;
          }
          return {
            ...acc,
            currentBalance: calculatedBalance
          };
        });

        if (accountsRecalced) {
          setFinancialAccounts(fixedAccs);
          await db.save(STORAGE_KEYS.FINANCIAL_ACCOUNTS, fixedAccs);
          changed = true;
          console.log('[Migration] Bank account balances recalculated and synchronized successfully.');
        }
        localStorage.setItem('serviflow_migration_balance_recalc_v3', 'true');
      }

      if (changed) console.log('[Migration] Categorias atualizadas');
    };
    migrateData();
  }, []);

  const openTab = useCallback((tabId: TabId) => {
    setOpenTabs((prev) => (prev.includes(tabId) ? prev : [...prev, tabId]));
    setActiveTab(tabId);
  }, []);

  const closeTab = useCallback((tabId: TabId) => {
    if (tabId === 'dashboard') return;

    setOpenTabs((prev) => {
      const newTabs = prev.filter((t) => t !== tabId);
      setActiveTab((currentActive) => {
        if (currentActive !== tabId) return currentActive;
        return newTabs[newTabs.length - 1] || 'dashboard';
      });
      return newTabs;
    });
  }, []);

  const handleManualSync = useCallback(async () => {
    if (syncInFlightRef.current) return;
    if (!db.isConnected()) return;

    syncInFlightRef.current = true;
    setIsSyncing(true);

    try {
      console.log('[Sync] Iniciando sincronização manual...');
      const syncResponse = await db.syncFromCloud();

      if (!syncResponse) return;

      const { results: cloudData, errors: cloudErrors } = syncResponse;

      if (Object.keys(cloudErrors || {}).length > 0) {
        console.warn('[Sync Partial Failure]', cloudErrors);
        const failedTables = Object.keys(cloudErrors).join(', ');
        notifyRef.current(`Alerta: As seguintes tabelas não puderam ser sincronizadas com a nuvem: ${failedTables}. Certifique-se de que elas existem no Supabase e que os scripts SQL foram executados.`, 'error');
      }

      if (cloudData) {
        if (Array.isArray(cloudData.customers)) {
          setCustomers(cloudData.customers);
          await db.saveLocal(STORAGE_KEYS.CUSTOMERS, cloudData.customers);
        }

        if (Array.isArray(cloudData.catalog)) {
          setCatalog(cloudData.catalog);
          await db.saveLocal(STORAGE_KEYS.CATALOG, cloudData.catalog);
        }

        if (Array.isArray(cloudData.orders)) {
          const sortedOrders = [...cloudData.orders].sort(
            (a, b) =>
              new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
          );
          setOrders(sortedOrders);
          await db.saveLocal(STORAGE_KEYS.ORDERS, sortedOrders);
        }

        if (Array.isArray(cloudData.transactions)) {
          const sortedTransactions = [...cloudData.transactions].sort(
            (a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()
          );
          setTransactions(sortedTransactions);
          await db.saveLocal(STORAGE_KEYS.TRANSACTIONS, sortedTransactions);
        }

        if (Array.isArray(cloudData.profiles)) {
          setUsers(cloudData.profiles);
          await db.saveLocal(STORAGE_KEYS.PROFILES, cloudData.profiles);
        }

        if (Array.isArray(cloudData.company) && cloudData.company.length > 0) {
          setCompany(cloudData.company[0]);
          await db.saveLocal(STORAGE_KEYS.COMPANY, cloudData.company[0]);
        }

        if (Array.isArray(cloudData.serviflow_financial_accounts)) {
          setFinancialAccounts(cloudData.serviflow_financial_accounts);
          await db.saveLocal(STORAGE_KEYS.FINANCIAL_ACCOUNTS, cloudData.serviflow_financial_accounts);
        }

        if (Array.isArray(cloudData.serviflow_financial_categories)) {
          setFinancialCategories(cloudData.serviflow_financial_categories);
          await db.saveLocal(STORAGE_KEYS.FINANCIAL_CATEGORIES, cloudData.serviflow_financial_categories);
        }

        if (Array.isArray(cloudData.serviflow_account_entries)) {
          setAccountEntries(cloudData.serviflow_account_entries);
          await db.saveLocal(STORAGE_KEYS.ACCOUNT_ENTRIES, cloudData.serviflow_account_entries);
        }

        const subTables = [
          'plans',
          'plan_services',
          'plan_materials',
          'plan_labor',
          'plan_indirects',
          'plan_taxes',
          'works',
          'work_services',
          'work_materials',
          'work_labor',
          'work_indirects',
          'work_taxes',
        ] as const;

        for (const tableName of subTables) {
          if (Array.isArray(cloudData[tableName])) {
            await db.saveLocal(`serviflow_${tableName}`, cloudData[tableName]);
          }
        }

        notifyRef.current('Sincronização concluída com sucesso!', 'success');
      }
    } catch (e: any) {
      console.error('[Sync Error Detail]', e);
      notifyRef.current(`Erro de sincronização: ${e?.message || 'Erro desconhecido'}.`, 'error');
    } finally {
      syncInFlightRef.current = false;
      setIsSyncing(false);
    }
  }, []);

    useEffect(() => {
        const handleSync = () => {
            console.log('[App] Refreshing state after sync event...');
            setCustomers(db.load(STORAGE_KEYS.CUSTOMERS, []));
            setCatalog(db.load(STORAGE_KEYS.CATALOG, []));
            setOrders(db.load(STORAGE_KEYS.ORDERS, []));
            setTransactions(db.load(STORAGE_KEYS.TRANSACTIONS, []));
            setUsers(db.load(STORAGE_KEYS.PROFILES, []));
            setCompany(db.load(STORAGE_KEYS.COMPANY, INITIAL_COMPANY));
            setFinancialAccounts(db.load(STORAGE_KEYS.FINANCIAL_ACCOUNTS, []));
            setFinancialCategories(db.load(STORAGE_KEYS.FINANCIAL_CATEGORIES, []));
            setAccountEntries(db.load(STORAGE_KEYS.ACCOUNT_ENTRIES, []));
        };

        window.addEventListener('db-sync-complete', handleSync);
        return () => window.removeEventListener('db-sync-complete', handleSync);
    }, []);

    useEffect(() => {
        let isMounted = true;

    const boot = async () => {
      if (hasBootedRef.current) return;
      hasBootedRef.current = true;

      await initPromise;

      if (!isMounted) return;
      if (!db.isConnected()) return;

      await handleManualSync();

      if (!isMounted) return;

      await startRealtimeSync();
    };

    boot();

    return () => {
      isMounted = false;
      stopRealtimeSync();
    };
  }, [handleManualSync]);

  useEffect(() => {
    db.saveLocal(STORAGE_KEYS.DARK_MODE, darkMode);
  }, [darkMode]);

  const loadProfile = useCallback(async (userId: string) => {
    if (!supabase) return;

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error || !data) {
      console.error('[Auth] Perfil não encontrado para o usuário logado:', error?.message);
      notifyRef.current('Seu acesso não foi encontrado. Contate um administrador.', 'error');
      await supabase.auth.signOut();
      setCurrentUser(null);
      return;
    }

    setCurrentUser({
      id: data.id,
      name: data.name,
      email: data.email,
      role: data.role,
      permissions: data.permissions,
      createdAt: data.created_at,
    });
  }, []);

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }

    let isMounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!isMounted) return;
      if (data.session?.user) {
        loadProfile(data.session.user.id).finally(() => {
          if (isMounted) setAuthLoading(false);
        });
      } else {
        setAuthLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!isMounted) return;
      if (session?.user) {
        loadProfile(session.user.id);
      } else {
        setCurrentUser(null);
      }
    });

    return () => {
      isMounted = false;
      listener.subscription.unsubscribe();
    };
  }, [loadProfile]);

  // A sincronização inicial (boot) roda uma única vez ao abrir a página, antes
  // do login terminar. Como as tabelas agora exigem usuário autenticado, essa
  // sincronização inicial falha para quem ainda não logou. Este efeito busca
  // os dados de novo assim que o login é confirmado, para a tela não ficar
  // vazia até um refresh manual.
  useEffect(() => {
    if (!currentUser) {
      hasSyncedAfterLoginRef.current = false;
      return;
    }
    if (hasSyncedAfterLoginRef.current) return;
    hasSyncedAfterLoginRef.current = true;
    handleManualSync();
  }, [currentUser, handleManualSync]);

  const stats = useMemo(() => {
    const today = getTodayIsoDate();

    const realizedTransactions = transactions.filter((t) => t.date <= today);
    const projectedTransactions = transactions;

    const realizedRev = realizedTransactions
      .filter((t) => t.type === 'RECEITA')
      .reduce((a, c) => a + c.amount, 0);

    const realizedExp = realizedTransactions
      .filter((t) => t.type === 'DESPESA')
      .reduce((a, c) => a + c.amount, 0);

    const projectedRev = projectedTransactions
      .filter((t) => t.type === 'RECEITA')
      .reduce((a, c) => a + c.amount, 0);

    const projectedExp = projectedTransactions
      .filter((t) => t.type === 'DESPESA')
      .reduce((a, c) => a + c.amount, 0);

    const pendingOrders = orders.filter(
      (o) => o.status === OrderStatus.PENDING || o.status === OrderStatus.IN_PROGRESS
    ).length;

    return {
      totalRevenue: realizedRev,
      totalExpenses: realizedExp,
      netProfit: realizedRev - realizedExp,
      projectedProfit: projectedRev - projectedExp,
      pendingOrders,
    };
  }, [orders, transactions]);

  const handleGenerateBudget = useCallback(
    (
      plan: any,
      services: any[],
      totalMaterial: number,
      totalLabor: number,
      totalIndirect: number,
      bdiRate: number,
      taxRate: number,
      inssRate: number
    ) => {
      setPrefilledBudgetData({
        plan,
        services,
        totalMaterial,
        totalLabor,
        totalIndirect,
        bdiRate,
        taxRate,
        inssRate,
      });

      openTab('budgets');
    },
    [openTab]
  );

  const handleLogout = useCallback(async () => {
    const ok = await confirm({
      title: 'Encerrar sessão',
      message: 'Deseja sair do sistema?',
      confirmLabel: 'Sair',
      danger: false,
    });
    if (!ok) return;
    await supabase?.auth.signOut();
  }, [confirm]);

  const navItems = useMemo(() => {
    const items: Array<{ id: TabId; label: string; icon: React.ElementType }> = [
      { id: 'dashboard', label: 'Painel de Controle', icon: LayoutDashboard },
      { id: 'customers', label: 'Clientes', icon: Users },
      { id: 'catalog', label: 'Serviços', icon: Briefcase },
      { id: 'construction', label: 'Gestão de Obras', icon: Building2 },
      { id: 'budgets', label: 'Orçamentos', icon: FileText },
      { id: 'orders', label: 'O.S. Equip', icon: ClipboardList },
      { id: 'works', label: 'O.S. Obra', icon: HardHat },
      { id: 'financial_mgmt', label: 'Gestão Financeira', icon: Wallet },
      { id: 'search', label: 'Consultar', icon: Search },
      { id: 'users', label: 'Usuários', icon: Lock },
      { id: 'settings', label: 'Empresa', icon: Settings },
    ];

    return items.filter(
      (item) =>
        currentUser?.role === 'admin' ||
        currentUser?.permissions?.includes(item.id) ||
        // perfis antigos gravaram 'financials' em vez de 'financial_mgmt'
        (item.id === 'financial_mgmt' && currentUser?.permissions?.includes('financials'))
    );
  }, [currentUser]);

  const currentTabLabel = useMemo(
    () => navItems.find((n) => n.id === activeTab)?.label || 'Painel',
    [navItems, activeTab]
  );

  // Lembra as abas abertas (por usuário) para o F5 não voltar sempre ao Painel.
  // Este efeito vem ANTES do de restauração: enquanto a restauração não terminou,
  // ele não grava, para não sobrescrever o que estava salvo com o padrão.
  useEffect(() => {
    if (!currentUser || !tabsRestoredRef.current) return;
    try {
      localStorage.setItem(
        `prime_tabs_v1_${currentUser.id}`,
        JSON.stringify({ openTabs, activeTab })
      );
    } catch {
      /* sem acesso ao localStorage: só não lembra */
    }
  }, [openTabs, activeTab, currentUser]);

  useEffect(() => {
    if (!currentUser) {
      tabsRestoredRef.current = false;
      setOpenTabs(['dashboard']);
      setActiveTab('dashboard');
      return;
    }
    if (tabsRestoredRef.current) return;
    tabsRestoredRef.current = true;

    try {
      const saved = JSON.parse(localStorage.getItem(`prime_tabs_v1_${currentUser.id}`) || 'null');
      if (!saved || !Array.isArray(saved.openTabs)) return;

      const allowed = new Set<string>(navItems.map((n) => n.id));
      const tabs = Array.from(
        new Set<TabId>(['dashboard', ...saved.openTabs.filter((t: string) => allowed.has(t))])
      );
      setOpenTabs(tabs);
      setActiveTab(tabs.includes(saved.activeTab) ? saved.activeTab : 'dashboard');
    } catch {
      /* dado salvo inválido: começa só com o Painel */
    }
  }, [currentUser?.id, navItems]);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
      </div>
    );
  }

  if (!supabase) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="max-w-md text-center bg-white p-8 rounded-3xl border border-slate-200 shadow-xl">
          <AlertCircle className="w-8 h-8 text-rose-500 mx-auto mb-4" />
          <h2 className="text-lg font-medium text-slate-900 mb-2">Configuração ausente</h2>
          <p className="text-sm text-slate-500">
            VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY precisam estar configurados para fazer login.
          </p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <Login
        company={company}
        onSync={handleManualSync}
        isSyncing={isSyncing}
        isConnected={db.isConnected()}
      />
    );
  }

  return (
    <div
      className={`flex h-screen overflow-hidden font-sans transition-colors duration-300 ${darkMode ? 'dark bg-slate-900 text-slate-100' : 'bg-slate-100 text-slate-900'
        }`}
    >
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/60 z-20 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-30 w-72 border-r transition-all duration-300 transform ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
          } lg:translate-x-0 shadow-lg ${darkMode
            ? 'bg-slate-800 border-slate-700 shadow-black/20'
            : 'bg-white border-slate-100 shadow-slate-200/50'
          }`}
      >
        <div className="p-6 h-full flex flex-col">
          <div className="flex items-center gap-4 mb-8">
            <div className="w-12 h-12 bg-white rounded-2xl shadow-sm flex items-center justify-center overflow-hidden border border-slate-100">
              {company.logo ? (
                <img src={company.logo} className="w-full h-full object-contain p-1" alt="Logo" />
              ) : (
                <div className="bg-blue-600 w-full h-full flex items-center justify-center">
                  <Zap className="w-6 h-6 text-white" />
                </div>
              )}
            </div>
            <h1 className={`text-2xl font-medium tracking-tighter ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              Prime
            </h1>
          </div>

          <nav className="space-y-1.5 flex-1 overflow-y-auto no-scrollbar">
            {navItems.map((item) => (
              <button
                key={item.id}
                onMouseEnter={() => preloadModule(item.id)}
                onClick={() => {
                  openTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-4 px-4 py-3 rounded-xl transition-all ${activeTab === item.id
                    ? darkMode
                      ? 'bg-blue-900/40 text-blue-400 font-medium'
                      : 'bg-blue-50 text-blue-600 font-medium'
                    : darkMode
                      ? 'text-slate-400 hover:bg-slate-700 hover:text-white font-medium'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium'
                  }`}
              >
                <item.icon
                  className={`w-5 h-5 ${activeTab === item.id
                      ? darkMode
                        ? 'text-blue-400'
                        : 'text-blue-600'
                      : 'text-slate-500'
                    }`}
                />
                <span className="text-[1rem] leading-relaxed">{item.label}</span>
              </button>
            ))}
          </nav>

          <div className={`mt-auto pt-6 space-y-4 ${darkMode ? 'border-slate-700 border-t' : 'border-slate-100 border-t'}`}>
            <button
              onClick={() => setShowChangePassword(true)}
              className={`w-full flex items-center gap-4 px-5 py-3 rounded-xl transition-all font-semibold text-xs ${darkMode ? 'text-slate-300 hover:bg-slate-700' : 'text-slate-600 hover:bg-slate-50'}`}
            >
              <KeyRound className="w-4 h-4" /> Alterar senha
            </button>

            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-4 px-5 py-3 rounded-xl text-rose-400 hover:bg-rose-500/10 transition-all font-semibold text-xs"
            >
              <LogOut className="w-4 h-4" /> Sair
            </button>

            <div className="px-5 py-2">
              <p className="text-[0.75rem] text-slate-400 font-medium uppercase tracking-widest text-center">
                Versão {APP_VERSION}
              </p>
            </div>
          </div>
        </div>
      </aside>

      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header
          className={`h-20 border-b flex items-center justify-between px-4 md:px-10 shrink-0 z-10 transition-colors ${darkMode ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'
            }`}
        >
          <div className="flex items-center gap-4">
            <button
              className={`lg:hidden p-2 rounded-xl ${darkMode ? 'hover:bg-slate-700' : 'hover:bg-slate-100'}`}
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className={`w-6 h-6 ${darkMode ? 'text-slate-300' : 'text-slate-600'}`} />
            </button>

            <div className="flex items-center gap-3">
              <h2 className="font-semibold text-slate-400 text-[0.75rem] uppercase tracking-[0.2em]">
                {currentTabLabel}
              </h2>

              <button
                onClick={handleManualSync}
                disabled={isSyncing}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition-all hover:scale-105 active:scale-95 ${isSyncing
                    ? 'bg-blue-50 border-blue-100'
                    : db.isConnected()
                      ? 'bg-emerald-50 border-emerald-100'
                      : 'bg-slate-50 border-slate-100'
                  }`}
                title="Clique para sincronizar com a nuvem agora"
              >
                {isSyncing ? (
                  <RefreshCw className="w-3 h-3 text-blue-500 animate-spin" />
                ) : db.isConnected() ? (
                  <Cloud className="w-3 h-3 text-emerald-500" />
                ) : (
                  <CloudOff className="w-3 h-3 text-slate-300" />
                )}

                <span
                  className={`text-[0.6875rem] font-semibold uppercase tracking-tighter ${isSyncing
                      ? 'text-blue-500'
                      : db.isConnected()
                        ? 'text-emerald-600'
                        : darkMode
                          ? 'text-slate-500'
                          : 'text-slate-400'
                    }`}
                >
                  {isSyncing ? 'Sincronizando' : db.isConnected() ? 'Nuvem Ativa' : 'Apenas Local'}
                </span>
              </button>


            </div>
          </div>

          <div className="flex items-center gap-4 text-right">
            <button
              onClick={() => setDarkMode((prev) => !prev)}
              className={`p-2.5 rounded-xl border transition-all hover:scale-110 active:scale-90 ${darkMode
                  ? 'bg-slate-700 border-slate-600 text-amber-400 hover:bg-slate-600'
                  : 'bg-slate-50 border-slate-200 text-slate-400 hover:bg-white hover:text-blue-600 hover:shadow-md'
                }`}
              title={darkMode ? 'Ativar Modo Claro' : 'Ativar Modo Escuro'}
            >
              {darkMode ? <Zap className="w-5 h-5 fill-current" /> : <Zap className="w-5 h-5" />}
            </button>

            <div className="hidden sm:block">
              <p className={darkMode ? 'text-sm font-semibold text-white' : 'text-sm font-semibold text-slate-900'}>
                {company.name}
              </p>
              <p className="text-[0.75rem] text-blue-600 font-medium uppercase tracking-widest">
                {new Intl.DateTimeFormat('pt-BR', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                }).format(new Date())}
              </p>
            </div>

            <div className="w-10 h-10 bg-slate-200 rounded-xl flex items-center justify-center border-2 border-white shadow-sm overflow-hidden">
              {company.logo ? (
                <img src={company.logo} className="w-full h-full object-cover" alt="Logo" />
              ) : (
                <Building2 className="w-5 h-5 text-slate-400" />
              )}
            </div>
          </div>
        </header>

        <div
          className={`border-b px-4 md:px-10 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0 h-12 transition-colors ${darkMode ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'
            }`}
        >
          {openTabs.map((tabId) => {
            const item = navItems.find((n) => n.id === tabId);
            if (!item) return null;

            const isActive = activeTab === tabId;

            return (
              <div
                key={tabId}
                className={`flex items-center h-full min-w-[120px] max-w-[200px] border-b-2 transition-all cursor-pointer group ${isActive
                    ? darkMode
                      ? 'border-blue-500 bg-blue-900/30'
                      : 'border-blue-600 bg-blue-50/30'
                    : darkMode
                      ? 'border-transparent hover:bg-slate-700/50'
                      : 'border-transparent hover:bg-slate-50'
                  }`}
                onClick={() => setActiveTab(tabId)}
              >
                <div className="flex items-center gap-2 px-4 w-full">
                  <item.icon
                    className={`w-3.5 h-3.5 shrink-0 ${isActive
                        ? darkMode
                          ? 'text-blue-400'
                          : 'text-blue-600'
                        : darkMode
                          ? 'text-slate-500'
                          : 'text-slate-400'
                      }`}
                  />

                  <span
                    className={`text-[0.75rem] font-medium truncate ${isActive
                        ? darkMode
                          ? 'text-blue-400'
                          : 'text-blue-600'
                        : 'text-slate-500'
                      }`}
                  >
                    {item.label}
                  </span>

                  {tabId !== 'dashboard' && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        closeTab(tabId);
                      }}
                      className={`ml-auto p-1 rounded-md opacity-0 group-hover:opacity-100 transition-opacity ${darkMode ? 'hover:bg-slate-700' : 'hover:bg-slate-200'
                        }`}
                    >
                      <X className="w-3 h-3 text-slate-400" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div
          className={`flex-1 overflow-y-auto p-4 md:p-10 no-scrollbar relative transition-colors ${darkMode ? 'bg-slate-900' : 'bg-slate-50'
            }`}
        >
          <div className="max-w-[1400px] mx-auto h-full">
            {navItems.map((item) => {
              const isMounted = openTabs.includes(item.id);
              if (!isMounted) return null;

              const isVisible = activeTab === item.id;

              return (
                <div key={item.id} className={isVisible ? 'block h-full' : 'hidden'}>
                  <Suspense
                    fallback={
                      <div className="flex items-center justify-center py-32">
                        <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
                      </div>
                    }
                  >
                  {item.id === 'dashboard' && (
                    <Dashboard
                      stats={stats}
                      orders={orders}
                      transactions={transactions}
                      currentUser={currentUser}
                      company={company}
                      isLoading={isSyncing && orders.length === 0 && transactions.length === 0}
                      onNavigate={(target: TabId) => {
                        if (navItems.some((n) => n.id === target)) openTab(target);
                      }}
                    />
                  )}

                  {item.id === 'customers' && (
                    <CustomerManager customers={customers} setCustomers={setCustomers} orders={orders} currentUser={currentUser} />
                  )}

                  {item.id === 'catalog' && (
                    <ServiceCatalog services={catalog} setServices={setCatalog} company={company} currentUser={currentUser} />
                  )}

                  {item.id === 'budgets' && (
                    <BudgetManager
                      orders={orders}
                      setOrders={setOrders}
                      customers={customers}
                      setCustomers={setCustomers}
                      catalogServices={catalog}
                      setCatalogServices={setCatalog}
                      company={company}
                      prefilledData={prefilledBudgetData}
                      onPrefilledDataConsumed={() => setPrefilledBudgetData(null)}
                      currentUser={currentUser}
                      accountEntries={accountEntries}
                      setAccountEntries={setAccountEntries}
                    />
                  )}

                  {item.id === 'orders' && (
                    <ServiceOrderManager
                      orders={orders}
                      setOrders={setOrders}
                      customers={customers}
                      setCustomers={setCustomers}
                      catalogServices={catalog}
                      setCatalogServices={setCatalog}
                      company={company}
                      currentUser={currentUser}
                    />
                  )}

                  {item.id === 'works' && (
                    <WorkOrderManager
                      orders={orders}
                      setOrders={setOrders}
                      customers={customers}
                      setCustomers={setCustomers}
                      catalogServices={catalog}
                      setCatalogServices={setCatalog}
                      company={company}
                      transactions={transactions}
                      setTransactions={setTransactions}
                      currentUser={currentUser}
                    />
                  )}

                  {item.id === 'construction' && (
                    <UnifiedWorksManager 
                      customers={customers} 
                      company={company} 
                      onGenerateBudget={handleGenerateBudget} 
                      currentUser={currentUser}
                      accountEntries={accountEntries}
                      setAccountEntries={setAccountEntries}
                    />
                  )}

                  {item.id === 'search' && (
                    <BudgetSearch
                      orders={orders}
                      setOrders={setOrders}
                      customers={customers}
                      company={company}
                      catalogServices={catalog}
                      setCatalogServices={setCatalog}
                      isLoading={isSyncing}
                      currentUser={currentUser}
                    />
                  )}

                  {item.id === 'financial_mgmt' && (
                    <FinancialManager
                      transactions={transactions}
                      setTransactions={setTransactions}
                      accountEntries={accountEntries}
                      setAccountEntries={setAccountEntries}
                      accounts={financialAccounts}
                      setAccounts={setFinancialAccounts}
                      categories={financialCategories}
                      setCategories={setFinancialCategories}
                      company={company}
                      currentUser={currentUser}
                      customers={customers}
                    />
                  )}

                  {item.id === 'users' && (
                    <UserManager users={users} setUsers={setUsers} currentUser={currentUser} />
                  )}

                  {item.id === 'settings' && (
                    <CompanySettings company={company} setCompany={setCompany} currentUser={currentUser} />
                  )}
                  </Suspense>
                </div>
              );
            })}
          </div>
        </div>
      </main>

      {showChangePassword && (
        <ChangePasswordModal email={currentUser.email} onClose={() => setShowChangePassword(false)} />
      )}
    </div>
  );
};



const App: React.FC = () => {
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let mounted = true;

    initPromise.then(() => {
      if (mounted) setIsReady(true);
    });

    return () => {
      mounted = false;
    };
  }, []);

  if (!isReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 transition-colors duration-300">
        <div className="w-12 h-12 rounded-xl bg-blue-600 flex items-center justify-center mb-6 shadow-lg shadow-blue-500/20 animate-pulse">
          <Database className="w-6 h-6 text-white" />
        </div>
      </div>
    );
  }

  return (
    <ToastProvider>
      <ConfirmProvider>
        <AppContent />
      </ConfirmProvider>
    </ToastProvider>
  );
};

export default App;