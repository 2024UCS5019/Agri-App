'use client';

import React, { useCallback, useState } from 'react';
import { User } from '@/types';
import { authAPI } from '@/lib/api';
import { useLanguage } from '@/context/LanguageContext';
import { useTheme } from '@/context/ThemeContext';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { LeafRingLoader } from '@/components/LeafRingLoader';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import { RoleSelectionModal } from '@/components/RoleSelectionModal';
import { AnimatedTractorLogo } from '@/components/AnimatedTractorLogo';
import {
  Tractor,
  Mail,
  Lock,
  User as UserIcon,
  ArrowRight,
  AlertCircle,
  CheckCircle,
  X,
  Sun,
  Moon,
} from 'lucide-react';

interface LoginPageProps {
  onLoginSuccess: (user: User) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const { t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const [mode, setMode] = useState<'login' | 'signup'>(() => {
    if (typeof window !== 'undefined') {
      try {
        const savedMode = localStorage.getItem('agri_auth_mode');
        if (savedMode === 'signup' || savedMode === 'login') {
          return savedMode;
        }
      } catch {
        // storage unavailable
      }
    }
    return 'login';
  });
  const [pendingGoogleUser, setPendingGoogleUser] = useState<User | null>(null);
  const [showRoleModal, setShowRoleModal] = useState(false);

  // Form states - empty by default for security
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'Driver' | 'Owner'>('Driver');
  const [tractorModel] = useState('Mahindra 575 DI Sarpanch');
  const [phone, setPhone] = useState('');

  // UI state
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleModeChange = (newMode: 'login' | 'signup') => {
    setMode(newMode);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      localStorage.setItem('agri_auth_mode', newMode);
    } catch {
      // ignore
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      if (mode === 'signup') {
        const res = await authAPI.signup({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          role,
          tractorModel,
          phone,
        });

        if (res.success) {
          // Security requirement: do NOT auto login. Switch to sign in and require password.
          setPassword('');
          handleModeChange('login');
          setSuccessMsg('Account registered successfully! Please enter your password to sign in.');
        } else {
          setErrorMsg(res.message || 'Signup failed. Please verify credentials.');
        }
      } else {
        const res = await authAPI.login(email.trim().toLowerCase(), password);
        if (res.success && res.user) {
          setSuccessMsg('Authentication successful! Loading dashboard...');
          setTimeout(() => {
            onLoginSuccess(res.user);
          }, 500);
        } else {
          setErrorMsg(res.message || 'Invalid email or password.');
        }
      }
    } catch {
      setErrorMsg('Network error. Unable to contact authentication server.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleCredential = useCallback(async (credential: string) => {
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await authAPI.googleAuth(credential);
      if (res.success && res.user) {
        if (res.isNewUser || !res.user.role) {
          setPendingGoogleUser(res.user);
          setShowRoleModal(true);
        } else {
          setSuccessMsg(`Welcome, ${res.user.name}! Authenticated via Google.`);
          setTimeout(() => {
            onLoginSuccess(res.user!);
          }, 500);
        }
      } else {
        setErrorMsg(res.message || 'Google sign-in failed. Please try again.');
      }
    } catch {
      setErrorMsg('Failed to complete Google authentication.');
    } finally {
      setLoading(false);
    }
  }, [onLoginSuccess]);

  const handleGoogleError = useCallback((err: string) => {
    setErrorMsg(err);
  }, []);

