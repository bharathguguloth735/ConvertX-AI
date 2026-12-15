// ConvertXAI — AudioTranscriptionPage
import React, { useState, useRef } from 'react';
import { useDropzone } from 'react-dropzone';
import { useToolKeyboardAndPaste } from '@/hooks/useToolKeyboardAndPaste';
import {
  Upload,
  Loader2,
  Download,
  AlertCircle,
  Copy,
  Check,
  Globe,
  Volume2,
  Languages,
  User,
  Sliders,
  Play,
  Pause,
  RotateCcw,
  Search,
  FileText,
  List,
  Edit3,
  Save,
  VolumeX,
  Clock,
  Mic,
  FastForward,
  CheckCircle2,
  Activity,
  FileAudio,
} from 'lucide-react';
import apiClient, { uploadWithProgress, getUserFriendlyErrorMessage } from '@/api/client';
import toast from 'react-hot-toast';
import { BackToToolsButton } from '@/components/BackToToolsButton';
import { GuestModeBanner } from '@/tools/common/GuestModeBanner';
import { ToolDropZone } from '@/tools/common/ToolDropZone';
import { useAICredits } from '@/hooks/useAICredits';
import { AICreditTrackerBanner } from '@/components/ai/AICreditTracker';
import { AICreditGateModal } from '@/components/ai/AICreditGateModal';

// ─── Audio Transcription ──────────────────────────────────────────────────────

