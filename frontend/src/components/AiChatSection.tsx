'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { AiAttachment, AiChatHistoryItem, AiChatReply, User, WorkNoteItem } from '@/types';
import { aiChatAPI } from '@/lib/api';
import { useLanguage } from '@/context/LanguageContext';
import { ChatBloomIcon } from '@/components/ChatBloomIcon';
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
  Plus,
  Trash2,
  X,
  IndianRupee,
  ShieldCheck,
  Camera,
  Image as ImageIcon,
  Paperclip,
  FileSpreadsheet,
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
  attachment?: AiAttachment;
  reply?: AiChatReply;
  savedToNotes?: boolean;
  savingNote?: boolean;
  retryPayload?: {
    question: string;
    attachment?: AiAttachment | null;
  };
  timestamp: string;
}

const SUGGESTIONS = {
  en: [
    {
      title: 'Diesel & RPM Optimization',
      prompt: 'What is the best tractor gear and RPM to save diesel with a rotavator?',
      tag: 'Fuel Saver',
    },
    {
      title: 'Per-Acre & Hourly Billing Rate',
      prompt: 'What fair ₹ billing rate should I charge per hour or per acre right now?',
      tag: 'Billing ₹',
    },
    {
      title: 'Land Prep & Soil Depth',
      prompt: 'How many passes and what ploughing depth work best for paddy and red soil?',
      tag: 'Field Guide',
    },
    {
      title: 'Tractor Maintenance Check',
      prompt: 'What engine oil, radiator, and safety checks should I inspect before field duty today?',
      tag: 'Safety',
    },
  ],
  ta: [
    {
      title: 'டீசல் சிக்கனம் & RPM அளவு',
      prompt: 'ரோட்டாவேட்டருக்கு டீசல் மிச்சப்படுத்த சிறந்த கியர் மற்றும் RPM எவ்வளவு?',
      tag: 'டீசல் சேமிப்பு',
    },
    {
      title: 'மணி & ஏக்கர் வாடகை கட்டணம்',
      prompt: 'நெல் மற்றும் கரிசல் மண்ணிற்கு ஒரு மணி நேரம் அல்லது ஏக்கருக்கு எவ்வளவு ₹ வாடகை வசூலிக்கலாம்?',
      tag: 'வாடகை ₹',
    },
    {
      title: 'உழவு ஆழம் & சால் எண்ணிக்கை',
      prompt: 'நெல் மற்றும் கரும்புக்கு எத்தனை முறை உழவு செய்ய வேண்டும் மற்றும் எவ்வளவு ஆழம் சிறந்தது?',
      tag: 'உழவு வழிகாட்டி',
    },
    {
      title: 'டிராக்டர் பராமரிப்பு & பாதுகாப்பு',
      prompt: 'இன்று வயலுக்கு செல்லும் முன் இஞ்சின் ஆயில், ரேடியேட்டர் மற்றும் பாதுகாப்பு சோதனைகள் என்ன?',
      tag: 'பாதுகாப்பு',
    },
  ],
};

