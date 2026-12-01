'use client';

import React, { useState } from 'react';
import { Tractor, Users, ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';

interface RoleSelectionModalProps {
  isOpen: boolean;
  userName: string;
  onSelectRole: (role: 'Owner' | 'Driver') => void;
  loading?: boolean;
}

export const RoleSelectionModal: React.FC<RoleSelectionModalProps> = ({
  isOpen,
  userName,
  onSelectRole,
  loading = false,
}) => {
  const [selectedRole, setSelectedRole] = useState<'Owner' | 'Driver'>('Owner');

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-900/45 dark:bg-black/80 backdrop-blur-md animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-label="Choose Your Role"
    >
      <div className="relative w-full max-w-lg rounded-3xl bg-white dark:bg-neutral-900/98 border border-slate-200 dark:border-white/15 shadow-2xl shadow-slate-900/15 dark:shadow-emerald-950/60 overflow-hidden p-6 sm:p-8 space-y-6 text-slate-900 dark:text-white animate-scaleUp transition-colors">
        {/* Top laser beam accent */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-1 bg-gradient-to-r from-transparent via-emerald-500 to-transparent" />

        {/* Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 dark:bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-xs font-bold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Google Authentication Verified</span>
          </div>

          <h2 className="text-2xl font-black text-slate-900 dark:text-white font-sora tracking-tight">
            Welcome, {userName}!
          </h2>
          <p className="text-xs text-slate-500 dark:text-neutral-400 max-w-md mx-auto leading-relaxed">
            Please choose your role to configure your personalized tractor operations dashboard.
          </p>
        </div>

        {/* 2 Role Choice Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Fleet Owner Card */}
          <button
            type="button"
            onClick={() => setSelectedRole('Owner')}
            className={`p-5 rounded-2xl border text-left transition-all relative flex flex-col justify-between group active:scale-[0.98] ${
              selectedRole === 'Owner'
                ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500 ring-2 ring-emerald-500/30 dark:ring-emerald-500/40 shadow-lg shadow-emerald-500/10'
                : 'bg-slate-50 hover:bg-emerald-50/50 dark:bg-white/5 dark:hover:bg-white/10 border-slate-200 dark:border-white/10 hover:border-emerald-500/40'
            }`}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-colors ${
                    selectedRole === 'Owner'
                      ? 'bg-emerald-500 text-white dark:text-neutral-950 shadow-md shadow-emerald-500/30'
                      : 'bg-white dark:bg-white/10 border border-slate-200 dark:border-transparent text-slate-700 dark:text-neutral-300 group-hover:bg-emerald-100 dark:group-hover:bg-white/20 group-hover:text-emerald-700 dark:group-hover:text-white'
                  }`}
                >
                  <Tractor className="w-6 h-6" />
                </div>
                {selectedRole === 'Owner' && (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                )}
              </div>

              <div>
                <h3 className="font-sora font-extrabold text-base text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-300 transition-colors">
                  Tractor Owner
                </h3>
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                  விவசாய உபகரண உரிமையாளர்
                </p>
              </div>

              <p className="text-xs text-slate-500 dark:text-neutral-400 leading-snug">
                Fleet management, driver dispatch, wage ledgers, and revenue telemetry.
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-200 dark:border-white/5 text-[10px] text-slate-500 dark:text-neutral-400 font-medium">
              ✓ Full Owner AI Hub Access
            </div>
          </button>

          {/* Tractor Driver Card */}
          <button
            type="button"
            onClick={() => setSelectedRole('Driver')}
            className={`p-5 rounded-2xl border text-left transition-all relative flex flex-col justify-between group active:scale-[0.98] ${
              selectedRole === 'Driver'
                ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500 ring-2 ring-emerald-500/30 dark:ring-emerald-500/40 shadow-lg shadow-emerald-500/10'
                : 'bg-slate-50 hover:bg-emerald-50/50 dark:bg-white/5 dark:hover:bg-white/10 border-slate-200 dark:border-white/10 hover:border-emerald-500/40'
            }`}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-colors ${
                    selectedRole === 'Driver'
                      ? 'bg-emerald-500 text-white dark:text-neutral-950 shadow-md shadow-emerald-500/30'
                      : 'bg-white dark:bg-white/10 border border-slate-200 dark:border-transparent text-slate-700 dark:text-neutral-300 group-hover:bg-emerald-100 dark:group-hover:bg-white/20 group-hover:text-emerald-700 dark:group-hover:text-white'
                  }`}
                >
                  <Users className="w-6 h-6" />
                </div>
                {selectedRole === 'Driver' && (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                )}
              </div>

              <div>
                <h3 className="font-sora font-extrabold text-base text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-300 transition-colors">
                  Tractor Driver
                </h3>
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                  டிராக்டர் ஓட்டுநர்
                </p>
              </div>

              <p className="text-xs text-slate-500 dark:text-neutral-400 leading-snug">
                Digital acre & duration timer, field work invoices, and diesel logging.
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-200 dark:border-white/5 text-[10px] text-slate-500 dark:text-neutral-400 font-medium">
              ✓ Work Timer & WhatsApp Invoices
            </div>
          </button>
        </div>

        {/* Action Button */}
        <button
          type="button"
          disabled={loading}
          onClick={() => onSelectRole(selectedRole)}
          className="w-full py-3.5 px-6 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-white dark:text-neutral-950 font-extrabold text-sm transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 disabled:opacity-50 active:scale-[0.99]"
        >
          <span>{loading ? 'Configuring Account...' : `Continue as ${selectedRole}`}</span>
          <ArrowRight className="w-4 h-4" />
        </button>

        <p className="text-[11px] text-center text-slate-500 dark:text-neutral-500">
          You can always switch machinery modes anytime in the application settings.
        </p>
      </div>
    </div>
  );
};