  const handleRoleChosen = async (role: 'Owner' | 'Driver') => {
    if (!pendingGoogleUser) return;
    setLoading(true);
    try {
      const res = await authAPI.setRole(role);
      if (res.success && res.user) {
        setShowRoleModal(false);
        setSuccessMsg(`Account registered as ${role}! Loading dashboard...`);
        setTimeout(() => {
          onLoginSuccess(res.user!);
        }, 500);
      } else {
        setErrorMsg(res.message || 'Failed to set account role.');
      }
    } catch {
      setErrorMsg('Error saving account role.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-slate-100 dark:bg-[#060910] text-slate-900 dark:text-slate-100 flex flex-col justify-between relative overflow-x-hidden selection:bg-emerald-500 selection:text-black transition-colors duration-200">
      {/* Ambient background glows */}
      <div className="absolute top-[-150px] left-1/2 -translate-x-1/2 w-[700px] h-[350px] bg-emerald-500/10 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-[-100px] left-[-100px] w-[400px] h-[400px] bg-teal-500/5 rounded-full blur-[120px] pointer-events-none" />

      {/* Top Header */}
      <header className="relative z-50 w-full max-w-6xl mx-auto px-6 py-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <AnimatedTractorLogo size="sm" showGlow={false} />
          <div>
            <h1 className="font-sora font-extrabold text-base text-slate-900 dark:text-white tracking-tight">
              {t.appTitle}
            </h1>
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold tracking-wide">
              {t.brandTag}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <LanguageSwitcher />

          {/* Theme Toggle Button on Login Screen */}
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-xl border transition-all text-xs flex items-center justify-center bg-white dark:bg-neutral-900 hover:bg-slate-100 dark:hover:bg-neutral-800 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 shadow-sm"
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-indigo-600" />
            )}
          </button>
        </div>
      </header>

      {/* Main Login Card */}
      <main className="relative z-0 w-full max-w-md mx-auto px-4 py-8">
        <div className="relative rounded-3xl bg-white dark:bg-neutral-900/90 border border-slate-200 dark:border-white/10 shadow-2xl backdrop-blur-xl p-6 sm:p-8 space-y-6 transition-colors">
          {/* Card Top Glow */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-1 bg-gradient-to-r from-transparent via-emerald-500 to-transparent" />

          {/* Card Header */}
          <div className="text-center space-y-1.5 pt-2">
            <h2 className="text-2xl font-black text-slate-900 dark:text-white font-sora tracking-tight">
              {mode === 'login' ? t.loginTitle : t.signupTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-neutral-400">
              {mode === 'login' ? t.loginSubtitle : t.signupSubtitle}
            </p>
          </div>

          {/* Mode Switcher Tabs */}
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-slate-100 dark:bg-black/40 border border-slate-200 dark:border-white/5 text-xs font-bold">
            <button
              type="button"
              onClick={() => handleModeChange('login')}
              className={`py-2 rounded-xl transition-all ${
                mode === 'login'
                  ? 'bg-emerald-500 text-neutral-950 shadow-md shadow-emerald-500/20'
                  : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.signIn}
            </button>
            <button
              type="button"
              onClick={() => handleModeChange('signup')}
              className={`py-2 rounded-xl transition-all ${
                mode === 'signup'
                  ? 'bg-emerald-500 text-neutral-950 shadow-md shadow-emerald-500/20'
                  : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.register}
            </button>
          </div>

          {/* Feedback alerts */}
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs flex items-center gap-2 animate-shake">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle className="w-4 h-4 shrink-0 text-emerald-500" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 uppercase tracking-wider mb-1">
                    {t.fullName}
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-neutral-400" />
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Ramesh Kumar"
                      required
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-neutral-950 border border-slate-300 dark:border-white/10 focus:border-emerald-500 text-slate-900 dark:text-white text-xs outline-none transition-all placeholder-slate-400 dark:placeholder-neutral-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 items-end">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 uppercase tracking-wider mb-1">
                      {t.roleCategory}
                    </label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as 'Driver' | 'Owner')}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-neutral-950 border border-slate-300 dark:border-white/10 focus:border-emerald-500 text-slate-900 dark:text-white text-xs outline-none"
                    >
                      <option value="Driver">{t.tractorDriver}</option>
                      <option value="Owner">{t.fleetOwner}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 uppercase tracking-wider mb-1">
                      {t.mobileNumber}
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 94433..."
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-neutral-950 border border-slate-300 dark:border-white/10 focus:border-emerald-500 text-slate-900 dark:text-white text-xs outline-none placeholder-slate-400 dark:placeholder-neutral-500"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 uppercase tracking-wider mb-1">
                {t.emailAddress}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-neutral-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operator@agriapp.in"
                  required
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-neutral-950 border border-slate-300 dark:border-white/10 focus:border-emerald-500 text-slate-900 dark:text-white text-xs outline-none transition-all placeholder-slate-400 dark:placeholder-neutral-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 uppercase tracking-wider mb-1">
                {t.password}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-neutral-400" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  required
                  minLength={6}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-neutral-950 border border-slate-300 dark:border-white/10 focus:border-emerald-500 text-slate-900 dark:text-white text-xs outline-none transition-all placeholder-slate-400 dark:placeholder-neutral-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-neutral-950 font-bold text-xs transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 disabled:opacity-50 mt-2 active:scale-[0.99]"
            >
              {loading ? (
                <div className="flex items-center justify-center gap-2">
                  <LeafRingLoader size={20} inheritColor={true} ariaLabel="Signing in" />
                  <span>{mode === 'login' ? 'Signing in...' : 'Registering...'}</span>
                </div>
              ) : (
                <>
                  <span>{mode === 'login' ? t.signIn : t.register}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            {/* Divider */}
            <div className="relative my-4">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200 dark:border-white/10" />
              </div>
              <div className="relative flex justify-center text-[10px] uppercase font-bold tracking-wider">
                <span className="bg-white dark:bg-neutral-900 px-3 text-slate-400 dark:text-neutral-500">
                  Or continue with
                </span>
              </div>
            </div>

            {/* Official Google Identity Services Sign In */}
            <GoogleSignInButton
              onSuccess={handleGoogleCredential}
              onError={handleGoogleError}
              loading={loading}
            />
          </form>

          {/* Toggle between Login and Signup */}
          <div className="text-center pt-2">
            {mode === 'login' ? (
              <p className="text-xs text-slate-500 dark:text-neutral-400">
                {t.dontHaveAccount}{' '}
                <button
                  type="button"
                  onClick={() => handleModeChange('signup')}
                  className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-500 font-bold transition-all underline underline-offset-2"
                >
                  {t.createOneNow}
                </button>
              </p>
            ) : (
              <p className="text-xs text-slate-500 dark:text-neutral-400">
                {t.alreadyRegistered}{' '}
                <button
                  type="button"
                  onClick={() => handleModeChange('login')}
                  className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-500 font-bold transition-all underline underline-offset-2"
                >
                  {t.signInHere}
                </button>
              </p>
            )}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 w-full max-w-6xl mx-auto px-6 py-4 text-center text-xs text-slate-500 dark:text-neutral-400">
        Agri-App Cloud Network • Fleet Edition
      </footer>

      {/* First-Time Google User Role Selection Modal */}
      <RoleSelectionModal
        isOpen={showRoleModal}
        userName={pendingGoogleUser?.name || 'Partner'}
        onSelectRole={handleRoleChosen}
        loading={loading}
      />
    </div>
  );
};