/** Resize and compress a photo cleanly to stay fast and under serverless upload limits */
async function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read photo file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const MAX_DIM = 1280;
        let { width, height } = img;
        if (width > MAX_DIM || height > MAX_DIM) {
          if (width >= height) {
            height = Math.round((height * MAX_DIM) / width);
            width = MAX_DIM;
          } else {
            width = Math.round((width * MAX_DIM) / height);
            height = MAX_DIM;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function formatBytes(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const AiChatSection: React.FC<AiChatSectionProps> = ({ currentUser, addToast }) => {
  const { lang } = useLanguage();
  const chatLang: 'en' | 'ta' = lang === 'ta' ? 'ta' : 'en';
  const isTa = chatLang === 'ta';

  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [inputText, setInputText] = useState<string>('');
  const [isThinking, setIsThinking] = useState<boolean>(false);
  const [isListening, setIsListening] = useState<boolean>(false);

  // Attachment & Camera states
  const [pendingAttachment, setPendingAttachment] = useState<AiAttachment | null>(null);
  const [attachMenuOpen, setAttachMenuOpen] = useState<boolean>(false);
  const [cameraModalOpen, setCameraModalOpen] = useState<boolean>(false);

  // Saved MongoDB / Local drawers (aiChats history & workNotes)
  const [drawerOpen, setDrawerOpen] = useState<'history' | 'notes' | null>(null);
  const [chatHistoryList, setChatHistoryList] = useState<AiChatHistoryItem[]>([]);
  const [workNotesList, setWorkNotesList] = useState<WorkNoteItem[]>([]);
  const [loadingDrawer, setLoadingDrawer] = useState<boolean>(false);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const attachMenuRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking]);

  // Close attachment menu when clicking outside
  useEffect(() => {
    if (!attachMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (attachMenuRef.current && !attachMenuRef.current.contains(e.target as Node)) {
        setAttachMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [attachMenuOpen]);

  // Stop webcam stream cleanly on unmount or modal close
  const stopCameraStream = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopCameraStream();
  }, [stopCameraStream]);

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

  // Handle photo picked from Gallery or Mobile Camera
  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setAttachMenuOpen(false);
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      addToast?.(isTa ? 'சரியான புகைப்படத்தைத் தேர்ந்தெடுக்கவும்.' : 'Please select a valid image file.', 'error');
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      addToast?.(isTa ? 'புகைப்பட அளவு 15MB-க்குள் இருக்க வேண்டும்.' : 'Photo must be smaller than 15 MB.', 'error');
      return;
    }

    try {
      const compressedDataUrl = await compressImageFile(file);
      setPendingAttachment({
        kind: 'image',
        name: file.name,
        mimeType: 'image/jpeg',
        dataUrl: compressedDataUrl,
        sizeBytes: Math.round((compressedDataUrl.length * 3) / 4),
      });
    } catch (err: any) {
      addToast?.(err?.message || 'Could not process photo.', 'error');
    }
  };

  // Handle document/file upload (.pdf, .txt, .csv, .json, .md)
  const handleDocumentSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setAttachMenuOpen(false);
    if (!file) return;

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const isPdf = file.type === 'application/pdf' || ext === 'pdf';
    const isTextLike =
      file.type.startsWith('text/') ||
      ['txt', 'csv', 'json', 'md', 'log'].includes(ext);

    if (!isPdf && !isTextLike) {
      // If user picked an image through Upload File, handle it as photo gracefully
      if (file.type.startsWith('image/')) {
        try {
          const compressedDataUrl = await compressImageFile(file);
          setPendingAttachment({
            kind: 'image',
            name: file.name,
            mimeType: 'image/jpeg',
            dataUrl: compressedDataUrl,
            sizeBytes: Math.round((compressedDataUrl.length * 3) / 4),
          });
        } catch {
          addToast?.('Could not read file.', 'error');
        }
        return;
      }
      addToast?.(
        isTa
          ? 'PDF, CSV, TXT, JSON அல்லது புகைப்பட கோப்புகளைப் பதிவேற்றவும்.'
          : 'Supported files: PDF, CSV, TXT, JSON, MD, or Photos.',
        'error'
      );
      return;
    }

    if (isPdf) {
      if (file.size > 3 * 1024 * 1024) {
        addToast?.(
          isTa ? 'PDF கோப்பு 3 MB-க்குள் இருக்க வேண்டும்.' : 'PDF file must be under 3 MB for analysis.',
          'error'
        );
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        setPendingAttachment({
          kind: 'pdf',
          name: file.name,
          mimeType: 'application/pdf',
          dataUrl: String(reader.result),
          sizeBytes: file.size,
        });
      };
      reader.onerror = () => addToast?.('Failed to read PDF file.', 'error');
      reader.readAsDataURL(file);
    } else {
      if (file.size > 2 * 1024 * 1024) {
        addToast?.('Text/CSV file must be under 2 MB.', 'error');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        setPendingAttachment({
          kind: 'text',
          name: file.name,
          mimeType: file.type || 'text/plain',
          textContent: String(reader.result || '').slice(0, 15000),
          sizeBytes: file.size,
        });
      };
      reader.onerror = () => addToast?.('Failed to read text file.', 'error');
      reader.readAsText(file);
    }
  };

  // Open Camera (Live Webcam modal on Desktop/supported browsers, native capture fallback on Mobile)
  const handleOpenCamera = async () => {
    setAttachMenuOpen(false);

    const isMobile =
      typeof navigator !== 'undefined' &&
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

    if (isMobile || !navigator?.mediaDevices?.getUserMedia) {
      cameraInputRef.current?.click();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      mediaStreamRef.current = stream;
      setCameraModalOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      // If webcam permission blocked or absent, fallback cleanly to file capture
      cameraInputRef.current?.click();
    }
  };

  const handleCaptureCameraFrame = () => {
    const video = videoRef.current;
    if (!video) return;

    const MAX_DIM = 1280;
    let width = video.videoWidth || 640;
    let height = video.videoHeight || 480;
    if (width > MAX_DIM || height > MAX_DIM) {
      if (width >= height) {
        height = Math.round((height * MAX_DIM) / width);
        width = MAX_DIM;
      } else {
        width = Math.round((width * MAX_DIM) / height);
        height = MAX_DIM;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      setPendingAttachment({
        kind: 'image',
        name: `camera-photo-${Date.now()}.jpg`,
        mimeType: 'image/jpeg',
        dataUrl,
        sizeBytes: Math.round((dataUrl.length * 3) / 4),
      });
    }
    stopCameraStream();
    setCameraModalOpen(false);
  };

  // Send question + optional photo/file attachment
  const sendQuestion = async (
    rawQuestion: string,
    replaceErrorId?: string,
    overrideAttachment?: AiAttachment | null
  ) => {
    const activeAttachment =
      overrideAttachment !== undefined ? overrideAttachment : pendingAttachment;
    const cleanQ = rawQuestion.trim();

    if ((!cleanQ && !activeAttachment) || isThinking) return;

    const finalQuestion =
      cleanQ ||
      (activeAttachment?.kind === 'image'
        ? isTa
          ? `இந்த புகைப்படத்தை (${activeAttachment.name}) ஆய்வு செய்து விவசாய/டிராக்டர் ஆலோசனை வழங்கவும்.`
          : `Analyze this photo (${activeAttachment.name}) and give farming or tractor advice.`
        : isTa
        ? `இந்த கோப்பை (${activeAttachment?.name}) ஆய்வு செய்து முக்கிய விவரங்கள் மற்றும் ஆலோசனை வழங்கவும்.`
        : `Analyze this file (${activeAttachment?.name}) and summarize key farming/tractor insights.`);

    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const detectedLang: 'en' | 'ta' = /[\u0B80-\u0BFF]/.test(finalQuestion) ? 'ta' : chatLang;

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
        content: finalQuestion,
        attachment: activeAttachment || undefined,
        timestamp: nowTime,
      };
      setMessages((prev) => [...prev, userMsg]);
      setInputText('');
      setPendingAttachment(null);
    }

    setIsThinking(true);

    try {
      const res = await aiChatAPI.ask({
        question: finalQuestion,
        crop: 'Paddy',
        soil: 'Red',
        implement: 'Rotavator',
        language: detectedLang,
        history: recentHistory,
        attachment: activeAttachment || undefined,
      });

      if (res.success && res.reply) {
        const aiMsg: ChatTurn = {
          id: res.chatId || `ai_${Date.now()}`,
          role: 'assistant',
          questionText: finalQuestion,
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
        retryPayload: { question: finalQuestion, attachment: activeAttachment },
        timestamp: nowTime,
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      setIsThinking(false);
    }
  };

  // Save AI answer to workNotes
  const handleSaveToWorkNotes = async (turn: ChatTurn) => {
    if (!turn.reply || turn.savedToNotes || turn.savingNote) return;

    setMessages((prev) =>
      prev.map((m) => (m.id === turn.id ? { ...m, savingNote: true } : m))
    );

    try {
      await aiChatAPI.saveWorkNote({
        question: turn.questionText || 'Farm Advice',
        answer: turn.reply.answer,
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

  // Load a past chat back into view
  const handleOpenHistoryItem = (item: AiChatHistoryItem) => {
    const timeLabel = item.createdAt
      ? new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '';
    setMessages([
      {
        id: `hist_u_${item._id || Date.now()}`,
        role: 'user',
        content: item.attachmentName
          ? `📎 ${item.attachmentName}\n${item.question}`
          : item.question,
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
      {/* Hidden File Inputs */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handlePhotoSelected}
        className="hidden"
      />
      <input
        ref={photoInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={handlePhotoSelected}
        className="hidden"
      />
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.txt,.csv,.json,.md,.log,application/pdf,text/plain,text/csv"
        onChange={handleDocumentSelected}
        className="hidden"
      />

      {/* ══════════════════════════════════════════════════════════════════
          1. HEADER (ChatBloomIcon 48px, Title, Subtitle, History & Notes)
          ══════════════════════════════════════════════════════════════════ */}
      <div className="rounded-3xl bg-white/95 dark:bg-neutral-900/90 border border-emerald-200/80 dark:border-emerald-500/20 shadow-sm backdrop-blur-xl p-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 shrink-0 relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-emerald-400 via-green-300 to-emerald-500 opacity-80" />

        {/* Left: Chat Bloom Icon (size 48) + Title */}
        <div className="flex items-center gap-3.5">
          <div className="relative flex items-center justify-center w-12 h-12 shrink-0">
            <ChatBloomIcon size={48} />
          </div>

          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
              AI Chat
            </h2>
            <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
              {isTa ? 'உங்கள் விவசாய & டிராக்டர் நிபுணர்' : 'Your farm & tractor expert'}
            </p>
          </div>
        </div>

        {/* Right: New Chat, History & Work Notes */}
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
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════════
          2. MAIN WORKSPACE (Chat Stream OR Empty State + History Drawer)
          ══════════════════════════════════════════════════════════════════ */}
      <div className="flex-1 min-h-0 mt-2.5 flex gap-3 relative overflow-hidden">
        {/* Main Chat Feed */}
        <div className="flex-1 rounded-3xl bg-white/90 dark:bg-neutral-900/75 border border-emerald-200/70 dark:border-white/10 shadow-sm backdrop-blur-xl p-4 sm:p-6 overflow-y-auto no-scrollbar flex flex-col">
          {messages.length === 0 ? (
            /* ── EMPTY STATE (ChatBloomIcon 88px centered + Heading + 4 Suggestion Cards) ── */
            <div className="my-auto pt-6 pb-4 flex flex-col items-center text-center max-w-2xl mx-auto w-full space-y-5">
              <div className="flex items-center justify-center p-2">
                <ChatBloomIcon size={88} />
              </div>

              <div className="space-y-1.5">
                <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                  {isTa ? 'உங்கள் விவசாயம் பற்றி எதுவும் கேளுங்கள்' : 'Ask anything about your farm'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-neutral-400 max-w-md mx-auto">
                  {isTa
                    ? `${currentUser.name || 'விவசாயி'}, டிராக்டர், டீசல், பயிர், மண், புகைப்படம் அல்லது கோப்புகளைப் பதிவேற்றி உடனடி ஆலோசனை பெறுங்கள்.`
                    : `Ask questions, snap a crop/tractor photo, or upload soil & billing files for instant guidance.`}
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
                      <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl rounded-tr-sm bg-gradient-to-br from-emerald-600 via-emerald-500 to-green-500 text-white px-4 py-3 shadow-md shadow-emerald-500/20 space-y-2">
                        {msg.attachment && (
                          <div className="rounded-xl overflow-hidden bg-black/15 border border-white/20">
                            {msg.attachment.kind === 'image' && msg.attachment.dataUrl ? (
                              <img
                                src={msg.attachment.dataUrl}
                                alt={msg.attachment.name}
                                className="max-h-48 w-full object-cover rounded-lg"
                              />
                            ) : (
                              <div className="px-3 py-2 flex items-center gap-2 text-xs">
                                <FileSpreadsheet className="w-4 h-4 shrink-0 text-emerald-100" />
                                <span className="truncate font-semibold">{msg.attachment.name}</span>
                                {msg.attachment.sizeBytes && (
                                  <span className="text-[10px] opacity-80 shrink-0">
                                    ({formatBytes(msg.attachment.sizeBytes)})
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                        <p className="text-xs sm:text-sm font-medium leading-relaxed whitespace-pre-wrap">
                          {msg.content}
                        </p>
                        <div className="flex items-center justify-end text-[10px] text-emerald-100/90">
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
                            onClick={() =>
                              sendQuestion(
                                msg.retryPayload!.question,
                                msg.id,
                                msg.retryPayload!.attachment
                              )
                            }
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

                // AI Structured Answer Card (Green Left Border) with ChatBloomIcon size 28 aligned at top
                const reply = msg.reply;
                if (!reply) return null;

                return (
                  <div key={msg.id} className="flex items-start gap-3">
                    <div className="mt-0.5 shrink-0">
                      <ChatBloomIcon size={28} />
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

              {/* AI Thinking State: ChatBloomIcon size 28 spinning faster (2s) */}
              {isThinking && (
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 shrink-0">
                    <ChatBloomIcon size={28} fastSpin={true} />
                  </div>
                  <div className="rounded-2xl rounded-tl-sm bg-emerald-50/90 dark:bg-neutral-950 border border-emerald-200/80 dark:border-emerald-500/25 border-l-4 border-l-emerald-500 px-4 py-3 flex items-center gap-2">
                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      {isTa ? 'ஆய்வு செய்கிறது...' : 'Analyzing & Thinking...'}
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
                        {item.attachmentName && <span>📎 {item.attachmentName} •</span>}
                        <span>{item.reply?.cost || 'Saved'}</span>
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
          3. ATTACHMENT PREVIEW + BOTTOM INPUT BAR (Camera, Photo, File, Mic, Text, Send)
          ══════════════════════════════════════════════════════════════════ */}
      <div className="mt-2.5 shrink-0 space-y-1.5 relative">
        {/* Pending Photo / File Preview Chip */}
        {pendingAttachment && (
          <div className="inline-flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-500/30 shadow-sm animate-fadeIn max-w-full">
            {pendingAttachment.kind === 'image' && pendingAttachment.dataUrl ? (
              <img
                src={pendingAttachment.dataUrl}
                alt={pendingAttachment.name}
                className="w-10 h-10 rounded-xl object-cover border border-emerald-300 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-700 dark:text-emerald-300 shrink-0">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900 dark:text-white truncate max-w-[200px]">
                {pendingAttachment.name}
              </p>
              <p className="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold">
                {pendingAttachment.kind === 'image' ? 'Photo ready for AI analysis' : 'File ready for AI analysis'}
                {pendingAttachment.sizeBytes ? ` • ${formatBytes(pendingAttachment.sizeBytes)}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPendingAttachment(null)}
              className="p-1 rounded-lg bg-white/80 hover:bg-rose-50 dark:bg-white/10 dark:hover:bg-rose-950 text-slate-500 hover:text-rose-600 transition-colors shrink-0"
              title="Remove attachment"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion(inputText);
          }}
          className="rounded-2xl bg-white dark:bg-neutral-900 border border-emerald-300/70 dark:border-emerald-500/30 shadow-md shadow-emerald-500/5 p-2 flex items-center gap-1.5 sm:gap-2 focus-within:ring-2 focus-within:ring-emerald-500/30 transition-all relative"
        >
          {/* Attachment Dropdown Menu (+ Take Photo, Upload Photo, Upload File) */}
          <div className="relative" ref={attachMenuRef}>
            <button
              type="button"
              onClick={() => setAttachMenuOpen((prev) => !prev)}
              className={`p-2 sm:p-2.5 rounded-xl transition-all shrink-0 ${
                attachMenuOpen
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-emerald-50 hover:bg-emerald-100 dark:bg-white/5 dark:hover:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
              }`}
              title={isTa ? 'புகைப்படம் / கோப்பு சேர்க்க' : 'Take Photo, Upload Photo, or Upload File'}
            >
              <Paperclip className="w-4 h-4" />
            </button>

            {attachMenuOpen && (
              <div className="absolute bottom-14 left-0 z-50 w-56 rounded-2xl bg-white dark:bg-neutral-900 border border-emerald-200 dark:border-white/15 shadow-2xl p-1.5 space-y-1 animate-fadeIn">
                <button
                  type="button"
                  onClick={handleOpenCamera}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-500/15 text-left transition-colors"
                >
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Camera className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="block text-xs font-bold text-slate-900 dark:text-white">
                      {isTa ? 'புகைப்படம் எடு' : 'Take Photo'}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-neutral-400">
                      {isTa ? 'கேமரா மூலம்' : 'Snap crop, soil or tractor'}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-500/15 text-left transition-colors"
                >
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <ImageIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="block text-xs font-bold text-slate-900 dark:text-white">
                      {isTa ? 'புகைப்படம் பதிவேற்று' : 'Upload Photo'}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-neutral-400">
                      JPG, PNG, WEBP image
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-500/15 text-left transition-colors"
                >
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="block text-xs font-bold text-slate-900 dark:text-white">
                      {isTa ? 'கோப்பு பதிவேற்று' : 'Upload File'}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-neutral-400">
                      PDF, CSV, TXT soil/bill report
                    </span>
                  </div>
                </button>
              </div>
            )}
          </div>

          {/* Direct Quick Take Photo Button */}
          <button
            type="button"
            onClick={handleOpenCamera}
            className="p-2 sm:p-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-white/5 dark:hover:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 transition-all shrink-0"
            title={isTa ? 'கேமராவில் புகைப்படம் எடுக்க' : 'Take Photo with Camera'}
          >
            <Camera className="w-4 h-4" />
          </button>

          {/* Voice Input Mic Button */}
          <button
            type="button"
            onClick={toggleVoiceInput}
            className={`p-2 sm:p-2.5 rounded-xl transition-all shrink-0 ${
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
                ? 'கேள்வி கேளுங்கள் அல்லது புகைப்படம் / கோப்பு சேர்க்கவும்...'
                : 'Ask about tractor, diesel, crop, or attach photo/file...'
            }
            disabled={isThinking}
            className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-neutral-500 outline-none px-1"
          />

          {/* Send Button */}
          <button
            type="submit"
            disabled={(!inputText.trim() && !pendingAttachment) || isThinking}
            className="px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-green-500 hover:from-emerald-500 hover:to-green-400 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-emerald-500/20 disabled:opacity-40 transition-all active:scale-95 shrink-0"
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

      {/* Live Webcam Camera Capture Modal (Desktop / Webcam fallback) */}
      {cameraModalOpen && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/85 backdrop-blur-md animate-fadeIn">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-neutral-900 border border-emerald-200 dark:border-emerald-500/30 shadow-2xl overflow-hidden p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Camera className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {isTa ? 'புகைப்படம் எடுக்கவும்' : 'Take Photo for AI Analysis'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  setCameraModalOpen(false);
                }}
                className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/10 text-slate-500 dark:text-neutral-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl overflow-hidden bg-black aspect-video flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  setCameraModalOpen(false);
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/10 text-xs font-bold text-slate-700 dark:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCaptureCameraFrame}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-green-500 hover:from-emerald-500 hover:to-green-400 text-white text-xs font-bold flex items-center gap-1.5 shadow-md"
              >
                <Camera className="w-4 h-4" />
                <span>{isTa ? 'புகைப்படம் எடு' : 'Capture Photo'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