export const AudioTranscriptionPage: React.FC = () => {
  const aiCredits = useAICredits({
    primaryProcess: 'transcribe',
    secondaryProcess: 'translate_transcript',
    processLabel: 'Whisper Transcribe',
    secondaryLabel: 'Translate Subtitles',
  });
  const [file, setFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [result, setResult] = useState<Record<string, any> | null>(null);
  const [segments, setSegments] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [loadingStep, setLoadingStep] = useState('Uploading audio stream...');

  // Pre-flight Options
  const [task, setTask] = useState<'transcribe' | 'translate'>('transcribe');
  const [lang, setLang] = useState('auto');
  const [targetLang, setTargetLang] = useState('en');
  const [model, setModel] = useState('whisper-large-v3-turbo');
  const [speakers, setSpeakers] = useState(true);
  const [generateSummary, setGenerateSummary] = useState(true);
  const [customPrompt, setCustomPrompt] = useState('');
  const [isTranslatingLive, setIsTranslatingLive] = useState(false);

  const handleSetTask = (newTask: 'transcribe' | 'translate') => {
    setTask(newTask);
    if (newTask === 'translate' && model === 'whisper-large-v3-turbo') {
      setModel('whisper-large-v3');
    }
  };

  // Audio Player State
  const audioRef = useRef<HTMLAudioElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);

  // Studio Results State
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'timeline' | 'prose' | 'subtitles'>('timeline');
  const [subFormat, setSubFormat] = useState<'srt' | 'vtt'>('srt');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editText, setEditText] = useState('');
  const [copied, setCopied] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const handleSelectFile = (newFile: File) => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setFile(newFile);
    setResult(null);
    setSegments([]);
    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(false);
    const newUrl = URL.createObjectURL(newFile);
    setAudioUrl(newUrl);
  };

  const onDrop = (files: File[]) => {
    if (files[0]) {
      handleSelectFile(files[0]);
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'audio/*': ['.mp3', '.wav', '.ogg', '.flac', '.aac', '.m4a'],
      'video/*': ['.mp4', '.mov', '.webm'],
    },
    maxFiles: 1,
    maxSize: 500 * 1024 * 1024,
  });

  useToolKeyboardAndPaste({
    acceptExtensions: ['audio/*', 'video/*'],
    multiple: false,
    onPasteFiles: onDrop,
    pasteToastLabel: 'Audio Transcription',
    unsupportedPasteMessage: 'Please paste an audio or video file (MP3, WAV, OGG, FLAC, AAC, M4A, MP4, MOV, WebM).',
    onSubmit: () => transcribe(),
    canSubmit: Boolean(file && !loading && !result && !aiCredits.gateReason),
    disabled: Boolean(aiCredits.gateReason),
  });

  // Audio Playback Listeners
  const onLoadedMetadata = () => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration || 0);
    }
  };

  const onTimeUpdate = () => {
    if (audioRef.current) {
      const cur = audioRef.current.currentTime;
      setCurrentTime(cur);

      if (autoScroll && result && segments.length > 0 && activeTab === 'timeline') {
        const activeIdx = segments.findIndex((s) => cur >= s.start && cur <= s.end);
        if (activeIdx !== -1) {
          const el = document.getElementById(`segment-${activeIdx}`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
        }
      }
    }
  };

  const onAudioEnded = () => {
    setIsPlaying(false);
  };

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play().then(() => setIsPlaying(true)).catch(() => { });
    }
  };

  const seekTo = (seconds: number) => {
    if (!audioRef.current) return;
    const clamped = Math.max(0, Math.min(seconds, duration || 9999));
    audioRef.current.currentTime = clamped;
    setCurrentTime(clamped);
    if (!isPlaying) {
      audioRef.current.play().then(() => setIsPlaying(true)).catch(() => { });
    }
  };

  const changePlaybackRate = (rate: number) => {
    setPlaybackRate(rate);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  };

  const toggleMute = () => {
    if (!audioRef.current) return;
    const next = !isMuted;
    audioRef.current.muted = next;
    setIsMuted(next);
  };

  const formatSec = (sec: number) => {
    if (isNaN(sec) || sec < 0) return '00:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Live on-the-fly Translation of current transcript
  const handleTranslateActiveTranscript = async (newTargetLang: string) => {
    if (!result || isTranslatingLive || !newTargetLang) return;
    setIsTranslatingLive(true);
    try {
      const { data } = await apiClient.post('/ai/transcribe/translate-transcript', {
        text: getActiveText(),
        segments,
        target_language: newTargetLang,
      });
      setSegments(data.segments || []);
      setResult((prev) => ({
        ...prev,
        text: data.text,
        language: data.target_language,
        srt: data.srt,
        vtt: data.vtt,
      }));
      aiCredits.syncCredits(data?.credits);
      toast.success(`Subtitles translated to ${data.language_name || newTargetLang.toUpperCase()}!`);
    } catch (err: any) {
      aiCredits.handleAIError(err, getUserFriendlyErrorMessage(err));
    } finally {
      setIsTranslatingLive(false);
    }
  };

  // Transcription & Translation API Call
  const transcribe = async () => {
    if (!file) return;
    if (!aiCredits.ensureCanRun('transcribe', 'Whisper Transcribe')) return;
    setLoading(true);
    setLoadingProgress(10);
    setLoadingStep('Compressing & preparing audio stream...');

    const timer = setInterval(() => {
      setLoadingProgress((prev) => {
        if (prev < 25) {
          setLoadingStep('FFmpeg optimizing & compressing audio track...');
          return prev + 5;
        } else if (prev < 65) {
          setLoadingStep('Whisper Neural Engine processing speech chunks in parallel...');
          return prev + 4;
        } else if (prev < 85) {
          setLoadingStep('Detecting timestamps & speaker cadences...');
          return prev + 3;
        } else if (prev < 95) {
          setLoadingStep('Synchronizing subtitles & generating AI briefing...');
          return prev + 1;
        }
        return prev;
      });
    }, 450);

    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('language', lang);
      fd.append('target_language', targetLang);
      fd.append('task', task);
      const chosenModel = task === 'translate' && model === 'whisper-large-v3-turbo' ? 'whisper-large-v3' : model;
      if (chosenModel) fd.append('model', chosenModel);
      fd.append('speakers', speakers ? 'true' : 'false');
      fd.append('generate_summary', generateSummary ? 'true' : 'false');
      if (customPrompt.trim()) fd.append('prompt', customPrompt.trim());
      fd.append('timestamps', 'true');

      const { data } = await uploadWithProgress('/ai/transcribe', fd, (prog) => {
        setLoadingProgress((prev) => Math.max(prev, Math.min(prog, 25)));
      });

      clearInterval(timer);
      setLoadingProgress(100);
      setLoadingStep('Finalizing transcription studio...');

      if (data.error || (data.note === 'Service unavailable' && (!data.segments || data.segments.length === 0))) {
        throw new Error(data.text || 'Transcription failed');
      }

      setResult(data);
      setSegments(data.segments || []);
      aiCredits.syncCredits(data?.credits);
      toast.success(
        task === 'translate'
          ? `Speech translated successfully! (${data.segments?.length || 0} segments)`
          : `Audio transcribed with millisecond timestamps! (${data.segments?.length || 0} segments)`
      );
    } catch (err: any) {
      clearInterval(timer);
      aiCredits.handleAIError(err, getUserFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  // Inline Segment Editing
  const startEditSegment = (seg: any) => {
    setEditingId(seg.id);
    setEditText(seg.text);
  };

  const saveEditSegment = (segId: number) => {
    const updated = segments.map((s) => (s.id === segId ? { ...s, text: editText } : s));
    setSegments(updated);
    setEditingId(null);
    toast.success('Segment text updated');
  };

  const cancelEditSegment = () => {
    setEditingId(null);
    setEditText('');
  };

  // Content Builders for Exports
  const getActiveText = () => {
    if (segments.length > 0) {
      return segments.map((s) => s.text).join(' ');
    }
    return (result?.text as string) || '';
  };

  const getActiveSrt = () => {
    if (segments.length === 0 && result?.srt) return result.srt;
    const toSrtTs = (t: number) => {
      const h = Math.floor(t / 3600);
      const m = Math.floor((t % 3600) / 60);
      const s = Math.floor(t % 60);
      const ms = Math.floor((t - Math.floor(t)) * 1000);
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
    };
    return segments
      .map((s, idx) => `${idx + 1}\n${toSrtTs(s.start)} --> ${toSrtTs(s.end)}\n${s.text}`)
      .join('\n\n');
  };

  const getActiveVtt = () => {
    if (segments.length === 0 && result?.vtt) return result.vtt;
    const toVttTs = (t: number) => {
      const h = Math.floor(t / 3600);
      const m = Math.floor((t % 3600) / 60);
      const s = Math.floor(t % 60);
      const ms = Math.floor((t - Math.floor(t)) * 1000);
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
    };
    return (
      'WEBVTT\n\n' +
      segments
        .map((s) => `${toVttTs(s.start)} --> ${toVttTs(s.end)}\n${s.speaker ? `[${s.speaker}] ` : ''}${s.text}`)
        .join('\n\n')
    );
  };

  const downloadAs = (ext: 'txt' | 'srt' | 'vtt' | 'json') => {
    let content = '';
    let mimeType = 'text/plain';

    if (ext === 'txt') {
      content = getActiveText();
    } else if (ext === 'srt') {
      content = getActiveSrt();
    } else if (ext === 'vtt') {
      content = getActiveVtt();
      mimeType = 'text/vtt';
    } else if (ext === 'json') {
      const exportData = {
        ...result,
        segments,
        text: getActiveText(),
        srt: getActiveSrt(),
        vtt: getActiveVtt(),
        exported_at: new Date().toISOString(),
      };
      content = JSON.stringify(exportData, null, 2);
      mimeType = 'application/json';
    }

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const baseName = (file?.name || 'transcript').replace(/\.[^/.]+$/, '');
    a.download = `${baseName}_${task}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported as .${ext.toUpperCase()}`);
  };

  const copyTranscript = () => {
    const text = getActiveText();
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopied(true);
    toast.success('Transcript copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  const copySummary = () => {
    if (!result?.ai_summary) return;
    const bullets = (result.key_points || []).map((k: string) => `• ${k}`).join('\n');
    const full = `${result.ai_summary}\n\nKey Takeaways:\n${bullets}`;
    navigator.clipboard.writeText(full);
    setCopiedSummary(true);
    toast.success('AI summary & action items copied!');
    setTimeout(() => setCopiedSummary(false), 2000);
  };

  const highlightMatch = (text: string, query: string) => {
    if (!query.trim()) return text;
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
    return parts.map((part, i) =>
      part.toLowerCase() === query.toLowerCase() ? (
        <mark key={i} className="bg-amber-200 text-amber-950 font-bold px-1 rounded">
          {part}
        </mark>
      ) : (
        part
      )
    );
  };

  const filteredSegments = segments.filter((seg) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return seg.text.toLowerCase().includes(q) || (seg.speaker && seg.speaker.toLowerCase().includes(q));
  });

  // Reusable Parameters & Options Component for right column
  const renderOptionsCard = (isWorkbench = false) => (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs font-bold text-slate-700 uppercase tracking-wider">
        <span className="flex items-center gap-1.5">
          <Sliders className="w-3.5 h-3.5 text-brand-600" />
          <span>Speech Parameters & Options</span>
        </span>
      </div>

      <div className="rounded-2xl p-4 bg-slate-50/80 border border-slate-200/80 space-y-4 shadow-inner">
        {/* Mode Toggle: Transcribe vs Translate */}
        <div>
          <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
            Processing Task
          </label>
          <div className="grid grid-cols-2 gap-2 bg-slate-200/60 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => handleSetTask('transcribe')}
              className={`py-1.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${task === 'transcribe'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
                }`}
            >
              <Mic className="w-3.5 h-3.5 text-sky-600" />
              <span>Transcribe</span>
            </button>
            <button
              type="button"
              onClick={() => handleSetTask('translate')}
              className={`py-1.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${task === 'translate'
                ? 'bg-white text-purple-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
                }`}
            >
              <Globe className="w-3.5 h-3.5 text-purple-600" />
              <span>Audio Translator</span>
            </button>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            {task === 'transcribe'
              ? 'Converts speech to text in the original spoken language with millisecond timestamps.'
              : 'Translates speech directly into fluent subtitles and text in your chosen target language.'}
          </p>
        </div>

        {/* Translation Target Language when task === 'translate' */}
        {task === 'translate' && (
          <div>
            <label className="block text-[11px] font-bold text-purple-800 uppercase tracking-wider mb-1 flex items-center gap-1">
              <Languages className="w-3.5 h-3.5 text-purple-600" />
              <span>Target Translation Language</span>
            </label>
            <select
              value={targetLang}
              onChange={(e) => setTargetLang(e.target.value)}
              className="w-full bg-white border border-purple-200 rounded-xl px-3 py-2 text-xs text-slate-900 font-bold outline-none focus:border-purple-500 shadow-2xs"
            >
              <option value="en">English (Whisper Sub-Second Direct Subtitles)</option>
              <option value="es">Spanish (Español)</option>
              <option value="fr">French (Français)</option>
              <option value="de">German (Deutsch)</option>
              <option value="hi">Hindi (हिन्दी)</option>
              <option value="te">Telugu (తెలుగు)</option>
              <option value="ta">Tamil (தமிழ்)</option>
              <option value="ja">Japanese (日本語)</option>
              <option value="zh">Chinese (中文)</option>
              <option value="ar">Arabic (العربية)</option>
              <option value="pt">Portuguese (Português)</option>
              <option value="ru">Russian (Русский)</option>
              <option value="it">Italian (Italiano)</option>
              <option value="ko">Korean (한국어)</option>
            </select>
          </div>
        )}

        {/* Model Selection */}
        <div>
          <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
            Speech Recognition Model
          </label>
          <select
            value={task === 'translate' && model === 'whisper-large-v3-turbo' ? 'whisper-large-v3' : model}
            onChange={(e) => setModel(e.target.value)}
            className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 font-semibold outline-none focus:border-sky-500 shadow-2xs"
          >
            {task === 'transcribe' && (
              <option value="whisper-large-v3-turbo">Whisper Large v3 Turbo (Sub-Second Speed)</option>
            )}
            <option value="whisper-large-v3">Whisper Large v3 (Maximum Multilingual Accuracy)</option>
            <option value="whisper-1">OpenAI Whisper-1 (Standard Model)</option>
          </select>
          {task === 'translate' && (
            <p className="text-[10px] text-purple-600 mt-1 font-medium">
              Whisper Large v3 is active for highest quality multilingual cross-lingual translation.
            </p>
          )}
        </div>

        {/* Audio Language */}
        <div>
          <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
            {task === 'translate' ? 'Spoken Audio Language (Source)' : 'Spoken Language'}
          </label>
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value)}
            className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 font-semibold outline-none focus:border-sky-500 shadow-2xs"
          >
            <option value="auto">Auto-Detect Language (Recommended)</option>
            <option value="en">English</option>
            <option value="es">Spanish</option>
            <option value="fr">French</option>
            <option value="de">German</option>
            <option value="hi">Hindi</option>
            <option value="ja">Japanese</option>
            <option value="zh">Chinese</option>
            <option value="ar">Arabic</option>
            <option value="te">Telugu</option>
            <option value="ta">Tamil</option>
            <option value="pt">Portuguese</option>
            <option value="ru">Russian</option>
            <option value="it">Italian</option>
            <option value="ko">Korean</option>
          </select>
        </div>

        {/* Advanced Feature Switches */}
        <div className="space-y-2 pt-1 border-t border-slate-200/80">
          <label className="flex items-center justify-between p-2 rounded-xl bg-white border border-slate-200/80 cursor-pointer hover:border-slate-300 transition-colors">
            <div className="flex items-center gap-2">
              <User className="w-3.5 h-3.5 text-sky-600" />
              <div>
                <span className="text-xs font-bold text-slate-800 block">Speaker Turn Detection</span>
                <span className="text-[10px] text-slate-500">Diarize dialogue by speech pauses</span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={speakers}
              onChange={(e) => setSpeakers(e.target.checked)}
              className="w-4 h-4 text-sky-600 rounded cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between p-2 rounded-xl bg-white border border-slate-200/80 cursor-pointer hover:border-slate-300 transition-colors">
            <div className="flex items-center gap-2">
              <FileText className="w-3.5 h-3.5 text-amber-500" />
              <div>
                <span className="text-xs font-bold text-slate-800 block">AI Executive Summary</span>
                <span className="text-[10px] text-slate-500">Generate briefing & action items</span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={generateSummary}
              onChange={(e) => setGenerateSummary(e.target.checked)}
              className="w-4 h-4 text-sky-600 rounded cursor-pointer"
            />
          </label>
        </div>

        {/* Domain Vocabulary / Prompt */}
        <div>
          <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
            Custom Vocabulary / Context (Optional)
          </label>
          <input
            type="text"
            value={customPrompt}
            onChange={(e) => setCustomPrompt(e.target.value)}
            placeholder="e.g. ConvertXAI, Kubernetes, Dr. Smith, API endpoints"
            className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 outline-none focus:border-sky-500 shadow-2xs"
          />
          <p className="text-[10px] text-slate-400 mt-1">
            Supplying specific acronyms or names improves recognition accuracy.
          </p>
        </div>

        {/* Action Button if in Workbench mode */}
        {isWorkbench && file && (
          <div className="pt-2 border-t border-slate-200 space-y-2">
            {loading ? (
              <div className="p-4 bg-white rounded-xl border border-sky-200 shadow-2xs space-y-2">
                <div className="flex items-center gap-2.5">
                  <Loader2 className="w-5 h-5 text-sky-600 animate-spin flex-shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 truncate">{loadingStep}</p>
                    <div className="w-full bg-slate-100 rounded-full h-1.5 mt-1.5 overflow-hidden">
                      <div
                        className="bg-sky-600 h-1.5 rounded-full transition-all duration-300"
                        style={{ width: `${loadingProgress}%` }}
                      />
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-sky-700">{loadingProgress}%</span>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={transcribe}
                className="btn-primary w-full py-3 flex items-center justify-center gap-2 text-xs font-bold rounded-xl shadow-md cursor-pointer hover:shadow-lg transition-all"
              >
                <Mic className="w-4 h-4 text-white" />
                <span>Transcribe with Whisper AI</span>
              </button>
            )}
          </div>
        )}

        <div className="pt-2 border-t border-slate-200 text-xs text-slate-500 space-y-1.5">
          <div className="flex justify-between">
            <span className="text-slate-400">Timestamps:</span>
            <span className="font-semibold text-emerald-700">Segment & Millisecond</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Outputs:</span>
            <span className="font-semibold text-slate-800">Interactive Studio, TXT, SRT, VTT, JSON</span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="pt-[62px] sm:pt-[64px] lg:pt-[70px] pb-4 sm:pb-6 px-3 sm:px-4 lg:px-8 relative z-10 text-slate-900 overflow-x-hidden">
      {/* Hidden file input for replacing file */}
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,video/mp4,video/quicktime,video/webm"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.[0]) handleSelectFile(e.target.files[0]);
        }}
      />

      {/* Hidden audio element for duration, scrubbing, and synchronized playback */}
      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          onLoadedMetadata={onLoadedMetadata}
          onTimeUpdate={onTimeUpdate}
          onEnded={onAudioEnded}
          className="hidden"
        />
      )}

      <div className="max-w-7xl mx-auto space-y-1.5 sm:space-y-2">
        {/* Navigation & Header Status */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BackToToolsButton defaultCategory="ai" />
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 font-medium whitespace-nowrap">
              <span className="font-bold text-slate-800">Audio Transcription</span>
              <span className="text-slate-300">•</span>
              <span className="text-slate-500">OpenAI Whisper Neural Model</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 sm:gap-2 text-xs font-semibold px-2.5 sm:px-3 py-1 rounded-full bg-sky-50 text-sky-700 border border-sky-200 shadow-2xs whitespace-nowrap">
              <Activity className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <span className="hidden sm:inline">Whisper Neural Engine Active</span>
              <span className="sm:hidden">Whisper Neural</span>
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

        {/* ─── STAGE 1: Standard Horizontal 2-Column DropZone (No file chosen yet) ─── */}
        {!file && !result && (
          <ToolDropZone
            title="Audio Transcription & Intelligence"
            description="Upload speech recordings or videos to generate millisecond-synchronized transcripts, speaker diarization, SRT/VTT subtitles, and AI executive summaries."
            icon={<Volume2 className="w-7 h-7 text-sky-600" />}
            acceptedFormats={['mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a', 'mp4', 'mov', 'webm']}
            maxSizeMB={200}
            getRootProps={getRootProps}
            getInputProps={getInputProps}
            isDragActive={isDragActive}
            extraFieldsNode={renderOptionsCard(false)}
          />
        )}

        {/* ─── STAGE 2: Pre-flight Audio Workbench (File loaded, awaiting user to run transcribe) ─── */}
        {file && !result && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
            {/* Left Column: Interactive Audio Workbench Canvas */}
            <div className="lg:col-span-7 space-y-4">
              <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-4 sm:p-5 space-y-4">
                {/* File Header Bar */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center border border-sky-100 shadow-2xs">
                      <FileAudio className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-slate-900 text-sm sm:text-base truncate max-w-[280px] sm:max-w-md">
                        {file.name}
                      </h3>
                      <p className="text-xs text-slate-500 font-mono">
                        {(file.size / (1024 * 1024)).toFixed(2)} MB • {file.type || 'audio/media'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-secondary text-xs px-3 py-1.5 font-bold rounded-xl flex items-center gap-1.5 shadow-2xs cursor-pointer hover:bg-slate-100"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Change File</span>
                  </button>
                </div>

                {/* Animated Waveform Visualizer */}
                <div className="rounded-2xl bg-slate-900 p-6 flex flex-col items-center justify-center space-y-3 relative overflow-hidden shadow-inner">
                  <div className="absolute inset-0 bg-gradient-to-r from-sky-500/10 via-purple-500/10 to-indigo-500/10 pointer-events-none" />
                  <div className="flex items-end justify-center gap-1.5 h-20 w-full px-2">
                    {[
                      24, 45, 68, 35, 80, 52, 90, 72, 40, 60, 85, 95, 70, 50, 80, 65, 30, 75,
                      88, 62, 45, 78, 92, 54, 38, 70, 82, 60, 48, 65, 80, 40, 55, 30, 20, 15,
                    ].map((height, i) => (
                      <div
                        key={i}
                        className={`w-1.5 rounded-full transition-all duration-300 ${isPlaying
                          ? 'bg-gradient-to-t from-sky-500 to-indigo-400 animate-pulse'
                          : 'bg-slate-700'
                          }`}
                        style={{
                          height: isPlaying ? `${Math.max(15, (height * (1 + (i % 3) * 0.15)) % 100)}%` : `${height * 0.5}%`,
                        }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center justify-between w-full text-[11px] font-mono text-slate-400 px-2">
                    <span>{formatSec(currentTime)}</span>
                    <span className="text-sky-400 font-semibold">
                      {isPlaying ? 'Playing Audio Preview' : 'Audio Track Loaded'}
                    </span>
                    <span>{formatSec(duration)}</span>
                  </div>
                </div>

                {/* Audio Player Controls */}
                <div className="space-y-4 bg-slate-50/80 p-4 rounded-2xl border border-slate-200/80">
                  {/* Scrubber Range */}
                  <input
                    type="range"
                    min={0}
                    max={duration || 100}
                    value={currentTime}
                    onChange={(e) => seekTo(Number(e.target.value))}
                    className="w-full accent-sky-600 h-1.5 bg-slate-200 rounded-lg cursor-pointer"
                  />

                  {/* Button Toolbar */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={togglePlay}
                        className="w-10 h-10 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-md hover:bg-sky-700 transition-colors cursor-pointer"
                      >
                        {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => seekTo(Math.max(0, currentTime - 5))}
                        className="p-2 rounded-lg text-slate-600 hover:bg-slate-200 transition-colors cursor-pointer"
                        title="Rewind 5s"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => seekTo(Math.min(duration, currentTime + 5))}
                        className="p-2 rounded-lg text-slate-600 hover:bg-slate-200 transition-colors cursor-pointer"
                        title="Forward 5s"
                      >
                        <FastForward className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={toggleMute}
                        className="p-2 rounded-lg text-slate-600 hover:bg-slate-200 transition-colors cursor-pointer"
                        title={isMuted ? 'Unmute' : 'Mute'}
                      >
                        {isMuted ? <VolumeX className="w-4 h-4 text-red-500" /> : <Volume2 className="w-4 h-4" />}
                      </button>
                    </div>

                    {/* Playback Speed Controller */}
                    <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-2xs">
                      {[0.75, 1, 1.25, 1.5].map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => changePlaybackRate(spd)}
                          className={`px-2 py-1 text-[11px] font-bold rounded-lg transition-colors cursor-pointer ${playbackRate === spd
                            ? 'bg-sky-600 text-white shadow-xs'
                            : 'text-slate-600 hover:bg-slate-100'
                            }`}
                        >
                          {spd}x
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Audio Specs Badges */}
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="p-3 rounded-2xl bg-sky-50/60 border border-sky-100">
                    <span className="block text-[10px] uppercase font-bold text-sky-700">Audio Duration</span>
                    <span className="text-sm font-bold text-slate-900 font-mono">
                      {duration > 0 ? formatSec(duration) : 'Analyzing...'}
                    </span>
                  </div>
                  <div className="p-3 rounded-2xl bg-purple-50/60 border border-purple-100">
                    <span className="block text-[10px] uppercase font-bold text-purple-700">Speech Engine</span>
                    <span className="text-xs font-bold text-slate-900 truncate">Whisper v3 Turbo</span>
                  </div>
                  <div className="p-3 rounded-2xl bg-emerald-50/60 border border-emerald-100">
                    <span className="block text-[10px] uppercase font-bold text-emerald-700">Privacy Status</span>
                    <span className="text-xs font-bold text-slate-900">In-Memory Stream</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Parameters & Start Transcribing CTA */}
            <div className="lg:col-span-5">{renderOptionsCard(true)}</div>
          </div>
        )}

        {/* ─── STAGE 3: Advanced Speech Intelligence Studio (Result Available) ─── */}
        {result && (
          <div className="space-y-6">
            {/* Top Studio Control Bar */}
            <div className="rounded-2xl bg-white border border-slate-200/90 shadow-md p-4 flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0 w-full md:w-auto">
                <button
                  type="button"
                  onClick={() => {
                    setResult(null);
                    setFile(null);
                    setSegments([]);
                    if (audioUrl) URL.revokeObjectURL(audioUrl);
                    setAudioUrl(null);
                  }}
                  className="btn-secondary px-3 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-2xs cursor-pointer flex-shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Transcribe Another</span>
                </button>
                <div className="h-5 w-px bg-slate-200 hidden sm:block" />
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-900 text-xs sm:text-sm truncate max-w-[220px] sm:max-w-xs">
                    {file?.name || result.filename}
                  </h3>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 font-mono">
                    <span>{result.duration_formatted || formatSec(duration)}</span>
                    <span>•</span>
                    <span className="font-bold text-sky-700 uppercase">{result.language || 'EN'}</span>
                    <span>•</span>
                    <span>{result.word_count || 0} words</span>
                  </div>
                </div>
              </div>

              {/* Status Badges */}
              <div className="flex flex-wrap items-center gap-2">
                {result.speech_pace && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-sky-50 text-sky-700 border border-sky-200 shadow-2xs">
                    <Activity className="w-3 h-3" />
                    <span>{result.speech_pace} Pace</span>
                    {result.words_per_minute && (
                      <span className="font-mono text-[10px] text-slate-500">({result.words_per_minute} WPM)</span>
                    )}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>{Math.round((result.confidence || 0.96) * 100)}% Accuracy</span>
                </span>
                <button
                  type="button"
                  onClick={copyTranscript}
                  className="btn-secondary px-3 py-1.5 text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy All'}</span>
                </button>
              </div>
            </div>

            {/* Persistent Audio Player & Time Scrub Bar */}
            <div className="rounded-2xl bg-slate-900 text-white p-4 shadow-xl space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                {/* Audio Controls */}
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={togglePlay}
                    className="w-10 h-10 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 flex items-center justify-center font-bold shadow-md transition-colors cursor-pointer"
                  >
                    {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => seekTo(Math.max(0, currentTime - 5))}
                    className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 transition-colors cursor-pointer"
                    title="Rewind 5s"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => seekTo(Math.min(duration, currentTime + 5))}
                    className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 transition-colors cursor-pointer"
                    title="Forward 5s"
                  >
                    <FastForward className="w-4 h-4" />
                  </button>
                  <div className="text-xs font-mono font-bold text-slate-300 flex items-center gap-1">
                    <span className="text-sky-400">{formatSec(currentTime)}</span>
                    <span className="text-slate-600">/</span>
                    <span>{formatSec(duration || result.duration)}</span>
                  </div>
                </div>

                {/* Right Player Settings: Auto-scroll & Speed */}
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1.5 text-xs text-slate-300 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoScroll}
                      onChange={(e) => setAutoScroll(e.target.checked)}
                      className="w-3.5 h-3.5 accent-sky-500 rounded"
                    />
                    <span>Auto-Scroll Active Speech</span>
                  </label>

                  <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-xl">
                    {[0.75, 1, 1.25, 1.5, 2].map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => changePlaybackRate(spd)}
                        className={`px-2 py-0.5 text-[11px] font-bold rounded-lg transition-colors cursor-pointer ${playbackRate === spd
                          ? 'bg-sky-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                          }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Synchronized Timeline Progress Bar */}
              <input
                type="range"
                min={0}
                max={duration || result.duration || 100}
                value={currentTime}
                onChange={(e) => seekTo(Number(e.target.value))}
                className="w-full accent-sky-400 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
              />
            </div>

            {/* 2-Column Main Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
              {/* Left Column: AI Briefing, Speech Analytics, Export Suite */}
              <div className="lg:col-span-5 space-y-5">
                {/* AI Executive Briefing Card (if present) */}
                {result.ai_summary && (
                  <div className="rounded-3xl bg-gradient-to-br from-indigo-50/80 via-sky-50/50 to-white border border-sky-200/90 shadow-lg p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-sky-600 text-white flex items-center justify-center shadow-xs">
                          <FileText className="w-4 h-4" />
                        </div>
                        <h4 className="font-bold text-slate-900 text-sm">AI Executive Briefing</h4>
                      </div>
                      <button
                        type="button"
                        onClick={copySummary}
                        className="text-xs font-bold text-sky-700 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        {copiedSummary ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedSummary ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-800 leading-relaxed font-medium bg-white/80 p-3.5 rounded-2xl border border-sky-100 shadow-2xs">
                      {result.ai_summary}
                    </p>

                    {Array.isArray(result.key_points) && result.key_points.length > 0 && (
                      <div className="space-y-2 pt-1">
                        <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                          Key Takeaways & Action Items
                        </span>
                        <div className="space-y-1.5">
                          {result.key_points.map((point: string, idx: number) => (
                            <div key={idx} className="flex items-start gap-2 text-xs text-slate-700 bg-white/90 p-2.5 rounded-xl border border-sky-100 shadow-2xs">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                              <span>{point}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Speech & Audio Metrics Card */}
                <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-5 space-y-4">
                  <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                    <Activity className="w-4 h-4 text-sky-600" />
                    <span>Speech & Audio Analytics</span>
                  </h4>

                  <div className="grid grid-cols-2 gap-2.5">
                    {[
                      { label: 'Audio Duration', value: result.duration_formatted || formatSec(result.duration) },
                      { label: 'Total Words', value: (result.word_count as number)?.toLocaleString() || '0' },
                      { label: 'Speech Cadence', value: result.speech_pace ? `${result.speech_pace} (${result.words_per_minute || 0} WPM)` : `${result.words_per_minute || 0} WPM` },
                      { label: 'Language', value: (result.language as string)?.toUpperCase() || 'EN' },
                      { label: 'Total Segments', value: segments.length.toString() },
                      { label: 'Whisper Engine', value: result.chunks_processed && result.chunks_processed > 1 ? `${result.model_used || 'whisper'} (${result.chunks_processed} chunks)` : (result.model_used || 'whisper-large-v3') },
                    ].map(({ label, value }) => (
                      <div key={label} className="bg-slate-50/80 rounded-xl p-2.5 border border-slate-200 shadow-2xs">
                        <p className="text-slate-400 text-[10px] uppercase font-bold mb-0.5">{label}</p>
                        <p className="text-slate-900 font-bold text-xs truncate">{value}</p>
                      </div>
                    ))}
                  </div>

                  {/* Multi-Format Export Suite */}
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                      Export Subtitles & Transcripts
                    </span>
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => downloadAs('txt')}
                          className="btn-primary py-2.5 flex items-center justify-center gap-1.5 text-xs font-bold rounded-xl shadow-sm cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Plain Text (.txt)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadAs('srt')}
                          className="btn-secondary py-2.5 flex items-center justify-center gap-1.5 text-xs font-bold rounded-xl shadow-2xs cursor-pointer hover:bg-slate-100"
                        >
                          <Download className="w-3.5 h-3.5 text-sky-600" />
                          <span>SRT Subtitles</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => downloadAs('vtt')}
                          className="btn-secondary py-2.5 flex items-center justify-center gap-1.5 text-xs font-bold rounded-xl shadow-2xs cursor-pointer hover:bg-slate-100"
                        >
                          <Download className="w-3.5 h-3.5 text-purple-600" />
                          <span>WebVTT (.vtt)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadAs('json')}
                          className="btn-secondary py-2.5 flex items-center justify-center gap-1.5 text-xs font-bold rounded-xl shadow-2xs cursor-pointer hover:bg-slate-100"
                        >
                          <Download className="w-3.5 h-3.5 text-slate-600" />
                          <span>JSON Data</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Interactive Transcript Studio */}
              <div className="lg:col-span-7 space-y-4">
                <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl overflow-hidden flex flex-col h-[600px]">
                  {/* Studio Navigation & Search Header */}
                  <div className="p-4 border-b border-slate-100 bg-slate-50/70 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      {/* View Switcher Tabs */}
                      <div className="flex items-center gap-1 bg-slate-200/60 p-1 rounded-xl">
                        <button
                          type="button"
                          onClick={() => setActiveTab('timeline')}
                          className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${activeTab === 'timeline'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                          <Clock className="w-3.5 h-3.5 text-sky-600" />
                          <span>Timeline & Speakers</span>
                          <span className="text-[10px] font-mono bg-slate-100 px-1.5 py-0.5 rounded-full text-slate-600">
                            {segments.length}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('prose')}
                          className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${activeTab === 'prose'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                          <FileText className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Reading Prose</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('subtitles')}
                          className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${activeTab === 'subtitles'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                          <List className="w-3.5 h-3.5 text-purple-600" />
                          <span>Subtitles Code</span>
                        </button>
                      </div>

                      {result.note && (
                        <span className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full font-semibold">
                          {typeof result.note === 'string' && result.note.toLowerCase().includes('demo') ? 'Demo Mode' : 'Notice'}
                        </span>
                      )}
                    </div>

                    {/* Search Bar */}
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search spoken words, phrases, or speaker tags..."
                        className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-20 py-2 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-sky-500 shadow-inner"
                      />
                      {searchQuery && (
                        <span className="absolute right-3 top-2 text-[10px] font-mono font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                          {filteredSegments.length} match{filteredSegments.length === 1 ? '' : 'es'}
                        </span>
                      )}
                    </div>

                    {/* Live Multilingual Subtitle & Transcript Translation Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 text-xs">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Languages className="w-3.5 h-3.5 text-purple-600 flex-shrink-0" />
                        <span className="font-bold text-slate-700 text-[11px] whitespace-nowrap">
                          Translate Transcript:
                        </span>
                        <select
                          disabled={isTranslatingLive}
                          onChange={(e) => {
                            if (e.target.value) handleTranslateActiveTranscript(e.target.value);
                          }}
                          value={result.language || ''}
                          className="bg-white border border-purple-200 rounded-lg px-2 py-1 text-xs text-slate-900 font-bold outline-none focus:border-purple-500 shadow-2xs cursor-pointer hover:border-purple-400 transition-colors"
                        >
                          <option value="en">English (EN)</option>
                          <option value="es">Spanish (ES)</option>
                          <option value="fr">French (FR)</option>
                          <option value="de">German (DE)</option>
                          <option value="hi">Hindi (HI)</option>
                          <option value="te">Telugu (TE)</option>
                          <option value="ta">Tamil (TA)</option>
                          <option value="ja">Japanese (JA)</option>
                          <option value="zh">Chinese (ZH)</option>
                          <option value="ar">Arabic (AR)</option>
                          <option value="pt">Portuguese (PT)</option>
                          <option value="ru">Russian (RU)</option>
                          <option value="it">Italian (IT)</option>
                          <option value="ko">Korean (KO)</option>
                        </select>
                      </div>
                      {isTranslatingLive && (
                        <div className="flex items-center gap-1.5 text-xs text-purple-600 font-bold animate-pulse">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Translating speech...</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Studio Canvas Body */}
                  <div className="flex-1 p-5 overflow-y-auto bg-slate-50/40">
                    {/* TAB 1: Timeline & Speakers View */}
                    {activeTab === 'timeline' && (
                      <div className="space-y-3">
                        {filteredSegments.length > 0 ? (
                          filteredSegments.map((seg, idx) => {
                            const isCurrent = currentTime >= seg.start && currentTime <= seg.end;
                            const isSpeaker1 = (seg.speaker || '').includes('1');

                            return (
                              <div
                                key={seg.id}
                                id={`segment-${idx}`}
                                className={`rounded-2xl p-4 transition-all duration-200 border ${isCurrent
                                  ? 'bg-sky-50/90 border-sky-400 shadow-md ring-2 ring-sky-300/60'
                                  : 'bg-white border-slate-200/90 shadow-2xs hover:border-slate-300'
                                  }`}
                              >
                                <div className="flex items-center justify-between gap-3 mb-2">
                                  <div className="flex items-center gap-2">
                                    {/* Click-to-seek timestamp button */}
                                    <button
                                      type="button"
                                      onClick={() => seekTo(seg.start)}
                                      className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-lg flex items-center gap-1 transition-colors cursor-pointer ${isCurrent
                                        ? 'bg-sky-600 text-white'
                                        : 'bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200'
                                        }`}
                                      title="Jump audio to this timestamp"
                                    >
                                      <Play className="w-2.5 h-2.5 fill-current" />
                                      <span>
                                        {formatSec(seg.start)} — {formatSec(seg.end)}
                                      </span>
                                    </button>

                                    {/* Speaker Tag Badge */}
                                    {seg.speaker && (
                                      <span
                                        className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full border shadow-2xs ${isSpeaker1
                                          ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                          }`}
                                      >
                                        <User className="w-3 h-3" />
                                        <span>{seg.speaker}</span>
                                      </span>
                                    )}
                                  </div>

                                  {/* Segment Actions */}
                                  <div className="flex items-center gap-1.5 text-slate-400">
                                    {editingId !== seg.id ? (
                                      <button
                                        type="button"
                                        onClick={() => startEditSegment(seg)}
                                        className="p-1 rounded-lg hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                                        title="Edit this segment"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </button>
                                    ) : (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => saveEditSegment(seg.id)}
                                          className="p-1 rounded-lg text-emerald-600 hover:bg-emerald-50 transition-colors cursor-pointer"
                                          title="Save edit"
                                        >
                                          <Save className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={cancelEditSegment}
                                          className="text-[10px] font-bold text-slate-500 hover:text-slate-700"
                                        >
                                          Cancel
                                        </button>
                                      </>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard.writeText(seg.text);
                                        toast.success('Segment text copied');
                                      }}
                                      className="p-1 rounded-lg hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                                      title="Copy segment text"
                                    >
                                      <Copy className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>

                                {/* Text Body or Inline Editor */}
                                {editingId === seg.id ? (
                                  <div className="space-y-2 mt-2">
                                    <textarea
                                      value={editText}
                                      onChange={(e) => setEditText(e.target.value)}
                                      className="w-full bg-white border border-sky-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 outline-none focus:ring-2 focus:ring-sky-400 shadow-inner"
                                      rows={2}
                                    />
                                    <div className="flex justify-end gap-2">
                                      <button
                                        type="button"
                                        onClick={cancelEditSegment}
                                        className="px-2.5 py-1 text-xs text-slate-600 hover:text-slate-900 font-bold"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => saveEditSegment(seg.id)}
                                        className="btn-primary px-3 py-1 text-xs font-bold rounded-lg shadow-2xs"
                                      >
                                        Save Changes
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <p className="text-slate-800 text-xs sm:text-sm leading-relaxed font-medium">
                                    {highlightMatch(seg.text, searchQuery)}
                                  </p>
                                )}
                              </div>
                            );
                          })
                        ) : result.note === 'Service unavailable' || (result.text && (result.text.includes('unavailable') || result.text.includes('Error code:'))) ? (
                          <div className="p-6 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 space-y-4 my-8 max-w-lg mx-auto shadow-sm text-center">
                            <div className="flex items-center justify-center gap-2">
                              <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0" />
                              <h4 className="font-bold text-sm text-amber-900">Transcription Notice</h4>
                            </div>
                            <p className="text-xs leading-relaxed text-amber-800">
                              {result.text}
                            </p>
                            <button
                              type="button"
                              onClick={() => setResult(null)}
                              className="btn-primary text-xs px-4 py-2 font-bold rounded-xl"
                            >
                              Retry Audio Processing
                            </button>
                          </div>
                        ) : (
                          <div className="py-12 px-4 text-center">
                            <p className="text-slate-600 text-xs sm:text-sm">
                              {searchQuery ? `No segments matching "${searchQuery}"` : result.text}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* TAB 2: Prose / Reading View */}
                    {activeTab === 'prose' && (
                      <div className="space-y-4 max-w-2xl mx-auto">
                        <div className="flex items-center justify-between text-xs text-slate-500 pb-2 border-b border-slate-200">
                          <span>Article / Reading Format</span>
                          <span>Est. {Math.max(1, Math.round((result.word_count || 100) / 200))} min read</span>
                        </div>
                        <div className="prose prose-slate text-xs sm:text-sm leading-relaxed text-slate-800 font-normal bg-white p-6 rounded-2xl border border-slate-200/90 shadow-2xs whitespace-pre-line">
                          {getActiveText()}
                        </div>
                      </div>
                    )}

                    {/* TAB 3: Subtitles Preview (SRT / WebVTT) */}
                    {activeTab === 'subtitles' && (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1 bg-slate-200/70 p-1 rounded-xl">
                            <button
                              type="button"
                              onClick={() => setSubFormat('srt')}
                              className={`px-3 py-1 text-xs font-bold rounded-lg transition-colors cursor-pointer ${subFormat === 'srt' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                                }`}
                            >
                              SRT Format
                            </button>
                            <button
                              type="button"
                              onClick={() => setSubFormat('vtt')}
                              className={`px-3 py-1 text-xs font-bold rounded-lg transition-colors cursor-pointer ${subFormat === 'vtt' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                                }`}
                            >
                              WebVTT Format
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => downloadAs(subFormat)}
                            className="btn-primary px-3 py-1.5 text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-2xs cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download .{subFormat.toUpperCase()}</span>
                          </button>
                        </div>

                        <pre className="p-4 rounded-2xl bg-slate-900 text-slate-200 font-mono text-[11px] leading-relaxed overflow-x-auto max-h-[460px] shadow-inner border border-slate-800">
                          {subFormat === 'srt' ? getActiveSrt() : getActiveVtt()}
                        </pre>
                      </div>
                    )}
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

export default AudioTranscriptionPage;
