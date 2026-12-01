'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { AiChatHistoryItem, AiChatReply, User, WorkNoteItem } from '@/types';
import { aiChatAPI } from '@/lib/api';
import {
  Send,
  Mic,
  MicOff,
  BookmarkPlus,
  BookmarkCheck,
  AlertTriangle,
  RotateCcw,
  History,
  FileText,
  Sparkles,
  Plus,
  Trash2,
  X,
  Tractor,
  Layers,
  Sprout,
  IndianRupee,
  ShieldCheck,
} from 'lucide-react';

interface AiChatSectionProps {
  currentUser: User;
  addToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant' | 'error';
  questionText?: string;
  content: string;
  reply?: AiChatReply;
  savedToNotes?: boolean;
  savingNote?: boolean;
  retryPayload?: {
    question: string;
  };
  timestamp: string;
}

const CROPS = [
  { value: 'Paddy', en: 'Paddy', ta: 'நெல் (Paddy)' },
  { value: 'Sugarcane', en: 'Sugarcane', ta: 'கரும்பு (Sugarcane)' },
  { value: 'Groundnut', en: 'Groundnut', ta: 'நிலக்கடலை (Groundnut)' },
  { value: 'Cotton', en: 'Cotton', ta: 'பருத்தி (Cotton)' },
  { value: 'Turmeric', en: 'Turmeric', ta: 'மஞ்சள் (Turmeric)' },
  { value: 'Maize', en: 'Maize', ta: 'மக்காச்சோளம் (Maize)' },
];

const SOILS = [
  { value: 'Red', en: 'Red Soil', ta: 'செம்மண் (Red)' },
  { value: 'Black', en: 'Black Soil', ta: 'கரிசல் மண் (Black)' },
  { value: 'Sandy', en: 'Sandy Soil', ta: 'மணல் மண் (Sandy)' },
  { value: 'Clay', en: 'Clay Soil', ta: 'களிமண் (Clay)' },
];

const IMPLEMENTS = [
  { value: 'Rotavator', en: 'Rotavator', ta: 'ரோட்டாவேட்டர் (Rotavator)' },
  { value: 'Spring Cultivator', en: 'Spring Cultivator', ta: 'ஸ்பிரிங் கலப்பை' },
  { value: 'Disc Cultivator', en: 'Disc Cultivator', ta: 'டிஸ்க் கலப்பை' },
  { value: 'Harvester', en: 'Harvester', ta: 'அறுவடை இயந்திரம்' },
];

const SUGGESTIONS = {
  en: [
    {
      title: 'Diesel & RPM Optimization',
      prompt: 'What is the best tractor gear and RPM to save diesel with this implement?',
      tag: 'Fuel Saver',
    },
    {
      title: 'Per-Acre & Hourly Billing Rate',
      prompt: 'What fair ₹ billing rate should I charge per hour or per acre right now?',
      tag: 'Billing ₹',
    },
    {
      title: 'Land Prep & Soil Depth',
      prompt: 'How many passes and what ploughing depth work best for this crop and soil?',
      tag: 'Field Guide',
    },
    {
      title: 'Implement Maintenance Check',
      prompt: 'What blades, oil, and safety checks should I inspect before field duty today?',
      tag: 'Safety',
    },
  ],
  ta: [
    {
      title: 'டீசல் சிக்கனம் & RPM அளவு',
      prompt: 'இந்த கலப்பைக்கு டீசல் மிச்சப்படுத்த சிறந்த கியர் மற்றும் RPM எவ்வளவு?',
      tag: 'டீசல் சேமிப்பு',
    },
    {
      title: 'மணி & ஏக்கர் வாடகை கட்டணம்',
      prompt: 'இந்த பயிர் மற்றும் மண்ணிற்கு ஒரு மணி நேரம் அல்லது ஏக்கருக்கு எவ்வளவு ₹ வாடகை வசூலிக்கலாம்?',
      tag: 'வாடகை ₹',
    },
    {
      title: 'உழவு ஆழம் & சால் எண்ணிக்கை',
      prompt: 'இந்த பயிருக்கு எத்தனை முறை உழவு செய்ய வேண்டும் மற்றும் எவ்வளவு ஆழம் சிறந்தது?',
      tag: 'உழவு வழிகாட்டி',
    },
    {
      title: 'இயந்திர பராமரிப்பு & பாதுகாப்பு',
      prompt: 'இன்று வயலுக்கு செல்லும் முன் பிளேடு, ஆயில் மற்றும் பாதுகாப்பு சோதனைகள் என்ன?',
      tag: 'பாதுகாப்பு',
    },
  ],
};

