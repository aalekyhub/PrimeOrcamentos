
import React, { useState } from 'react';
import { Zap, Lock, Mail, Loader2, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { CompanyProfile } from '../types';
import { APP_VERSION } from '../services/version';
import { supabase } from '../services/db';

interface Props {
  company?: CompanyProfile;
  onSync: () => void;
  isSyncing: boolean;
  isConnected: boolean;
}

const Login: React.FC<Props> = ({ company, onSync, isSyncing, isConnected }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const { error: signInError } = await supabase!.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });

    if (signInError) {
      console.error('[Login] Falha ao entrar:', signInError);
      const code = (signInError as any).code as string | undefined;
      const status = (signInError as any).status as number | undefined;
      if (code === 'invalid_credentials') {
        setError('E-mail ou senha incorretos.');
      } else if (code === 'email_not_confirmed') {
        setError('E-mail ainda não confirmado no Supabase.');
      } else if (status === 429 || code?.includes('rate_limit')) {
        setError('Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.');
      } else if (!status) {
        setError('Sem conexão com o servidor. Verifique a internet e tente de novo.');
      } else {
        setError(`Não foi possível entrar (${code || status}): ${signInError.message}`);
      }
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full">
        <div className="text-center mb-10">
          <div className="inline-flex p-4 bg-white rounded-3xl shadow-xl shadow-slate-200 mb-6 border border-slate-100 overflow-hidden w-24 h-24 items-center justify-center">
            {company?.logo ? (
              <img src={company.logo} alt="Logo" className="w-full h-full object-contain" />
            ) : (
              <div className="bg-blue-600 w-full h-full flex items-center justify-center rounded-2xl">
                <Zap className="w-10 h-10 text-white" />
              </div>
            )}
          </div>
          <h1 className="text-3xl font-semibold text-slate-900 tracking-tighter">Prime Pro</h1>
          <p className="text-slate-500 font-medium mt-2">Gestão de Ordens de Serviço & Finanças</p>
        </div>

        <div className="bg-white p-8 rounded-[2.5rem] shadow-2xl shadow-slate-200 border border-slate-100">
          <h2 className="text-xl font-medium text-slate-800 mb-8">Acessar Sistema</h2>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <label className="text-[0.75rem] font-medium text-slate-400 uppercase tracking-widest ml-1">Seu E-mail</label>
              <div className="relative">
                <Mail className="absolute left-4 top-3.5 w-5 h-5 text-slate-300" />
                <input
                  type="email"
                  required
                  className="w-full pl-12 pr-4 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-700"
                  placeholder="exemplo@email.com"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[0.75rem] font-medium text-slate-400 uppercase tracking-widest ml-1">Sua Senha</label>
              <div className="relative">
                <Lock className="absolute left-4 top-3.5 w-5 h-5 text-slate-300" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  className="w-full pl-12 pr-12 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-700"
                  placeholder="••••••••"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-3.5 text-slate-300 hover:text-slate-500 transition-colors"
                  aria-label={showPassword ? "Esconder senha" : "Mostrar senha"}
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 text-rose-500 bg-rose-50 p-3 rounded-xl text-xs font-medium border border-rose-100 animate-in fade-in slide-in-from-top-2">
                <AlertCircle className="w-4 h-4" />
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-slate-900 text-white py-4 rounded-2xl font-medium hover:bg-slate-800 transition-all shadow-xl shadow-slate-200 flex items-center justify-center gap-2"
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Entrar no Painel'}
            </button>
          </form>

          <div className="mt-8 pt-8 border-t border-slate-100 flex flex-col items-center gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onSync}
                disabled={isSyncing || !isConnected}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition-all ${isSyncing ? 'bg-blue-50 border-blue-100' : isConnected ? 'bg-emerald-50 border-emerald-100 hover:bg-emerald-100' : 'bg-slate-50 border-slate-100'}`}
              >
                <div className={`w-2 h-2 rounded-full ${isSyncing ? 'bg-blue-500 animate-pulse' : isConnected ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                <span className={`text-[0.75rem] font-medium uppercase tracking-widest ${isSyncing ? 'text-blue-600' : isConnected ? 'text-emerald-600' : 'text-slate-400'}`}>
                  {isSyncing ? 'Sincronizando...' : isConnected ? 'Nuvem Conectada' : 'Modo Offline'}
                </span>
              </button>
            </div>
            <p className="text-[0.75rem] text-slate-400 font-medium uppercase tracking-widest flex items-center justify-center gap-2">
              Segurança Prime &copy; 2024 • Ver: {APP_VERSION}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
