// DocuFlow AI — AITranslatorPage
import React, { useState } from 'react';
import { useDropzone } from 'react-dropzone';
import {
  Upload,
  Loader2,
  Download,
  Sparkles,
  Copy,
  Check,
  Globe,
  Volume2,
  Languages,
  ArrowLeftRight,
  Sliders,
  Info,
} from 'lucide-react';
import apiClient, { uploadWithProgress, getUserFriendlyErrorMessage } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { BackToToolsButton } from '@/components/BackToToolsButton';
import { ToolDropZone } from '@/tools/common/ToolDropZone';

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

const POPULAR_LANGUAGES = ['Spanish', 'French', 'English', 'German', 'Hindi', 'Italian'];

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
    label: '🇪🇸 English → Spanish',
    text: 'Hello, welcome to DocuFlow AI! We provide intelligent document conversion and multilingual translation.',
    target: 'Spanish',
    source: 'English',
  },
  {
    label: '🇫🇷 English → French',
    text: 'Good morning! Please let me know if you need any assistance with this translation.',
    target: 'French',
    source: 'English',
  },
  {
    label: '🇪🇸 Spanish → English',
    text: 'Hola, ¿cómo estás hoy? Necesito traducir este archivo para nuestra reunión.',
    target: 'English',
    source: 'Spanish',
  },
  {
    label: '🇫🇷 French → Spanish',
    text: 'Bonjour mon ami, j\'aimerais collaborer avec vous sur ce projet important.',
    target: 'Spanish',
    source: 'French',
  },
];

