'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useLanguage } from '@/context/LanguageContext';
import { LANGUAGES, Language } from '@/lib/translations';
import { Globe, Check, ChevronDown } from 'lucide-react';

interface LanguageSwitcherProps {
  compact?: boolean;
}

const SELECT_HEADER: Record<Language, string> = {
  en: 'Select Language',
  ta: 'மொழியைத் தேர்ந்தெடுக்கவும்',
  te: 'భాషను ఎంచుకోండి',
  kn: 'ಭಾಷೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ',
};

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({ compact = false }) => {
  const { lang, setLang } = useLanguage();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; right: number }>({ top: 0, right: 16 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const updatePosition = useCallback(() => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    setMenuPos({
      top: rect.bottom + 8,
      right: Math.max(12, window.innerWidth - rect.right),
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        buttonRef.current &&
        !buttonRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, updatePosition]);

  const currentOption = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];

  const dropdownMenu = (
    <div
      ref={menuRef}
      style={{ top: `${menuPos.top}px`, right: `${menuPos.right}px` }}
      className="fixed z-[99999] w-48 rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-white/15 shadow-2xl shadow-slate-900/15 dark:shadow-black/60 backdrop-blur-xl p-1.5 animate-fadeIn"
      role="menu"
      aria-label="Language options"
    >
      <div className="px-3 py-1.5 text-[10px] uppercase font-bold tracking-wider text-slate-400 dark:text-neutral-400 border-b border-slate-100 dark:border-white/5 mb-1">
        {SELECT_HEADER[lang] || SELECT_HEADER.en}
      </div>
      {LANGUAGES.map((item) => {
        const isSelected = item.code === lang;
        return (
          <button
            key={item.code}
            type="button"
            role="menuitemradio"
            aria-checked={isSelected}
            onClick={() => {
              setLang(item.code);
              setOpen(false);
            }}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all text-left ${
              isSelected
                ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                : 'text-slate-700 dark:text-neutral-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5'
            }`}
          >
            <div>
              <span className="block font-semibold text-slate-900 dark:text-white">
                {item.native}
              </span>
              <span className="text-[10px] text-slate-500 dark:text-neutral-400">
                {item.label}
              </span>
            </div>
            {isSelected && <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="relative inline-block text-left">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-neutral-900 hover:bg-slate-100 dark:hover:bg-neutral-800 border border-slate-200 dark:border-white/10 hover:border-emerald-500/40 text-xs font-semibold text-slate-800 dark:text-neutral-200 transition-all shadow-sm group ${
          compact ? 'px-2 py-1 text-[11px]' : ''
        }`}
        title="Change Language / மொழியை மாற்றவும்"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Globe className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 group-hover:rotate-12 transition-transform" />
        <span className="font-semibold text-slate-900 dark:text-white">{currentOption.native}</span>
        <ChevronDown
          className={`w-3 h-3 text-slate-400 dark:text-neutral-400 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && mounted && createPortal(dropdownMenu, document.body)}
    </div>
  );
};
