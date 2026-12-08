import React, { useState } from 'react';
import { UserPlus, Shield, Mail, Fingerprint, Trash2, ShieldCheck, X, User, Pencil, CheckCircle2, Info, Lock, Eye, EyeOff } from 'lucide-react';
import { UserAccount } from '../types';
import { db, supabase } from '../services/db';
import { getTodayIsoDate } from '../services/dateService';
import { useNotify } from './ToastProvider';
import { useConfirm } from './ConfirmProvider';

interface Props {
  users: UserAccount[];
  setUsers: React.Dispatch<React.SetStateAction<UserAccount[]>>;
  currentUser: UserAccount;
}

// Os ids precisam ser iguais aos do menu lateral (navItems em App.tsx)
const MODULES = [
  { id: 'dashboard', label: 'Painel de Controle' },
  { id: 'customers', label: 'Clientes' },
  { id: 'catalog', label: 'Serviços' },
  { id: 'construction', label: 'Gestão de Obras' },
  { id: 'budgets', label: 'Orçamentos' },
  { id: 'orders', label: 'O.S. Equip' },
  { id: 'works', label: 'O.S. Obra' },
  { id: 'financial_mgmt', label: 'Gestão Financeira' },
  { id: 'search', label: 'Consultar' },
  { id: 'users', label: 'Usuários' },
  { id: 'settings', label: 'Empresa' },
];

// Id antigo gravado em perfis já existentes -> id atual do menu
const normalizePermissions = (perms: string[]) =>
  Array.from(new Set(perms.map(p => (p === 'financials' ? 'financial_mgmt' : p))));