export const AITranslatorPage: React.FC = () => {
  const [text, setText] = useState('');
  const [targetLang, setTargetLang] = useState('Spanish');
  const [sourceLang, setSourceLang] = useState('auto');
  const [result, setResult] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docName, setDocName] = useState<string | null>(null);
  const { isAuthenticated } = useAuthStore();

  const executeTranslation = async (txt: string, tgt: string, src: string) => {
    if (!txt.trim()) return;
    setTranslating(true);
    try {
      const { data } = await apiClient.post('/ai/translate', {
        text: txt.slice(0, 10000),
        target_language: tgt,
        source_language: src,
      });
      setResult(data.translated_text);
      toast.success(`Translated into ${tgt}!`);
    } catch (err: any) {
      const msg = err?.response?.data?.detail || getUserFriendlyErrorMessage(err);
      toast.error(typeof msg === 'string' ? msg : 'Translation failed');
    } finally {
      setTranslating(false);
    }
  };

  const handleTranslate = () => {
    executeTranslation(text, targetLang, sourceLang);
  };

  const handleSwap = () => {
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
    setDocFile(file);
    setUploadingDoc(true);
    setDocName(file.name);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('target_language', targetLang);
      fd.append('source_language', sourceLang);
      const { data } = await uploadWithProgress('/ai/translate-file', fd, () => {});
      setText(data.original_text || '');
      setResult(data.translated_text || '');
      toast.success(`Translated ${data.filename || file.name} into ${targetLang}!`);
    } catch (err: any) {
      const msg = err?.response?.data?.detail || getUserFriendlyErrorMessage(err);
      toast.error(typeof msg === 'string' ? msg : 'Document translation failed');
    } finally {
      setUploadingDoc(false);
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'application/pdf': ['.pdf'], 'text/plain': ['.txt'], 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'] },
    maxFiles: 1,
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
    <div className="min-h-screen pt-20 pb-16 px-3 sm:px-4 lg:px-8 relative z-10 text-slate-900 overflow-x-hidden">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Navigation & Header Status */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200/80">
          <div className="flex items-center gap-3">
            <BackToToolsButton defaultCategory="ai" />
            <div className="h-5 w-px bg-slate-200 hidden sm:block" />
            <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
              <span className="font-semibold text-slate-700">AI Translator</span>
              <span>•</span>
              <span className="text-slate-400">Multilingual Synthesis</span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold px-3 py-1 rounded-full bg-cyan-50 text-cyan-700 border border-cyan-200 shadow-2xs">
            <Globe className="w-3.5 h-3.5 text-cyan-600" />
            <span>AI Neural Translator</span>
          </div>
        </div>

        {/* Guest Mode Banner */}
        {!isAuthenticated && (
          <div className="rounded-xl px-4 py-2.5 bg-gradient-to-r from-cyan-50/90 via-blue-50/70 to-slate-50 border border-cyan-200/80 flex items-center justify-between gap-3 text-xs sm:text-sm text-slate-700 shadow-2xs">
            <div className="flex items-center gap-2 min-w-0">
              <Info className="w-4 h-4 text-cyan-600 flex-shrink-0" />
              <p className="truncate">
                <span className="font-semibold text-slate-900">Guest Mode:</span> Files are processed privately.{' '}
                <Link to="/login" className="font-bold text-cyan-600 hover:underline">Login</Link> or{' '}
                <Link to="/register" className="font-bold text-cyan-600 hover:underline">Create Account</Link> to save translation history.
              </p>
            </div>
          </div>
        )}

        {/* Horizontal 2-Column Studio Workbench */}
        {!result && !text ? (
          <ToolDropZone
            title="AI Translator"
            description="Translate documents and text across 15+ languages with AI contextual precision."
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
            onClearFile={() => {
              setDocFile(null);
              setDocName(null);
              setText('');
              setResult(null);
            }}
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
                      {/* Language Selection Bar */}
                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                          Language Pair
                        </label>
                        <div className="flex items-center gap-2">
                          <select
                            value={sourceLang}
                            onChange={(e) => setSourceLang(e.target.value)}
                            className="flex-1 bg-white border border-slate-200 rounded-xl px-2.5 py-2 text-xs text-slate-900 font-semibold focus:outline-none focus:border-cyan-500 shadow-inner"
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
                            className="flex-1 bg-white border border-slate-200 rounded-xl px-2.5 py-2 text-xs text-slate-900 font-semibold focus:outline-none focus:border-cyan-500 shadow-inner"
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
                            <Sparkles className="w-3.5 h-3.5" />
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
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* Left Column: Source Text */}
            <div className="lg:col-span-6 space-y-4">
              <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-6 space-y-4 flex flex-col h-[520px]">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">From:</span>
                    <select
                      value={sourceLang}
                      onChange={(e) => setSourceLang(e.target.value)}
                      className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1 text-xs text-slate-900 font-semibold focus:outline-none focus:border-cyan-500"
                    >
                      <option value="auto">Auto-Detect</option>
                      {SUPPORTED_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.flag} {l.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    {docName && (
                      <span className="text-[11px] text-cyan-700 bg-cyan-50 border border-cyan-200 px-2 py-0.5 rounded font-mono font-semibold truncate max-w-[130px]">
                        {docName}
                      </span>
                    )}
                    <span className="text-[11px] text-slate-400 font-mono">
                      {text.length.toLocaleString()}/10,000
                    </span>
                    {text && (
                      <button
                        type="button"
                        onClick={() => { setDocFile(null); setText(''); setResult(null); setDocName(null); }}
                        className="text-xs text-slate-400 hover:text-slate-800 font-semibold cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Enter or paste text to translate..."
                  className="flex-1 w-full bg-slate-50/60 border border-slate-200/80 rounded-2xl p-4 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 resize-none outline-none focus:bg-white focus:border-cyan-500 shadow-inner leading-relaxed transition-colors"
                  maxLength={10000}
                />

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => { setText(''); setResult(null); setDocName(null); }}
                    className="btn-secondary text-xs py-2 px-3 flex items-center gap-1.5 rounded-xl cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>New Document</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleTranslate}
                    disabled={!text.trim() || translating}
                    className="btn-primary text-xs py-2 px-4 flex items-center gap-1.5 rounded-xl shadow-sm font-bold cursor-pointer"
                  >
                    {translating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>{translating ? 'Translating...' : 'Translate'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right Column: Translated Result */}
            <div className="lg:col-span-6 space-y-4">
              <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-6 space-y-4 flex flex-col h-[520px]">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">To:</span>
                    <select
                      value={targetLang}
                      onChange={(e) => {
                        setTargetLang(e.target.value);
                        if (text.trim()) executeTranslation(text, e.target.value, sourceLang);
                      }}
                      className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1 text-xs text-slate-900 font-semibold focus:outline-none focus:border-cyan-500"
                    >
                      {SUPPORTED_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.flag} {l.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {result && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleSpeak}
                        title={`Read aloud in ${targetLang}`}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleCopy}
                        className="btn-secondary text-xs py-1 px-2.5 flex items-center gap-1 rounded-lg cursor-pointer"
                      >
                        {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copied ? 'Copied' : 'Copy'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={downloadTxt}
                        className="btn-secondary text-xs py-1 px-2.5 flex items-center gap-1 rounded-lg cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> TXT
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex-1 bg-slate-50/60 border border-slate-200/80 rounded-2xl p-4 overflow-y-auto shadow-inner">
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

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-500">
                  <span className="text-[11px] font-mono text-slate-400">
                    Engine: ConvertX Multilingual AI
                  </span>
                  <div className="flex items-center gap-1.5 font-semibold text-cyan-800">
                    <span>{SUPPORTED_LANGUAGES.find((l) => l.code === targetLang)?.flag}</span>
                    <span>{targetLang}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AITranslatorPage;
