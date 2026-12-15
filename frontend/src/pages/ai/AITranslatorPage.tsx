// ConvertXAI — AITranslatorPage
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDropzone } from 'react-dropzone';
import {
  Upload,
  Loader2,
  Download,
  Copy,
  Check,
  Globe,
  Volume2,
  Languages,
  ArrowLeftRight,
  Sliders,
} from 'lucide-react';
import apiClient, { uploadWithProgress, getUserFriendlyErrorMessage } from '@/api/client';
import toast from 'react-hot-toast';
import { BackToToolsButton } from '@/components/BackToToolsButton';
import { GuestModeBanner } from '@/tools/common/GuestModeBanner';
import { ToolDropZone } from '@/tools/common/ToolDropZone';
import { useAICredits } from '@/hooks/useAICredits';
import { AICreditTrackerBanner } from '@/components/ai/AICreditTracker';
import { AICreditGateModal } from '@/components/ai/AICreditGateModal';
import { useToolKeyboardAndPaste } from '@/hooks/useToolKeyboardAndPaste';

// ─── AI Translator ────────────────────────────────────────────────────────────

const SUPPORTED_LANGUAGES = [
  { code: 'Spanish', label: 'Spanish (Español)', flag: '🇪🇸' },
  { code: 'French', label: 'French (Français)', flag: '🇫🇷' },
  { code: 'English', label: 'English', flag: '🇺🇸' },
  { code: 'German', label: 'German (Deutsch)', flag: '🇩🇪' },
  { code: 'Italian', label: 'Italian (Italiano)', flag: '🇮🇹' },
  { code: 'Portuguese', label: 'Portuguese (Português)', flag: '🇵🇹' },
  { code: 'Hindi', label: 'Hindi (हिन्दी)', flag: '🇮🇳' },
  { code: 'Telugu', label: 'Telugu (తెలుగు)', flag: '🇮🇳' },
  { code: 'Tamil', label: 'Tamil (தமிழ்)', flag: '🇮🇳' },
  { code: 'Kannada', label: 'Kannada (ಕನ್ನಡ)', flag: '🇮🇳' },
  { code: 'Malayalam', label: 'Malayalam (മലയാളം)', flag: '🇮🇳' },
  { code: 'Japanese', label: 'Japanese (日本語)', flag: '🇯🇵' },
  { code: 'Chinese', label: 'Chinese (Simplified)', flag: '🇨🇳' },
  { code: 'Arabic', label: 'Arabic (العربية)', flag: '🇸🇦' },
  { code: 'Russian', label: 'Russian (Русский)', flag: '🇷🇺' },
];

const POPULAR_LANGUAGES = ['Hindi', 'English', 'Spanish', 'French', 'German', 'Telugu', 'Tamil'];

const VOICE_LANG_MAP: Record<string, string> = {
  Spanish: 'es-ES',
  French: 'fr-FR',
  German: 'de-DE',
  Italian: 'it-IT',
  Portuguese: 'pt-PT',
  Hindi: 'hi-IN',
  Telugu: 'te-IN',
  Tamil: 'ta-IN',
  Kannada: 'kn-IN',
  Malayalam: 'ml-IN',
  Japanese: 'ja-JP',
  Chinese: 'zh-CN',
  Arabic: 'ar-SA',
  Russian: 'ru-RU',
  English: 'en-US',
};

const SAMPLE_TEXTS = [
  {
    label: '🇮🇳 English → Hindi',
    text: 'Hello, welcome to ConvertXAI! Convert, edit, and compress your files with speed and privacy.',
    target: 'Hindi',
    source: 'English',
  },
  {
    label: '🇮🇳 Hindi → English',
    text: 'नमस्ते, ConvertXAI में आपका स्वागत है! अपनी सभी फाइलों को सुरक्षित और तेजी से बदलें।',
    target: 'English',
    source: 'Hindi',
  },
  {
    label: '🇪🇸 English → Spanish',
    text: 'Hello, welcome to ConvertXAI! We provide intelligent document conversion and multilingual translation.',
    target: 'Spanish',
    source: 'English',
  },
  {
    label: '🇫🇷 English → French',
    text: 'Good morning! Please let me know if you need any assistance with this translation.',
    target: 'French',
    source: 'English',
  },
];

