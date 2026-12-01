'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useLanguage } from '@/context/LanguageContext';
import { LANGUAGES, Language } from '@/lib/translations';
import { Globe, CheckCircle2, ChevronDown, X, Sparkles } from 'lucide-react';

interface LanguageSwitcherProps {
  compact?: boolean;
}

const LANGUAGE_DETAILS: Record<Language, { desc: string; badge: string }> = {
  en: { desc: 'English (Default)', badge: 'EN' },
  ta: { desc: 'தமிழ்நாடு & விவசாய பயன்பாடு', badge: 'த' },
  te: { desc: 'ఆంధ్రప్రదేశ్ & తెలంగాణ', badge: 'తె' },
  kn: { desc: 'ಕರ್ನಾಟಕ ಕೃಷಿ ಬಳಕೆ', badge: 'ಕ' },
};

const MODAL_STRINGS: Record<Language, { title: string; subtitle: string; tip: string }> = {
  en: {
    title: 'Select Language',
    subtitle: 'Choose your preferred language for bills, dashboard & settings',
    tip: 'Language updates immediately across all screens and invoices.',
  },
  ta: {
    title: 'மொழியைத் தேர்ந்தெடுக்கவும்',
    subtitle: 'ரசீதுகள், முகப்பு மற்றும் அமைப்புகளுக்கான மொழியைத் தேர்வுசெய்க',
    tip: 'தேர்வு செய்தவுடன் முழு பயன்பாடும் உடனடியாக தமிழில் மாறும்.',
  },
  te: {
    title: 'యాప్ భాషను ఎంచుకోండి',
    subtitle: 'బిల్లులు, డాష్‌బోర్డ్ మరియు సెట్టింగ్‌ల కోసం మీకు నచ్చిన భాషను ఎంచుకోండి',
    tip: 'ఎంపిక చేసిన వెంటనే అన్ని స్క్రీన్‌లు మరియు బిల్లులు అప్‌డేట్ అవుతాయి.',
  },
  kn: {
    title: 'ಅಪ್ಲಿಕೇಶನ್ ಭಾಷೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ',
    subtitle: 'ಬಿಲ್ಲುಗಳು, ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ಮತ್ತು ಸೆಟ್ಟಿಂಗ್‌ಗಳಿಗಾಗಿ ನಿಮ್ಮ ಆದ್ಯತೆಯ ಭಾಷೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ',
    tip: 'ಆಯ್ಕೆ ಮಾಡಿದ ತಕ್ಷಣ ಎಲ್ಲಾ ಪರದೆಗಳು ಮತ್ತು ಬಿಲ್‌ಗಳು ನವೀಕರಿಸಲ್ಪಡುತ್ತವೆ.',
  },
};

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({ compact = false }) => {
  const { lang, setLang } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Lock background scrolling and allow Escape key to close popup
  useEffect(() => {
    if (isOpen) {
      const origOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') setIsOpen(false);
      };
      window.addEventListener('keydown', handleKeyDown);

      return () => {
        document.body.style.overflow = origOverflow;
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [isOpen]);

  const currentOption = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];
  const strings = MODAL_STRINGS[lang] || MODAL_STRINGS.en;

  const modalPopup = (
    <div
      onClick={() => setIsOpen(false)}
      className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-900/45 dark:bg-black/80 backdrop-blur-md animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-label="Select Language Modal"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-sm rounded-3xl bg-white dark:bg-neutral-900/98 border border-slate-200 dark:border-white/15 shadow-2xl shadow-slate-900/15 dark:shadow-emerald-950/60 overflow-hidden p-5 sm:p-6 space-y-5 animate-scaleUp text-slate-900 dark:text-white transition-colors"
      >
        {/* Top laser glow accent */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-1 bg-gradient-to-r from-transparent via-emerald-500 to-transparent" />

        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 dark:bg-emerald-500/20 border border-emerald-500/30 dark:border-emerald-500/40 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0 shadow-inner">
              <Globe className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
                {strings.title}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-neutral-400 leading-snug">
                {strings.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/15 text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white transition-all border border-slate-200 dark:border-white/10 shrink-0"
            title="Close / மூடு"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4 Large Touch-Friendly Language Cards */}
        <div className="grid grid-cols-1 gap-2.5">
          {LANGUAGES.map((item) => {
            const isSelected = item.code === lang;
            const details = LANGUAGE_DETAILS[item.code];

            return (
              <button
                key={item.code}
                type="button"
                onClick={() => {
                  setLang(item.code);
                  setIsOpen(false);
                }}
                className={`w-full flex items-center justify-between p-3.5 rounded-2xl border transition-all text-left group active:scale-[0.99] ${
                  isSelected
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500 ring-2 ring-emerald-500/30 dark:ring-emerald-500/40 shadow-md shadow-emerald-500/10'
                    : 'bg-slate-50 hover:bg-emerald-50/60 dark:bg-white/5 dark:hover:bg-white/10 border-slate-200 dark:border-white/10 hover:border-emerald-500/40'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs transition-colors shrink-0 ${
                      isSelected
                        ? 'bg-emerald-500 text-white dark:text-neutral-950 shadow-md shadow-emerald-500/30 font-black'
                        : 'bg-white dark:bg-white/10 border border-slate-200 dark:border-transparent text-slate-700 dark:text-neutral-300 group-hover:bg-emerald-100 dark:group-hover:bg-white/20 group-hover:text-emerald-700 dark:group-hover:text-white'
                    }`}
                  >
                    {details.badge}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-300 transition-colors">
                        {item.native}
                      </span>
                      {isSelected && (
                        <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-md bg-emerald-500/15 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                          Active
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-neutral-400 block leading-tight">
                      {item.label} • {details.desc}
                    </span>
                  </div>
                </div>

                <div className="shrink-0 ml-2">
                  {isSelected ? (
                    <div className="w-6 h-6 rounded-full bg-emerald-500 flex items-center justify-center text-white dark:text-neutral-950 shadow-md shadow-emerald-500/30">
                      <CheckCircle2 className="w-4 h-4 text-white dark:text-neutral-950" />
                    </div>
                  ) : (
                    <div className="w-5 h-5 rounded-full border border-slate-300 dark:border-white/20 group-hover:border-emerald-500/50 transition-colors" />
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer info pill */}
        <div className="pt-2.5 border-t border-slate-200 dark:border-white/5 flex items-center gap-2 text-[11px] text-slate-500 dark:text-neutral-400">
          <Sparkles className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
          <span className="leading-tight">{strings.tip}</span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-neutral-900 hover:bg-slate-100 dark:hover:bg-neutral-800 border border-slate-200 dark:border-white/10 hover:border-emerald-500/50 text-xs font-semibold text-slate-800 dark:text-neutral-200 transition-all shadow-sm group active:scale-95 ${
          compact ? 'px-2 py-1 text-[11px]' : ''
        }`}
        title="Select Language / மொழியைத் தேர்ந்தெடுக்கவும்"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
      >
        <Globe className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 group-hover:rotate-12 transition-transform" />
        <span className="font-semibold text-slate-900 dark:text-white">
          {currentOption.native}
        </span>
        <ChevronDown className="w-3 h-3 text-slate-400 dark:text-neutral-400 group-hover:text-emerald-500 transition-colors" />
      </button>

      {isOpen && mounted && createPortal(modalPopup, document.body)}
    </>
  );
};
