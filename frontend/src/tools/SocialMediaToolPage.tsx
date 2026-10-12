// DocuFlow AI — Modern Social Media & Instagram Downloader Page
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
  Share2, Shield, Download, CheckCircle2,
  AlertCircle, RefreshCw, Clipboard, X,
  Check, Instagram, Video, Globe, Link2
} from 'lucide-react';
import { socialApi } from '@/api/socialApi';
import { downloadFile } from '@/utils/downloadHelper';
import {
  SocialMediaMetadata,
  SocialMediaDownloadRecord,
  SocialMediaOption,
} from '@/types';
import { BackToToolsButton } from '@/components/BackToToolsButton';
import { SocialMediaPreviewCard } from './social/SocialMediaPreviewCard';
import { SocialDownloadOptions } from './social/SocialDownloadOptions';
import { SocialDownloadHistory } from './social/SocialDownloadHistory';
import { SocialHowItWorks } from './social/SocialHowItWorks';


interface SocialMediaToolPageProps {
  presetPlatform?: string;
  presetToolName?: string;
}

export const SocialMediaToolPage: React.FC<SocialMediaToolPageProps> = ({
  presetPlatform = 'instagram',
  presetToolName = 'Instagram Media Downloader',
}) => {
  const [searchParams] = useSearchParams();
  const initialUrl = searchParams.get('url') || '';

  const [platform, setPlatform] = useState<string>(presetPlatform);
  const [inputUrl, setInputUrl] = useState<string>(initialUrl);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [activeDownloadingId, setActiveDownloadingId] = useState<string | null>(null);

  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [isValidUrl, setIsValidUrl] = useState<boolean | null>(null);

  const [metadata, setMetadata] = useState<SocialMediaMetadata | null>(null);
  const [isPlayingVideo, setIsPlayingVideo] = useState<boolean>(false);
  const [copiedCaption, setCopiedCaption] = useState<boolean>(false);
  const [imageError, setImageError] = useState<boolean>(false);

  const [downloadResult, setDownloadResult] = useState<{
    download_url: string;
    filename: string;
    file_size: number;
    expires_at?: string;
  } | null>(null);

  const [history, setHistory] = useState<SocialMediaDownloadRecord[]>([]);

  useEffect(() => {
    fetchHistory();
    if (initialUrl) {
      handleAnalyze(initialUrl);
    }
  }, []);

  const fetchHistory = async () => {
    try {
      const items = await socialApi.getHistory();
      setHistory(items);
    } catch {
      // Guest or silent fail
    }
  };

  const autoDetectPlatform = (url: string) => {
    const clean = url.trim().toLowerCase();
    if (clean.includes('instagram.com') || clean.includes('instagr.am')) {
      setPlatform('instagram');
    } else if (
      clean.includes('youtube.com') ||
      clean.includes('youtu.be') ||
      clean.includes('tiktok.com') ||
      clean.includes('twitter.com') ||
      clean.includes('x.com') ||
      clean.includes('facebook.com') ||
      clean.includes('fb.watch')
    ) {
      setPlatform('video_url');
    }
  };

  const handleUrlChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setInputUrl(val);
    setMetadata(null);
    setDownloadResult(null);
    setValidationMsg(null);
    setIsValidUrl(null);
    setIsPlayingVideo(false);
    setImageError(false);
    autoDetectPlatform(val);
  };

  const handlePasteClipboard = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const text = await navigator.clipboard.readText();
        if (text) {
          setInputUrl(text);
          setMetadata(null);
          setDownloadResult(null);
          setValidationMsg(null);
          setIsValidUrl(null);
          setIsPlayingVideo(false);
          setImageError(false);
          autoDetectPlatform(text);
          toast.success('Pasted from clipboard!');
          handleAnalyze(text);
        }
      } else {
        toast.error('Clipboard access not permitted in this browser.');
      }
    } catch {
      toast.error('Could not paste from clipboard. Please paste manually.');
    }
  };

  const handleClear = () => {
    setInputUrl('');
    setMetadata(null);
    setDownloadResult(null);
    setValidationMsg(null);
    setIsValidUrl(null);
    setIsPlayingVideo(false);
    setImageError(false);
  };

  const handleAnalyze = async (urlToAnalyze?: string) => {
    const targetUrl = (urlToAnalyze || inputUrl).trim();
    if (!targetUrl) {
      toast.error('Please paste a public Instagram or video link.');
      return;
    }

    setIsAnalyzing(true);
    setValidationMsg(null);
    setMetadata(null);
    setDownloadResult(null);
    setIsPlayingVideo(false);
    setImageError(false);

    try {
      // 1. Validate syntax & platform
      const valRes = await socialApi.validateUrl(targetUrl);
      setIsValidUrl(valRes.valid);
      setValidationMsg(valRes.message);

      if (!valRes.valid) {
        toast.error(valRes.message || 'This URL is not supported.');
        setIsAnalyzing(false);
        return;
      }

      // 2. Fetch authentic metadata & real media streams
      const meta = await socialApi.analyzeUrl(targetUrl, platform);
      setMetadata(meta);
      toast.success('Media loaded successfully!');
    } catch (err: any) {
      const msg = err?.response?.data?.detail || "We couldn't process this URL. Please verify the link and try again.";
      setValidationMsg(msg);
      setIsValidUrl(false);
      toast.error(msg);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleDirectDownload = async (option: SocialMediaOption) => {
    if (!metadata) return;

    setActiveDownloadingId(option.id);
    try {
      const res = await socialApi.downloadMedia(metadata.id, option.id);
      setDownloadResult({
        download_url: res.download_url,
        filename: res.filename,
        file_size: res.file_size,
        expires_at: res.expires_at,
      });

      toast.success(`Download ready: ${res.filename}`);
      fetchHistory();

      // Trigger reliable browser download
      await downloadFile(res.download_url, res.filename);
    } catch (err: any) {
      const msg = err?.response?.data?.detail || 'Download failed. Please try again.';
      toast.error(msg);
    } finally {
      setActiveDownloadingId(null);
    }
  };

  const handleCopyCaption = () => {
    if (!metadata?.title) return;
    navigator.clipboard.writeText(metadata.title);
    setCopiedCaption(true);
    toast.success('Caption copied to clipboard!');
    setTimeout(() => setCopiedCaption(false), 2000);
  };


  return (
    <div className="min-h-screen text-slate-900 pt-20 pb-16 px-4 sm:px-6 relative overflow-hidden">
      {/* Dynamic Background Glows */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-purple-500/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-1/3 right-1/4 w-96 h-96 bg-pink-500/5 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-4xl mx-auto relative z-10">
        {/* Navigation back */}
        <div className="flex items-center justify-between mb-8">
          <BackToToolsButton
            defaultCategory="video"
          />

          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 shadow-2xs">
            <Shield className="w-3.5 h-3.5 text-emerald-600" />
            100% Free • Safe & Fast
          </div>
        </div>

        {/* Hero Header */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center p-3 rounded-2xl bg-gradient-to-tr from-pink-500 via-purple-600 to-indigo-600 text-white shadow-xl shadow-purple-500/20 mb-4">
            <Share2 className="w-8 h-8" />
          </div>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight mb-3 text-slate-900">
            {presetToolName}
          </h1>
          <p className="text-slate-600 text-sm sm:text-base max-w-xl mx-auto leading-relaxed font-medium">
            Download public Instagram Reels, Videos, Photos & Audio in full HD. Fast, authentic, and high quality.
          </p>
        </div>

        {/* Downloader Main Card */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xl mb-10">
          {/* Step 1: Platform Selection Tabs */}
          <div className="flex items-center justify-center gap-2 mb-8 p-1.5 bg-slate-100 rounded-2xl border border-slate-200 max-w-xl mx-auto shadow-inner">
            {[
              { id: 'instagram', name: 'Instagram', icon: <Instagram className="w-4 h-4" /> },
              { id: 'video_url', name: 'Public Video URL', icon: <Video className="w-4 h-4" /> },
              { id: 'public_media', name: 'All Downloader', icon: <Globe className="w-4 h-4" /> },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPlatform(p.id)}
                className={`flex-1 py-2.5 px-3 sm:px-4 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-2 whitespace-nowrap ${
                  platform === p.id
                    ? 'bg-gradient-to-r from-pink-600 via-purple-600 to-indigo-600 text-white shadow-lg shadow-purple-600/25 border border-purple-400/30'
                    : 'text-slate-600 hover:text-slate-950 hover:bg-white/70 border border-transparent'
                }`}
              >
                <span className="flex-shrink-0">{p.icon}</span>
                <span className="whitespace-nowrap">{p.name}</span>
              </button>
            ))}
          </div>

          {/* Step 2: URL Input Bar with Paste & Download Buttons */}
          <div className="relative mb-6">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center bg-slate-50 rounded-2xl border-2 border-slate-300 focus-within:border-purple-600 focus-within:ring-4 focus-within:ring-purple-500/15 transition-all p-1.5 sm:p-2 shadow-xs">
              {/* Input field with icon */}
              <div className="flex items-center flex-1 min-w-0 px-3 py-2 sm:py-1">
                <Link2 className="w-5 h-5 text-purple-600 mr-3 flex-shrink-0" />
                <input
                  type="url"
                  value={inputUrl}
                  onChange={handleUrlChange}
                  placeholder={
                    platform === 'instagram'
                      ? "Paste Instagram Reel or Post link here..."
                      : "Paste video or public media link here..."
                  }
                  className="w-full bg-transparent text-slate-900 placeholder-slate-400 text-sm sm:text-base focus:outline-none min-w-0 font-medium"
                  onKeyDown={(e) => e.key === 'Enter' && handleAnalyze()}
                />
                {inputUrl && (
                  <button
                    type="button"
                    onClick={handleClear}
                    title="Clear input"
                    className="p-1.5 ml-1 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-200 transition-colors flex-shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 mt-2 sm:mt-0 px-2 sm:px-0 flex-shrink-0">
                <button
                  type="button"
                  onClick={handlePasteClipboard}
                  title="Paste from clipboard"
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-200/80 hover:bg-slate-300 text-slate-800 hover:text-slate-950 text-xs sm:text-sm font-semibold border border-slate-300 transition-all flex-shrink-0 shadow-2xs"
                >
                  <Clipboard className="w-3.5 h-3.5 text-purple-600" />
                  <span>Paste</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleAnalyze()}
                  disabled={isAnalyzing || !inputUrl.trim()}
                  className="flex-1 sm:flex-initial px-6 py-2.5 rounded-xl bg-gradient-to-r from-pink-600 via-purple-600 to-indigo-600 hover:from-pink-500 hover:to-indigo-500 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-purple-600/30 hover:shadow-purple-600/50 hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 flex-shrink-0"
                >
                  {isAnalyzing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Fetching...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      <span>Download</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Validation Feedback */}
            {validationMsg && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className={`mt-3 text-xs sm:text-sm flex items-center gap-2 font-medium px-2 ${
                  isValidUrl ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {isValidUrl ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                {validationMsg}
              </motion.div>
            )}
          </div>

          {/* Quick Features Row */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-4 text-xs pt-1 pb-1">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-100 text-slate-700 font-semibold border border-slate-200/90 shadow-2xs">
              <Check className="w-3.5 h-3.5 text-emerald-600" /> Full HD 1080p MP4
            </span>
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-100 text-slate-700 font-semibold border border-slate-200/90 shadow-2xs">
              <Check className="w-3.5 h-3.5 text-purple-600" /> Audio MP3 Extraction
            </span>
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-100 text-slate-700 font-semibold border border-slate-200/90 shadow-2xs">
              <Check className="w-3.5 h-3.5 text-blue-600" /> No Watermark / Original
            </span>
          </div>

          {/* Step 3: Analyzed Media Card & Direct Download Buttons */}
          <AnimatePresence>
            {metadata && (
              <motion.div
                initial={{ opacity: 0, scale: 0.98, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98 }}
                className="mt-8 pt-8 border-t border-slate-200"
              >
                <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-xl flex flex-col md:flex-row gap-6 sm:gap-8 items-start">
                  <SocialMediaPreviewCard
                    metadata={metadata}
                    isPlayingVideo={isPlayingVideo}
                    setIsPlayingVideo={setIsPlayingVideo}
                    imageError={imageError}
                    setImageError={setImageError}
                  />

                  <SocialDownloadOptions
                    metadata={metadata}
                    activeDownloadingId={activeDownloadingId}
                    downloadResult={downloadResult}
                    copiedCaption={copiedCaption}
                    onCopyCaption={handleCopyCaption}
                    onDirectDownload={handleDirectDownload}
                    onClear={handleClear}
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Download History Section */}
        <SocialDownloadHistory history={history} />

        {/* 3-Step How It Works Guide & Important Notice */}
        <SocialHowItWorks />
      </div>
    </div>
  );
};


export default SocialMediaToolPage;