export const AiChatSection: React.FC<AiChatSectionProps> = ({ currentUser, addToast }) => {
  const [chatLang, setChatLang] = useState<'en' | 'ta'>('en');
  const [crop, setCrop] = useState<string>('Paddy');
  const [soil, setSoil] = useState<string>('Red');
  const [implement, setImplement] = useState<string>('Rotavator');

  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [inputText, setInputText] = useState<string>('');
  const [isThinking, setIsThinking] = useState<boolean>(false);
  const [isListening, setIsListening] = useState<boolean>(false);

  // Saved MongoDB drawers (aiChats history & workNotes)
  const [drawerOpen, setDrawerOpen] = useState<'history' | 'notes' | null>(null);
  const [chatHistoryList, setChatHistoryList] = useState<AiChatHistoryItem[]>([]);
  const [workNotesList, setWorkNotesList] = useState<WorkNoteItem[]>([]);
  const [loadingDrawer, setLoadingDrawer] = useState<boolean>(false);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  const isTa = chatLang === 'ta';

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking]);

  const loadDrawerData = useCallback(async (panel: 'history' | 'notes') => {
    setLoadingDrawer(true);
    try {
      if (panel === 'history') {
        const items = await aiChatAPI.getHistory();
        setChatHistoryList(items);
      } else {
        const notes = await aiChatAPI.getWorkNotes();
        setWorkNotesList(notes);
      }
    } finally {
      setLoadingDrawer(false);
    }
  }, []);

  const toggleDrawer = (panel: 'history' | 'notes') => {
    if (drawerOpen === panel) {
      setDrawerOpen(null);
    } else {
      setDrawerOpen(panel);
      loadDrawerData(panel);
    }
  };

  // Send question (supports text input, suggestion cards, follow-up chips, and retry)
  const sendQuestion = async (rawQuestion: string, replaceErrorId?: string) => {
    const cleanQ = rawQuestion.trim();
    if (!cleanQ || isThinking) return;

    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    // Capture last 4 valid messages for context before appending the new turn
    const recentHistory = messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .slice(-4)
      .map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.role === 'assistant' && m.reply ? m.reply.answer : m.content,
      }));

    if (replaceErrorId) {
      setMessages((prev) => prev.filter((m) => m.id !== replaceErrorId));
    } else {
      const userMsg: ChatTurn = {
        id: `usr_${Date.now()}`,
        role: 'user',
        content: cleanQ,
        timestamp: nowTime,
      };
      setMessages((prev) => [...prev, userMsg]);
      setInputText('');
    }

    setIsThinking(true);

    try {
      const res = await aiChatAPI.ask({
        question: cleanQ,
        crop,
        soil,
        implement,
        language: chatLang,
        history: recentHistory,
      });

      if (res.success && res.reply) {
        const aiMsg: ChatTurn = {
          id: res.chatId || `ai_${Date.now()}`,
          role: 'assistant',
          questionText: cleanQ,
          content: res.reply.answer,
          reply: res.reply,
          savedToNotes: false,
          timestamp: nowTime,
        };
        setMessages((prev) => [...prev, aiMsg]);
      } else {
        throw new Error(res.message || 'Unable to get AI answer.');
      }
    } catch (err: any) {
      const errMsg: ChatTurn = {
        id: `err_${Date.now()}`,
        role: 'error',
        content:
          err?.message ||
          (isTa
            ? 'மன்னிக்கவும், AI பதிலை பெற முடியவில்லை. மீண்டும் முயற்சிக்கவும்.'
            : 'Sorry, could not reach the AI advisor right now. Please tap Retry.'),
        retryPayload: { question: cleanQ },
        timestamp: nowTime,
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      setIsThinking(false);
    }
  };

  // Save AI answer to MongoDB workNotes
  const handleSaveToWorkNotes = async (turn: ChatTurn) => {
    if (!turn.reply || turn.savedToNotes || turn.savingNote) return;

    setMessages((prev) =>
      prev.map((m) => (m.id === turn.id ? { ...m, savingNote: true } : m))
    );

    try {
      await aiChatAPI.saveWorkNote({
        question: turn.questionText || `${crop} • ${implement}`,
        answer: turn.reply.answer,
        crop,
        soil,
        implement,
        cost: turn.reply.cost,
      });

      setMessages((prev) =>
        prev.map((m) => (m.id === turn.id ? { ...m, savedToNotes: true, savingNote: false } : m))
      );
      addToast?.(isTa ? 'வேலை குறிப்பில் சேமிக்கப்பட்டது!' : 'Saved to Work Notes!', 'success');
      if (drawerOpen === 'notes') loadDrawerData('notes');
    } catch (err: any) {
      setMessages((prev) =>
        prev.map((m) => (m.id === turn.id ? { ...m, savingNote: false } : m))
      );
      addToast?.(err?.message || 'Failed to save work note.', 'error');
    }
  };

  // Load a past MongoDB chat back into view
  const handleOpenHistoryItem = (item: AiChatHistoryItem) => {
    setCrop(item.crop || 'Paddy');
    setSoil(item.soil || 'Red');
    setImplement(item.implement || 'Rotavator');
    if (item.language === 'en' || item.language === 'ta') {
      setChatLang(item.language);
    }
    const timeLabel = item.createdAt
      ? new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '';
    setMessages([
      {
        id: `hist_u_${item._id || Date.now()}`,
        role: 'user',
        content: item.question,
        timestamp: timeLabel,
      },
      {
        id: `hist_a_${item._id || Date.now()}`,
        role: 'assistant',
        questionText: item.question,
        content: item.reply.answer,
        reply: item.reply,
        timestamp: timeLabel,
      },
    ]);
    setDrawerOpen(null);
  };

  const handleDeleteHistory = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const ok = await aiChatAPI.deleteHistory(id);
    if (ok) {
      setChatHistoryList((prev) => prev.filter((item) => item._id !== id));
    }
  };

  // Voice Input using Web Speech API (en-IN or ta-IN)
  const toggleVoiceInput = () => {
    if (typeof window === 'undefined') return;

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      addToast?.(
        isTa
          ? 'இந்த பிரவுசரில் குரல் உள்ளீடு ஆதரிக்கப்படவில்லை.'
          : 'Voice input is not supported in this browser. Try Chrome.',
        'info'
      );
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = chatLang === 'ta' ? 'ta-IN' : 'en-IN';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => setIsListening(true);
      recognition.onend = () => setIsListening(false);
      recognition.onerror = () => {
        setIsListening(false);
        addToast?.(
          isTa ? 'மைக்ரோஃபோன் அனுமதி கிடைக்கவில்லை.' : 'Could not access microphone.',
          'error'
        );
      };
      recognition.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript;
        if (transcript) {
          setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  const activeSuggestions = SUGGESTIONS[chatLang];

  return (
    <div className="flex flex-col h-[calc(100vh-8.5rem)] md:h-[calc(100vh-3.5rem)] max-w-5xl mx-auto font-sora relative">
      {/* ══════════════════════════════════════════════════════════════════
          1. FUTURISTIC 2060 HEADER (Breathing Orb, Title, EN/தமிழ் Toggle)
          ══════════════════════════════════════════════════════════════════ */}
      <div className="rounded-3xl bg-white/95 dark:bg-neutral-900/90 border border-emerald-200/80 dark:border-emerald-500/20 shadow-sm backdrop-blur-xl p-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 shrink-0 relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-emerald-400 via-green-300 to-emerald-500 opacity-80" />

        {/* Left: Breathing Green Orb + Title */}
        <div className="flex items-center gap-3.5">
          <div className="relative flex items-center justify-center w-11 h-11 shrink-0">
            <div className="w-11 h-11 rounded-full bg-gradient-to-tr from-emerald-600 via-emerald-400 to-lime-300 animate-orb-breathe flex items-center justify-center shadow-lg shadow-emerald-500/30">
              <div className="w-4 h-4 rounded-full bg-white/90 blur-[1px]" />
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-green-400 border-2 border-white dark:border-neutral-900 animate-pulse" />
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                AI Chat
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-500/30">
                2062 Expert
              </span>
            </div>
            <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
              {isTa ? 'உங்கள் விவசாய & டிராக்டர் நிபுணர்' : 'Your farm & tractor expert'}
            </p>
          </div>
        </div>

        {/* Right: History, Work Notes, New Chat & EN / தமிழ் Toggle */}
        <div className="flex items-center gap-2 flex-wrap">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20 border border-emerald-200 dark:border-emerald-500/25 text-xs font-semibold text-emerald-700 dark:text-emerald-300 transition-all"
              title={isTa ? 'புதிய உரையாடல்' : 'Start New Chat'}
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isTa ? 'புதியது' : 'New Chat'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => toggleDrawer('history')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all ${
              drawerOpen === 'history'
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                : 'bg-slate-50 hover:bg-emerald-50 dark:bg-white/5 dark:hover:bg-emerald-500/10 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isTa ? 'வரலாறு' : 'History'}</span>
          </button>

          <button
            type="button"
            onClick={() => toggleDrawer('notes')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all ${
              drawerOpen === 'notes'
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                : 'bg-slate-50 hover:bg-emerald-50 dark:bg-white/5 dark:hover:bg-emerald-500/10 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isTa ? 'குறிப்புகள்' : 'Work Notes'}</span>
          </button>

          {/* EN / தமிழ் Segmented Toggle */}
          <div className="flex items-center p-0.5 rounded-xl bg-emerald-50 dark:bg-neutral-950 border border-emerald-200 dark:border-emerald-500/30">
            <button
              type="button"
              onClick={() => setChatLang('en')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                chatLang === 'en'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-white/5'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setChatLang('ta')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                chatLang === 'ta'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-white/5'
              }`}
            >
              தமிழ்
            </button>
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════════
          2. FARM CONTEXT BAR (Crop, Soil, Implement Dropdowns)
          ══════════════════════════════════════════════════════════════════ */}
      <div className="mt-2.5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-500/20 p-2.5 sm:px-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5 shrink-0">
        {/* Crop Dropdown */}
        <label className="flex items-center gap-2 bg-white dark:bg-neutral-900 border border-emerald-200/70 dark:border-emerald-500/20 rounded-xl px-3 py-1.5 shadow-xs">
          <Sprout className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <div className="flex-1 min-w-0">
            <span className="block text-[9px] uppercase font-bold tracking-wider text-emerald-600 dark:text-emerald-400">
              {isTa ? 'பயிர் (Crop)' : 'Crop'}
            </span>
            <select
              value={crop}
              onChange={(e) => setCrop(e.target.value)}
              className="w-full bg-transparent text-xs font-bold text-slate-900 dark:text-white outline-none cursor-pointer"
            >
              {CROPS.map((c) => (
                <option key={c.value} value={c.value} className="bg-white dark:bg-neutral-900 text-slate-900 dark:text-white">
                  {isTa ? c.ta : c.en}
                </option>
              ))}
            </select>
          </div>
        </label>

        {/* Soil Dropdown */}
        <label className="flex items-center gap-2 bg-white dark:bg-neutral-900 border border-emerald-200/70 dark:border-emerald-500/20 rounded-xl px-3 py-1.5 shadow-xs">
          <Layers className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <div className="flex-1 min-w-0">
            <span className="block text-[9px] uppercase font-bold tracking-wider text-emerald-600 dark:text-emerald-400">
              {isTa ? 'மண் வகை (Soil)' : 'Soil'}
            </span>
            <select
              value={soil}
              onChange={(e) => setSoil(e.target.value)}
              className="w-full bg-transparent text-xs font-bold text-slate-900 dark:text-white outline-none cursor-pointer"
            >
              {SOILS.map((s) => (
                <option key={s.value} value={s.value} className="bg-white dark:bg-neutral-900 text-slate-900 dark:text-white">
                  {isTa ? s.ta : s.en}
                </option>
              ))}
            </select>
          </div>
        </label>

        {/* Implement Dropdown */}
        <label className="flex items-center gap-2 bg-white dark:bg-neutral-900 border border-emerald-200/70 dark:border-emerald-500/20 rounded-xl px-3 py-1.5 shadow-xs">
          <Tractor className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <div className="flex-1 min-w-0">
            <span className="block text-[9px] uppercase font-bold tracking-wider text-emerald-600 dark:text-emerald-400">
              {isTa ? 'கலப்பை / கருவி (Implement)' : 'Implement'}
            </span>
            <select
              value={implement}
              onChange={(e) => setImplement(e.target.value)}
              className="w-full bg-transparent text-xs font-bold text-slate-900 dark:text-white outline-none cursor-pointer"
            >
              {IMPLEMENTS.map((imp) => (
                <option key={imp.value} value={imp.value} className="bg-white dark:bg-neutral-900 text-slate-900 dark:text-white">
                  {isTa ? imp.ta : imp.en}
                </option>
              ))}
            </select>
          </div>
        </label>
      </div>

      {/* ══════════════════════════════════════════════════════════════════
          3. MAIN WORKSPACE (Chat Stream OR Empty State + History Drawer)
          ══════════════════════════════════════════════════════════════════ */}
      <div className="flex-1 min-h-0 mt-2.5 flex gap-3 relative overflow-hidden">
        {/* Main Chat Feed */}
        <div className="flex-1 rounded-3xl bg-white/90 dark:bg-neutral-900/75 border border-emerald-200/70 dark:border-white/10 shadow-sm backdrop-blur-xl p-4 sm:p-6 overflow-y-auto no-scrollbar flex flex-col">
          {messages.length === 0 ? (
            /* ── EMPTY STATE (Big Breathing Orb + Heading + 4 Suggestion Cards) ── */
            <div className="my-auto py-4 flex flex-col items-center text-center max-w-2xl mx-auto w-full space-y-6">
              <div className="relative flex items-center justify-center">
                {/* 2062 Orbit Ring */}
                <div className="absolute w-32 h-32 rounded-full border border-dashed border-emerald-400/50 animate-hud-cw pointer-events-none" />
                <div className="absolute w-28 h-28 rounded-full border border-emerald-300/40 animate-hud-ccw pointer-events-none" />
                {/* Big Breathing Green Orb */}
                <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-emerald-600 via-emerald-400 to-lime-300 animate-orb-breathe flex items-center justify-center shadow-2xl shadow-emerald-500/35">
                  <Sparkles className="w-8 h-8 text-white drop-shadow" />
                </div>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                  {isTa ? 'உங்கள் விவசாயம் பற்றி எதுவும் கேளுங்கள்' : 'Ask anything about your farm'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-neutral-400 max-w-md mx-auto">
                  {isTa
                    ? `${currentUser.name || 'விவசாயி'}, ${crop}, ${soil} மண் மற்றும் ${implement} தொடர்பான உடனடி ஆலோசனைகளைப் பெறுங்கள்.`
                    : `Instant tractor, diesel, implement & crop guidance tailored for ${crop}, ${soil} soil, and ${implement}.`}
                </p>
              </div>

              {/* 4 Suggestion Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full text-left">
                {activeSuggestions.map((card, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => sendQuestion(card.prompt)}
                    className="p-4 rounded-2xl bg-emerald-50/70 hover:bg-emerald-100/80 dark:bg-emerald-950/30 dark:hover:bg-emerald-900/40 border border-emerald-200/80 dark:border-emerald-500/25 hover:border-emerald-400 transition-all group shadow-xs active:scale-[0.99] flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200 group-hover:text-emerald-700 dark:group-hover:text-white">
                        {card.title}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-white dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 shrink-0">
                        {card.tag}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-neutral-400 leading-snug">
                      {card.prompt}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            /* ── CHAT STREAM ── */
            <div className="space-y-5">
              {messages.map((msg) => {
                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl rounded-tr-sm bg-gradient-to-br from-emerald-600 via-emerald-500 to-green-500 text-white px-4 py-3 shadow-md shadow-emerald-500/20">
                        <p className="text-xs sm:text-sm font-medium leading-relaxed whitespace-pre-wrap">
                          {msg.content}
                        </p>
                        <div className="mt-1.5 flex items-center justify-end gap-2 text-[10px] text-emerald-100/90">
                          <span>{crop} • {implement}</span>
                          <span>•</span>
                          <span>{msg.timestamp}</span>
                        </div>
                      </div>
                    </div>
                  );
                }

                if (msg.role === 'error') {
                  return (
                    <div key={msg.id} className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-full bg-amber-100 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-500/40 flex items-center justify-center shrink-0 mt-1">
                        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      </div>
                      <div className="rounded-2xl rounded-tl-sm bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-500/30 p-4 max-w-lg space-y-2.5">
                        <p className="text-xs font-medium text-amber-900 dark:text-amber-200 leading-relaxed">
                          {msg.content}
                        </p>
                        {msg.retryPayload && (
                          <button
                            type="button"
                            onClick={() => sendQuestion(msg.retryPayload!.question, msg.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all shadow-sm"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>{isTa ? 'மீண்டும் முயற்சி' : 'Retry'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                }

                // AI Structured Answer Card (Green Left Border)
                const reply = msg.reply;
                if (!reply) return null;

                return (
                  <div key={msg.id} className="flex items-start gap-3">
                    {/* Small Breathing Orb Avatar */}
                    <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-emerald-600 to-lime-400 animate-orb-breathe flex items-center justify-center shrink-0 mt-1 shadow-md shadow-emerald-500/25">
                      <Sparkles className="w-4 h-4 text-white" />
                    </div>

                    <div className="flex-1 max-w-2xl rounded-2xl rounded-tl-sm bg-white dark:bg-neutral-950/90 border border-emerald-200/80 dark:border-white/10 border-l-4 border-l-emerald-500 shadow-sm p-4 sm:p-5 space-y-4">
                      {/* 1. Direct Answer (1-2 sentences) */}
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white leading-relaxed">
                        {reply.answer}
                      </p>

                      {/* 2. STEPS: Numbered List (max 5) */}
                      {reply.steps && reply.steps.length > 0 && (
                        <div className="space-y-2 pt-1">
                          <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                            {isTa ? 'செய்ய வேண்டிய படிகள் (STEPS):' : 'STEPS:'}
                          </div>
                          <ol className="space-y-1.5">
                            {reply.steps.slice(0, 5).map((step, idx) => (
                              <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 leading-snug">
                                <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-extrabold text-[10px] flex items-center justify-center shrink-0 border border-emerald-300/60 dark:border-emerald-500/30">
                                  {idx + 1}
                                </span>
                                <span className="pt-0.5">{step}</span>
                              </li>
                            ))}
                          </ol>
                        </div>
                      )}

                      {/* 3. ROUGH COST (₹ Pill) + 6. + Work Notes Button */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300/70 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold">
                          <IndianRupee className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span className="text-[10px] uppercase tracking-wider opacity-80">
                            {isTa ? 'தோராய செலவு:' : 'ROUGH COST:'}
                          </span>
                          <span>{reply.cost}</span>
                        </div>

                        <button
                          type="button"
                          disabled={msg.savedToNotes || msg.savingNote}
                          onClick={() => handleSaveToWorkNotes(msg)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                            msg.savedToNotes
                              ? 'bg-emerald-600 text-white border-emerald-600 cursor-default'
                              : 'bg-white hover:bg-emerald-50 dark:bg-neutral-900 dark:hover:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/30 active:scale-95'
                          }`}
                        >
                          {msg.savedToNotes ? (
                            <>
                              <BookmarkCheck className="w-3.5 h-3.5" />
                              <span>{isTa ? 'சேமிக்கப்பட்டது' : 'Saved'}</span>
                            </>
                          ) : (
                            <>
                              <BookmarkPlus className="w-3.5 h-3.5" />
                              <span>
                                {msg.savingNote
                                  ? '...'
                                  : isTa
                                  ? '+ வேலை குறிப்பு'
                                  : '+ Work notes'}
                              </span>
                            </>
                          )}
                        </button>
                      </div>

                      {/* 4. Yellow Warning Box (Safety or Dose Cautions) */}
                      {reply.warning && (
                        <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/30 px-3.5 py-2.5 flex items-start gap-2.5 text-amber-900 dark:text-amber-200">
                          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                          <p className="text-[11px] font-medium leading-snug">{reply.warning}</p>
                        </div>
                      )}

                      {/* 5. Confidence Bar */}
                      <div className="space-y-1 pt-0.5">
                        <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 dark:text-neutral-400">
                          <span className="flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3 text-emerald-500" />
                            {isTa ? 'நம்பகத்தன்மை' : 'AI Confidence'}
                          </span>
                          <span className="text-emerald-700 dark:text-emerald-400">
                            {reply.confidence}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-emerald-100 dark:bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-green-400 transition-all duration-500"
                            style={{ width: `${reply.confidence}%` }}
                          />
                        </div>
                      </div>

                      {/* 7. Up to 3 Follow-Up Question Chips */}
                      {reply.followups && reply.followups.length > 0 && (
                        <div className="pt-2 border-t border-slate-100 dark:border-white/5 flex flex-wrap gap-1.5">
                          {reply.followups.slice(0, 3).map((q, idx) => (
                            <button
                              key={idx}
                              type="button"
                              disabled={isThinking}
                              onClick={() => sendQuestion(q)}
                              className="px-3 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20 border border-emerald-200/80 dark:border-emerald-500/25 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 transition-all text-left disabled:opacity-50"
                            >
                              {q}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Bouncing Dots Thinking State */}
              {isThinking && (
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-emerald-600 to-lime-400 animate-orb-breathe flex items-center justify-center shrink-0 shadow-md">
                    <Sparkles className="w-4 h-4 text-white" />
                  </div>
                  <div className="rounded-2xl rounded-tl-sm bg-emerald-50/90 dark:bg-neutral-950 border border-emerald-200/80 dark:border-emerald-500/25 border-l-4 border-l-emerald-500 px-4 py-3.5 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-bounce" style={{ animationDelay: '300ms' }} />
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 ml-1">
                      {isTa ? 'சிந்திக்கிறது...' : 'Analyzing field conditions...'}
                    </span>
                  </div>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>
          )}
        </div>

        {/* Side Drawer: Chat History (aiChats) or Work Notes (workNotes) */}
        {drawerOpen && (
          <div className="w-72 sm:w-80 rounded-3xl bg-white dark:bg-neutral-900 border border-emerald-200 dark:border-white/10 shadow-xl p-4 flex flex-col shrink-0 absolute md:static right-0 top-0 bottom-0 z-20 animate-fadeIn">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/10">
              <div className="flex items-center gap-2">
                {drawerOpen === 'history' ? (
                  <History className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                )}
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-white">
                  {drawerOpen === 'history'
                    ? isTa
                      ? 'உரையாடல் வரலாறு'
                      : 'Chat History'
                    : isTa
                    ? 'சேமித்த வேலை குறிப்புகள்'
                    : 'Saved Work Notes'}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar mt-3 space-y-2.5">
              {loadingDrawer ? (
                <p className="text-xs text-slate-400 text-center py-8">Loading...</p>
              ) : drawerOpen === 'history' ? (
                chatHistoryList.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-8">
                    {isTa ? 'வரலாறு இல்லை.' : 'No saved AI chats yet.'}
                  </p>
                ) : (
                  chatHistoryList.map((item) => (
                    <div
                      key={item._id}
                      onClick={() => handleOpenHistoryItem(item)}
                      className="p-3 rounded-2xl bg-slate-50 hover:bg-emerald-50 dark:bg-white/5 dark:hover:bg-emerald-500/10 border border-slate-200/70 dark:border-white/5 cursor-pointer transition-all group space-y-1"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold text-slate-800 dark:text-white line-clamp-2">
                          {item.question}
                        </p>
                        {item._id && (
                          <button
                            type="button"
                            onClick={(e) => handleDeleteHistory(item._id!, e)}
                            className="p-1 rounded-md text-slate-400 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold">
                        <span>{item.crop}</span>
                        <span>•</span>
                        <span>{item.implement}</span>
                      </div>
                    </div>
                  ))
                )
              ) : workNotesList.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">
                  {isTa ? 'வேலை குறிப்புகள் இல்லை.' : 'No work notes saved yet.'}
                </p>
              ) : (
                workNotesList.map((note) => (
                  <div
                    key={note._id}
                    className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-500/20 space-y-1.5"
                  >
                    <p className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                      {note.question}
                    </p>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-snug">
                      {note.answer}
                    </p>
                    {note.cost && (
                      <span className="inline-block px-2 py-0.5 rounded-full bg-white dark:bg-emerald-500/20 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                        {note.cost}
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════════
          4. BOTTOM INPUT BAR (Mic + Text Box + Send) & FOOTER DISCLAIMER
          ══════════════════════════════════════════════════════════════════ */}
      <div className="mt-2.5 shrink-0 space-y-1.5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion(inputText);
          }}
          className="rounded-2xl bg-white dark:bg-neutral-900 border border-emerald-300/70 dark:border-emerald-500/30 shadow-md shadow-emerald-500/5 p-2 flex items-center gap-2 focus-within:ring-2 focus-within:ring-emerald-500/30 transition-all"
        >
          {/* Voice Input Mic Button */}
          <button
            type="button"
            onClick={toggleVoiceInput}
            className={`p-2.5 rounded-xl transition-all shrink-0 ${
              isListening
                ? 'bg-emerald-500 text-white animate-pulse shadow-md shadow-emerald-500/30'
                : 'bg-emerald-50 hover:bg-emerald-100 dark:bg-white/5 dark:hover:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
            }`}
            title={isTa ? 'குரல் மூலம் கேளுங்கள்' : 'Voice Input'}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          {/* Text Box */}
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={
              isListening
                ? isTa
                  ? 'கேட்கிறது... பேசுங்கள்'
                  : 'Listening... Speak now'
                : isTa
                ? 'டிராக்டர், டீசல், பயிர், மண் அல்லது வாடகை பற்றி கேளுங்கள்...'
                : 'Ask about tractor, diesel, crop, soil, or billing rates...'
            }
            disabled={isThinking}
            className="flex-1 bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-neutral-500 outline-none px-1"
          />

          {/* Send Button */}
          <button
            type="submit"
            disabled={!inputText.trim() || isThinking}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-green-500 hover:from-emerald-500 hover:to-green-400 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-emerald-500/20 disabled:opacity-40 transition-all active:scale-95 shrink-0"
          >
            <span className="hidden sm:inline">{isTa ? 'அனுப்பு' : 'Send'}</span>
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>

        {/* Required Footer Note */}
        <p className="text-[10px] sm:text-[11px] text-center text-slate-500 dark:text-neutral-400">
          AI can make mistakes. Check chemical doses with your local agri officer.
        </p>
      </div>
    </div>
  );
};