const UserManager: React.FC<Props> = ({ users, setUsers, currentUser }) => {
  const isAdmin = currentUser.role === 'admin';
  const [showForm, setShowForm] = useState(false);
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const { notify } = useNotify();
  const confirm = useConfirm();
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [formData, setFormData] = useState<Partial<UserAccount>>({
    id: '',
    name: '',
    email: '',
    role: 'operador',
    permissions: ['dashboard', 'customers', 'budgets', 'search', 'orders']
  });

  const handleOpenCreate = () => {
    setEditingUser(null);
    setNewPassword('');
    setShowNewPassword(false);
    setFormData({
      id: '',
      name: '',
      email: '',
      role: 'operador',
      permissions: ['dashboard', 'customers', 'budgets', 'search', 'orders']
    });
    setShowForm(true);
  };

  const handleOpenEdit = (user: UserAccount) => {
    setEditingUser(user);
    setNewPassword('');
    setShowNewPassword(false);
    setFormData({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      permissions: normalizePermissions(user.permissions || ['dashboard'])
    });
    setShowForm(true);
  };

  const togglePermission = (moduleId: string) => {
    // Dashboard não pode ser desmarcado por segurança
    if (moduleId === 'dashboard') return;

    setFormData(prev => {
      const current = prev.permissions || ['dashboard'];
      if (current.includes(moduleId)) {
        return { ...prev, permissions: current.filter(id => id !== moduleId) };
      }
      return { ...prev, permissions: [...current, moduleId] };
    });
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      notify("Apenas administradores podem gerenciar usuários.", "error");
      return;
    }
    if (!formData.name || !formData.email || !formData.id) return;

    // Troca de senha (opcional) — feita antes de fechar a tela para o erro aparecer ao admin
    let passwordChanged = false;
    if (editingUser && newPassword) {
      if (newPassword.length < 8) {
        notify("A nova senha precisa ter pelo menos 8 caracteres.", "error");
        return;
      }
      if (!supabase) {
        notify("Sem conexão com o servidor para alterar a senha.", "error");
        return;
      }
      const { error: pwError } = await supabase.rpc('admin_set_user_password', {
        target_id: editingUser.id,
        new_password: newPassword,
      });
      if (pwError) {
        console.error('[Usuários] Falha ao alterar senha:', pwError);
        if (pwError.code === 'PGRST202') {
          notify("Função de troca de senha ainda não instalada no Supabase. Rode o script scripts/admin_set_password.sql.", "error");
        } else {
          notify(`Não foi possível alterar a senha: ${pwError.message}`, "error");
        }
        return;
      }
      passwordChanged = true;
    }

    // Garante que dashboard sempre esteja presente
    const finalPermissions = Array.from(new Set([...(formData.permissions || []), 'dashboard']));

    let newList: UserAccount[];
    if (editingUser) {
      newList = users.map(u => u.id === editingUser.id ? {
        ...u,
        name: formData.name!,
        email: formData.email!,
        role: formData.role as 'admin' | 'operador',
        permissions: finalPermissions
      } : u);
    } else {
      if (users.some(u => u.id === formData.id)) {
        notify("Já existe um perfil vinculado a esse ID.", "error");
        return;
      }
      const newUser: UserAccount = {
        id: formData.id!,
        name: formData.name,
        email: formData.email,
        role: formData.role as 'admin' | 'operador',
        permissions: finalPermissions,
        createdAt: getTodayIsoDate()
      };
      newList = [...users, newUser];
    }

    setUsers(newList);
    setShowForm(false);
    setEditingUser(null);
    setNewPassword('');
    setFormData({ role: 'operador', permissions: ['dashboard'] });

    // Sincroniza e avisa
    const result = await db.save('serviflow_profiles', newList);
    if (result?.success) {
      notify(
        passwordChanged
          ? "Usuário atualizado e senha alterada!"
          : editingUser ? "Usuário atualizado e sincronizado!" : "Usuário vinculado e sincronizado!"
      );
    } else {
      notify("Salvo localmente. Erro na nuvem.", "warning");
    }
  };

  const removeUser = async (id: string) => {
    if (!isAdmin) {
      notify("Apenas administradores podem gerenciar usuários.", "error");
      return;
    }
    if (id === currentUser.id) {
      notify("Não é possível remover o seu próprio acesso.", "error");
      return;
    }
    if (await confirm("Deseja realmente remover o acesso deste usuário ao sistema? Isso NÃO apaga o login dele no Supabase (Authentication > Users) — remova lá também se quiser bloquear por completo.")) {
      setUsers(prev => prev.filter(u => u.id !== id));
      const result = await db.remove('serviflow_profiles', id);
      if (result?.success) notify("Acesso removido da nuvem.");
      else notify("Removido localmente. Erro na nuvem.", "warning");
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-medium text-slate-900 dark:text-white">Usuários e Acessos</h2>
          <p className="text-slate-500 dark:text-slate-400 text-sm">Controle quem pode acessar o ServiFlow Pro e quais módulos.</p>
        </div>
        {isAdmin && (
          <button
            onClick={handleOpenCreate}
            className="bg-blue-600 text-white px-6 py-2 rounded-xl flex items-center gap-2 font-medium shadow-lg shadow-blue-900/20 hover:bg-blue-700 transition-all"
          >
            <UserPlus className="w-5 h-5" /> Adicionar Usuário
          </button>
        )}
      </div>

      {!isAdmin && (
        <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 p-4 rounded-2xl flex items-center gap-3">
          <Shield className="w-5 h-5 text-amber-600 dark:text-amber-400" />
          <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
            Atenção: Apenas administradores podem criar, editar ou excluir usuários. Seus privilégios atuais são de Operador.
          </p>
        </div>
      )}

      {isAdmin && (
        <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 p-4 rounded-2xl flex items-start gap-3">
          <Info className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
          <p className="text-xs font-medium text-blue-700 dark:text-blue-300">
            Para criar um login novo: 1) crie o e-mail e a senha em <strong>Supabase → Authentication → Users</strong> e copie o ID (UUID) gerado; 2) cole esse ID aqui junto com nome, papel e módulos. Remover aqui tira o acesso ao sistema imediatamente, mas não apaga o login — para bloqueio total, remova também no Supabase.
          </p>
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveUser} className="bg-white dark:bg-slate-900 w-full max-w-3xl rounded-3xl shadow-2xl p-8 space-y-6 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-medium text-slate-900 dark:text-white">
                {editingUser ? 'Editar Acesso' : 'Novo Acesso'}
              </h3>
              <button type="button" onClick={() => { setShowForm(false); setEditingUser(null); }} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                <X className="w-5 h-5 text-slate-400 dark:text-slate-500" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <h4 className="text-[0.75rem] font-medium text-slate-400 uppercase tracking-widest border-b dark:border-slate-800 pb-1">Credenciais</h4>
                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Nome Completo</label>
                  <div className="relative">
                    <User className="absolute left-3 top-3 w-4 h-4 text-slate-300 dark:text-slate-600" />
                    <input
                      type="text"
                      required
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 pl-10 text-sm dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500 placeholder:text-slate-400 dark:placeholder:text-slate-600"
                      value={formData.name}
                      onChange={e => setFormData({ ...formData, name: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">E-mail de Login</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 w-4 h-4 text-slate-300 dark:text-slate-600" />
                    <input
                      type="email"
                      required
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 pl-10 text-sm dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500 placeholder:text-slate-400 dark:placeholder:text-slate-600"
                      value={formData.email}
                      onChange={e => setFormData({ ...formData, email: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    ID do Usuário (Supabase Auth)
                  </label>
                  <div className="relative">
                    <Fingerprint className="absolute left-3 top-3 w-4 h-4 text-slate-300 dark:text-slate-600" />
                    <input
                      type="text"
                      required
                      disabled={!!editingUser}
                      placeholder="Cole o UUID criado em Authentication > Users"
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 pl-10 text-sm dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500 placeholder:text-slate-400 dark:placeholder:text-slate-600 disabled:opacity-60"
                      value={formData.id}
                      onChange={e => setFormData({ ...formData, id: e.target.value.trim() })}
                    />
                  </div>
                </div>
                {editingUser && (
                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Nova senha (deixe em branco para não alterar)
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 w-4 h-4 text-slate-300 dark:text-slate-600" />
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="Mínimo de 8 caracteres"
                        className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 pl-10 pr-10 text-sm dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500 placeholder:text-slate-400 dark:placeholder:text-slate-600"
                        value={newPassword}
                        onChange={e => setNewPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(v => !v)}
                        className="absolute right-3 top-3 text-slate-300 hover:text-slate-500"
                        aria-label={showNewPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      >
                        {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Nível de Permissão</label>
                  <select
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-sm dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500 font-medium"
                    value={formData.role}
                    onChange={e => setFormData({ ...formData, role: e.target.value as any })}
                  >
                    <option value="operador" className="dark:bg-slate-800">Operador (Uso limitado)</option>
                    <option value="admin" className="dark:bg-slate-800">Administrador (Root)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-4">
                <h4 className="text-[0.75rem] font-medium text-slate-400 uppercase tracking-widest border-b dark:border-slate-800 pb-1">Módulos Disponíveis</h4>
                <div className="grid grid-cols-1 gap-2 bg-slate-50 dark:bg-slate-900/50 p-4 rounded-2xl border border-slate-100 dark:border-slate-800">
                  {MODULES.map(module => (
                    <button
                      key={module.id}
                      type="button"
                      disabled={module.id === 'dashboard'}
                      onClick={() => togglePermission(module.id)}
                      className={`
                        flex items-center justify-between px-3 py-2.5 rounded-xl border text-left transition-all
                        ${formData.permissions?.includes(module.id)
                          ? 'bg-blue-600 border-blue-500 text-white shadow-md'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-blue-200 dark:hover:border-blue-800'}
                        ${module.id === 'dashboard' ? 'opacity-100' : ''}
                      `}
                    >
                      <span className="text-xs font-medium">{module.label}</span>
                      {formData.permissions?.includes(module.id) && <CheckCircle2 className="w-4 h-4" />}
                    </button>
                  ))}
                </div>
                <p className="text-[0.75rem] text-slate-400 dark:text-slate-500 italic">O usuário verá apenas as abas selecionadas no menu lateral.</p>
              </div>
            </div>

            <button type="submit" className="w-full bg-slate-900 dark:bg-blue-600 text-white py-4 rounded-2xl font-medium shadow-xl hover:bg-slate-800 dark:hover:bg-blue-700 transition-all flex items-center justify-center gap-2">
              <ShieldCheck className="w-5 h-5" />
              {editingUser ? 'Atualizar Permissões e Dados' : 'Criar Acesso Imediato'}
            </button>
          </form>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-slate-50/50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-[0.75rem] font-medium text-slate-400 uppercase tracking-widest">
                <th className="px-6 py-4">Usuário / Função</th>
                <th className="px-6 py-4">Acessos</th>
                <th className="px-6 py-4">E-mail</th>
                <th className="px-6 py-4">Criação</th>
                <th className="px-6 py-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {users.map(user => (
                <tr key={user.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors group text-slate-700 dark:text-slate-300">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-medium ${user.role === 'admin' ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400' : 'bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400'}`}>
                        {user.role === 'admin' ? <ShieldCheck className="w-5 h-5" /> : <User className="w-5 h-5" />}
                      </div>
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{user.name}</p>
                        <p className="text-[0.75rem] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-widest">{user.role}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-wrap gap-1 max-w-[200px]">
                      {normalizePermissions(user.permissions || []).map(p => (
                        <span key={p} className="text-[0.6875rem] bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 px-1.5 py-0.5 rounded uppercase font-semibold">
                          {MODULES.find(m => m.id === p)?.label || p}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-xs text-slate-600 dark:text-slate-400">{user.email}</span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-xs text-slate-400 dark:text-slate-500 font-medium">{user.createdAt}</span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    {isAdmin ? (
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleOpenEdit(user)}
                          className="p-2 text-slate-300 dark:text-slate-600 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-xl transition-all"
                          title="Editar Usuário"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => removeUser(user.id)}
                          className="p-2 text-slate-300 dark:text-slate-600 hover:text-rose-500 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/30 rounded-xl transition-all"
                          title="Remover Usuário"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <span className="text-[0.75rem] font-medium text-slate-400 uppercase">Somente Leitura</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default UserManager;