export const AITranslatorPage: React.FC = () => {
  const aiCredits = useAICredits({
    primaryProcess: 'translate_file',
    secondaryProcess: 'translate',
    processLabel: 'Doc Translate',
    secondaryLabel: 'Text Translate',
  });
  const { t, i18n } = useTranslation();
  const [text, setText] = useState('');
  const [targetLang, setTargetLang] = useState(i18n.language === 'hi' ? 'English' : 'Hindi');
  const [sourceLang, setSourceLang] = useState(i18n.language === 'hi' ? 'Hindi' : 'English');
  const [result, setResult] = useState<string | null>(null);

  React.useEffect(() => {
    if (i18n.language === 'hi') {
      setTargetLang('English');
      setSourceLang('Hindi');
    } else if (i18n.language === 'te') {
      setTargetLang('Telugu');
      setSourceLang('English');
    } else {
      setTargetLang('Hindi');
      setSourceLang('English');
    }
  }, [i18n.language]);
  const [copied, setCopied] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docName, setDocName] = useState<string | null>(null);

  const resetDocument = () => {
    setDocFile(null);
    setDocName(null);
    setText('');
    setResult(null);
  };

  const executeTranslation = async (txt: string, tgt: string, src: string) => {
    if (!txt.trim()) return;
    if (!aiCredits.ensureCanRun('translate', 'Text Translate')) return;
    setTranslating(true);
    try {
      const { data } = await apiClient.post('/ai/translate', {
        text: txt.slice(0, 10000),
        target_language: tgt,
        source_language: src,
      });
      setResult(data.translated_text);
      aiCredits.syncCredits(data?.credits);
      toast.success(`Translated into ${tgt}!`);
    } catch (err: any) {
      const msg = err?.response?.data?.detail || getUserFriendlyErrorMessage(err);
      aiCredits.handleAIError(err, typeof msg === 'string' ? msg : 'Translation failed');
    } finally {
      setTranslating(false);
    }
  };

  const handleTranslate = () => {
    executeTranslation(text, targetLang, sourceLang);
  };

  const handleSwap = () => {
    if (result && !aiCredits.ensureCanRun('translate', 'Text Translate')) return;
    const newTarget = sourceLang === 'auto' ? 'English' : sourceLang;
    const newSource = targetLang;
    setSourceLang(newSource);
    setTargetLang(newTarget);
    if (result) {
      const prevResult = result;
      setText(prevResult);
      setResult(text);
      executeTranslation(prevResult, newTarget, newSource);
    }
  };

  const handleSelectSample = (sample: typeof SAMPLE_TEXTS[0]) => {
    setText(sample.text);
    setTargetLang(sample.target);
    setSourceLang(sample.source);
    executeTranslation(sample.text, sample.target, sample.source);
  };

  const onDrop = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    if (!aiCredits.ensureCanRun('translate_file', 'Doc Translate')) return;
    setDocFile(file);
    setDocName(file.name);
    setText('');
    setResult(null);
    setUploadingDoc(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('target_language', targetLang);
      fd.append('source_language', sourceLang);
      const { data } = await uploadWithProgress('/ai/translate-file', fd, () => {});
      setText(data.original_text || '');
      setResult(data.translated_text || '');
      aiCredits.syncCredits(data?.credits);
      toast.success(`Translated ${data.filename || file.name} into ${targetLang}!`);
    } catch (err: any) {
      setDocFile(null);
      setDocName(null);
      const msg = err?.response?.data?.detail || getUserFriendlyErrorMessage(err);
      aiCredits.handleAIError(err, typeof msg === 'string' ? msg : 'Document translation failed');
    } finally {
      setUploadingDoc(false);
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'application/pdf': ['.pdf'], 'text/plain': ['.txt'], 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'] },
    maxFiles: 1,
  });

  useToolKeyboardAndPaste({
    acceptExtensions: ['pdf', 'txt', 'docx'],
    multiple: false,
    onPasteFiles: onDrop,
    onPasteText: (pastedText) => {
      if (!uploadingDoc && !translating) {
        setText(pastedText);
        toast.success('Pasted text into Translator! Press Ctrl+Enter to translate.');
      }
    },
    pasteToastLabel: 'AI Translator',
    unsupportedPasteMessage: 'Please paste a PDF, TXT, or DOCX document.',
    onSubmit: () => handleTranslate(),
    canSubmit: Boolean(text.trim() && !translating && !uploadingDoc && !aiCredits.gateReason),
    disabled: Boolean(aiCredits.gateReason),
  });

  const handleCopy = () => {
    if (!result) return;
    navigator.clipboard.writeText(result);
    setCopied(true);
    toast.success('Translation copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSpeak = () => {
    if (!result || typeof window === 'undefined' || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(result);
    utterance.lang = VOICE_LANG_MAP[targetLang] || 'en-US';
    window.speechSynthesis.speak(utterance);
    toast.success(`Playing ${targetLang} audio...`);
  };

  const downloadTxt = () => {
    if (!result) return;
    const blob = new Blob([result], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `translated_${targetLang.toLowerCase()}_${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="pt-[62px] sm:pt-[64px] lg:pt-[70px] pb-4 sm:pb-6 px-3 sm:px-4 lg:px-8 relative z-10 text-slate-900 overflow-x-hidden">
      <div className="max-w-7xl mx-auto space-y-1.5 sm:space-y-2">
        {/* Navigation & Header Status */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BackToToolsButton defaultCategory="ai" />
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 font-medium whitespace-nowrap">
              <span className="font-bold text-slate-800">AI Translator</span>
              <span className="text-slate-300">•</span>
              <span className="text-slate-500">Multilingual Synthesis</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 sm:gap-2 text-xs font-semibold px-2.5 sm:px-3 py-1 rounded-full bg-cyan-50 text-cyan-700 border border-cyan-200 shadow-2xs whitespace-nowrap">
              <Globe className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
              <span>AI Neural Translator</span>
            </div>
          </div>
        </div>

        <GuestModeBanner />

        {/* AI Credit Tracker Ticket */}
        <AICreditTrackerBanner
          isGuest={aiCredits.isGuest}
          planName={aiCredits.planName}
          isUnlimited={aiCredits.isUnlimited}
          creditsUsed={aiCredits.creditsUsed}
          creditsLimit={aiCredits.creditsLimit}
          creditsRemaining={aiCredits.creditsRemaining}
          primaryCost={aiCredits.primaryCost}
          secondaryCost={aiCredits.secondaryCost}
          processLabel={aiCredits.processLabel}
          secondaryLabel={aiCredits.secondaryLabel}
          freeCreditsOnSignup={aiCredits.freeCreditsOnSignup}
          guestTrial={aiCredits.guestTrial}
          onTriggerLoginGate={() =>
            aiCredits.setGateReason({
              kind: 'guest_login_required',
              message: 'Your 1-time free guest AI trial is complete. Log in or sign up free to claim 20 AI Credits.',
              freeCreditsOnSignup: 20,
            })
          }
        />

        {/* Horizontal 2-Column Studio Workbench */}
        {!result && !text ? (
          <ToolDropZone
            title={t('translator.title', 'AI Translator')}
            description={t('translator.subtitle', 'Translate documents and text across 15+ languages with AI contextual precision.')}
            icon={<Languages className="w-7 h-7 text-cyan-600" />}
            acceptedFormats={['pdf', 'docx', 'txt']}
            maxSizeMB={25}
            getRootProps={getRootProps}
            getInputProps={getInputProps}
            isDragActive={isDragActive}
            selectedFile={docFile}
            uploadedFileName={docName || docFile?.name}
            uploadedFileSize={docFile?.size}
            isUploading={uploadingDoc}
            uploadStatusText={`Translating Document with AI into ${targetLang}...`}
            onClearFile={resetDocument}
            extraFieldsNode={
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 uppercase tracking-wider">
                  <span className="flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-brand-600" />
                    <span>Parameters & Options</span>
                  </span>
                </div>

                <div className="rounded-2xl p-4 bg-slate-50/70 border border-slate-200/80 space-y-4">
                  {uploadingDoc ? (
                    <div className="flex flex-col items-center justify-center p-6 text-center space-y-3 bg-white rounded-xl border border-cyan-100 shadow-2xs">
                      <Loader2 className="w-8 h-8 text-cyan-600 animate-spin" />
                      <div>
                        <p className="font-bold text-slate-900 text-sm">Translating Document with AI...</p>
                        <p className="text-xs text-slate-500 mt-0.5">Synthesizing full text into {targetLang}</p>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Loaded Document Direct Action */}
                      {docFile && (
                        <button
                          type="button"
                          onClick={() => onDrop([docFile])}
                          disabled={uploadingDoc}
                          className="btn-primary w-full text-xs py-2.5 rounded-xl flex items-center justify-center gap-1.5 shadow-sm font-bold cursor-pointer"
                        >
                          <Globe className="w-3.5 h-3.5" />
                          <span>Translate Document into {targetLang}</span>
                        </button>
                      )}

                      {/* Language Selection Bar */}
                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                          Language Pair
                        </label>
                        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                          <select
                            value={sourceLang}
                            onChange={(e) => setSourceLang(e.target.value)}
                            className="flex-1 min-w-0 bg-white border border-slate-200 rounded-xl px-2.5 py-2 text-xs text-slate-900 font-semibold focus:outline-none focus:border-cyan-500 shadow-inner"
                          >
                            <option value="auto">Auto-Detect</option>
                            {SUPPORTED_LANGUAGES.map((lang) => (
                              <option key={lang.code} value={lang.code}>
                                {lang.flag} {lang.label}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={handleSwap}
                            title="Swap languages"
                            className="p-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 shadow-2xs transition-colors shrink-0 cursor-pointer"
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5 text-cyan-600" />
                          </button>

                          <select
                            value={targetLang}
                            onChange={(e) => setTargetLang(e.target.value)}
                            className="flex-1 min-w-0 bg-white border border-slate-200 rounded-xl px-2.5 py-2 text-xs text-slate-900 font-semibold focus:outline-none focus:border-cyan-500 shadow-inner"
                          >
                            {SUPPORTED_LANGUAGES.map((lang) => (
                              <option key={lang.code} value={lang.code}>
                                {lang.flag} {lang.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Quick Target Pills */}
                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                          Quick Target
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {POPULAR_LANGUAGES.map((lang) => {
                            const info = SUPPORTED_LANGUAGES.find((l) => l.code === lang);
                            const isActive = targetLang === lang;
                            return (
                              <button
                                key={lang}
                                type="button"
                                onClick={() => setTargetLang(lang)}
                                className={`text-[11px] px-2.5 py-1 rounded-lg border transition-all flex items-center gap-1 font-semibold cursor-pointer ${
                                  isActive
                                    ? 'bg-cyan-50 border-cyan-400 text-cyan-800 shadow-xs'
                                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                                }`}
                              >
                                <span>{info?.flag}</span>
                                <span>{lang}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Quick Text Input */}
                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                          Or Paste Text to Translate
                        </label>
                        <textarea
                          value={text}
                          onChange={(e) => setText(e.target.value)}
                          placeholder="Paste sentences, emails, or paragraphs here..."
                          className="w-full bg-white border border-slate-200 rounded-xl p-3 text-xs text-slate-800 placeholder:text-slate-400 h-24 resize-none focus:outline-none focus:border-cyan-500 shadow-inner"
                          maxLength={10000}
                        />
                        {text.trim() && (
                          <button
                            type="button"
                            onClick={handleTranslate}
                            disabled={translating}
                            className="mt-2 btn-primary w-full text-xs py-2 rounded-xl flex items-center justify-center gap-1.5 shadow-sm font-bold"
                          >
                            <Globe className="w-3.5 h-3.5" />
                            <span>Translate Text Now</span>
                          </button>
                        )}
                      </div>

                      {/* Example phrases */}
                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                          Sample Phrases
                        </label>
                        <div className="space-y-1">
                          {SAMPLE_TEXTS.slice(0, 2).map((sample, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => handleSelectSample(sample)}
                              className="w-full text-left p-2 rounded-xl text-[11px] bg-white text-slate-700 border border-slate-200 hover:border-cyan-300 transition-colors shadow-2xs font-medium flex items-center gap-1.5 cursor-pointer"
                            >
                              <span className="font-bold text-cyan-700">{sample.label}:</span>
                              <span className="truncate">{sample.text}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            }
          />
        ) : (
          /* Active Translation Studio: 2-Column Responsive */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-8 items-start">
            {/* Left Column: Source Text */}
            <div className="lg:col-span-6 space-y-4 min-w-0">
              <div className="rounded-2xl sm:rounded-3xl bg-white border border-slate-200/90 shadow-xl p-4 sm:p-6 space-y-3 sm:space-y-4 flex flex-col min-h-[420px] sm:h-[520px]">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap shrink-0">
                      From:
                    </span>
                    <select
                      aria-label="Source language"
                      value={sourceLang}
                      onChange={(e) => setSourceLang(e.target.value)}
                      className="min-w-0 max-w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 font-semibold focus:outline-none focus:border-cyan-500"
                    >
                      <option value="auto">Auto-Detect</option>
                      {SUPPORTED_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.flag} {l.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 ml-auto shrink-0">
                    {docName && (
                      <span
                        title={docName}
                        className="text-[11px] text-cyan-700 bg-cyan-50 border border-cyan-200 px-2 py-0.5 rounded-md font-mono font-semibold truncate max-w-[140px] sm:max-w-[165px]"
                      >
                        {docName}
                      </span>
                    )}
                    <span className="text-[11px] text-slate-400 font-mono whitespace-nowrap tabular-nums">
                      {text.length.toLocaleString()}/10,000
                    </span>
                    {text && (
                      <button
                        type="button"
                        onClick={resetDocument}
                        className="text-xs text-slate-500 hover:text-slate-900 font-semibold whitespace-nowrap shrink-0 px-1.5 py-0.5 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={t('translator.enterText', 'Enter or paste text to translate...')}
                  className="flex-1 min-h-[200px] w-full bg-slate-50/60 border border-slate-200/80 rounded-2xl p-3.5 sm:p-4 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 resize-none outline-none focus:bg-white focus:border-cyan-500 shadow-inner leading-relaxed transition-colors"
                  maxLength={10000}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={resetDocument}
                    className="btn-secondary !min-h-[38px] text-xs py-2 px-3 flex items-center gap-1.5 rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5 shrink-0" />
                    <span>{t('common.uploadFile', 'New Document')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleTranslate}
                    disabled={!text.trim() || translating}
                    className="btn-primary !min-h-[38px] text-xs py-2 px-4 flex items-center gap-1.5 rounded-xl shadow-sm font-bold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {translating ? <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" /> : <Globe className="w-3.5 h-3.5 shrink-0" />}
                    <span>{translating ? t('translator.translating', 'Translating...') : t('translator.translateBtn', 'Translate')}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right Column: Translated Result */}
            <div className="lg:col-span-6 space-y-4 min-w-0">
              <div className="rounded-2xl sm:rounded-3xl bg-white border border-slate-200/90 shadow-xl p-4 sm:p-6 space-y-3 sm:space-y-4 flex flex-col min-h-[420px] sm:h-[520px]">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap shrink-0">
                      To:
                    </span>
                    <select
                      aria-label="Target language"
                      value={targetLang}
                      onChange={(e) => {
                        setTargetLang(e.target.value);
                        if (text.trim()) executeTranslation(text, e.target.value, sourceLang);
                      }}
                      className="min-w-0 max-w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 font-semibold focus:outline-none focus:border-cyan-500"
                    >
                      {SUPPORTED_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.flag} {l.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {result && (
                    <div className="flex flex-wrap items-center justify-end gap-1.5 ml-auto shrink-0">
                      <button
                        type="button"
                        onClick={handleSpeak}
                        title={`Read aloud in ${targetLang}`}
                        aria-label={`Read aloud in ${targetLang}`}
                        className="p-1.5 rounded-lg border border-slate-200/80 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer shrink-0"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleCopy}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:border-brand-400 text-xs font-semibold shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {copied ? <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0" />}
                        <span>{copied ? 'Copied' : 'Copy'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={downloadTxt}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:border-brand-400 text-xs font-semibold shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 shrink-0" />
                        <span>TXT</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex-1 min-h-[200px] bg-slate-50/60 border border-slate-200/80 rounded-2xl p-3.5 sm:p-4 overflow-y-auto shadow-inner">
                  {result ? (
                    <p className="text-slate-900 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap font-sans">
                      {result}
                    </p>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center text-slate-400 text-xs sm:text-sm text-center px-4">
                      <Globe className="w-8 h-8 mb-2 opacity-40 text-cyan-600" />
                      <span className="font-semibold text-slate-600">Translation output in {targetLang}</span>
                      <span className="text-xs text-slate-400 mt-1">Ready for document texts & paragraphs</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
                  <span className="text-[11px] font-mono text-slate-400 truncate">
                    Engine: ConvertX Multilingual AI
                  </span>
                  <div className="flex items-center gap-1.5 font-semibold text-cyan-800 whitespace-nowrap shrink-0">
                    <span>{SUPPORTED_LANGUAGES.find((l) => l.code === targetLang)?.flag}</span>
                    <span>{targetLang}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      <AICreditGateModal reason={aiCredits.gateReason} onClose={aiCredits.clearGateReason} />
    </div>
  );
};

export default AITranslatorPage;
