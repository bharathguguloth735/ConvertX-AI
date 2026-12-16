// ConvertXAI — Modern Social Media & Instagram Downloader Page
import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
  Share2, Shield, Download, CheckCircle2,
  AlertCircle, RefreshCw, Clipboard, X,
  Check, Instagram, Video, Globe, Link2
} from 'lucide-react';
import { socialApi } from '@/api/socialApi';
import { downloadFile, getOpenUrlWithToken } from '@/utils/downloadHelper';
import {
  SocialMediaMetadata,
  SocialMediaDownloadRecord,
  SocialMediaOption,
} from '@/types';
import { BackToToolsButton } from '@/components/BackToToolsButton';
import { GuestModeBanner } from './common/GuestModeBanner';
import { SocialMediaPreviewCard } from './social/SocialMediaPreviewCard';
import { SocialDownloadOptions } from './social/SocialDownloadOptions';
import { SocialDownloadHistory } from './social/SocialDownloadHistory';
import { SocialHowItWorks } from './social/SocialHowItWorks';
import { useMaintenanceStore } from '@/store/maintenanceStore';
import { ToolMaintenanceNotice } from '@/components/ToolMaintenanceNotice';
import { SeoHead } from '@/components/SeoHead';
import { SubscriptionRequiredModal } from '@/components/SubscriptionDownloadGate';
import { useToolSubscriptionGate } from '@/hooks/useToolSubscriptionGate';
import { useToolKeyboardAndPaste } from '@/hooks/useToolKeyboardAndPaste';


interface SocialMediaToolPageProps {
  presetPlatform?: string;
  presetToolName?: string;
}

const KNOWN_BARE_SOCIAL_HOSTS = [
  'instagram.com',
  'www.instagram.com',
  'instagr.am',
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'tiktok.com',
  'www.tiktok.com',
  'twitter.com',
  'www.twitter.com',
  'x.com',
  'www.x.com',
  'facebook.com',
  'www.facebook.com',
  'fb.watch',
  'vimeo.com',
  'reddit.com',
  'www.reddit.com',
];

export function extractClipboardUrl(rawText: string): string {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return '';

  const httpMatch = trimmed.match(/https?:\/\/[^\s<>"']+/i);
  if (httpMatch) {
    return httpMatch[0].replace(/[.,);\]>]+$/, '');
  }

  for (const token of trimmed.split(/\s+/)) {
    const cleaned = token.replace(/[.,);\]>]+$/, '');
    const lowered = cleaned.toLowerCase();
    if (KNOWN_BARE_SOCIAL_HOSTS.some((host) => lowered === host || lowered.startsWith(`${host}/`))) {
      return `https://${cleaned}`;
    }
  }

  return trimmed;
}

export function resolvePlatformForUrl(url: string, fallbackPlatform = 'instagram'): string {
  const clean = url.trim().toLowerCase();
  if (!clean) return fallbackPlatform;

  if (clean.includes('instagram.com') || clean.includes('instagr.am')) {
    return 'instagram';
  }
  if (
    clean.includes('youtube.com') ||
    clean.includes('youtu.be') ||
    clean.includes('tiktok.com') ||
    clean.includes('twitter.com') ||
    clean.includes('x.com') ||
    clean.includes('facebook.com') ||
    clean.includes('fb.watch') ||
    clean.includes('reddit.com') ||
    clean.includes('vimeo.com') ||
    clean.includes('pinterest.com') ||
    clean.includes('dailymotion.com')
  ) {
    return 'video_url';
  }
  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    return 'public_media';
  }
  return fallbackPlatform;
}

export const SocialMediaToolPage: React.FC<SocialMediaToolPageProps> = ({
  presetPlatform = 'instagram',
  presetToolName = 'Instagram Media Downloader',
}) => {
  const gate = useToolSubscriptionGate('social-media-downloader', 'Social Media Downloader');
  const [showUpgradeModal, setShowUpgradeModal] = useState<boolean>(false);
  const [searchParams] = useSearchParams();
  const initialUrl = searchParams.get('url') || '';
  const urlInputRef = useRef<HTMLInputElement | null>(null);

  const [platform, setPlatform] = useState<string>(() =>
    initialUrl ? resolvePlatformForUrl(extractClipboardUrl(initialUrl), presetPlatform) : presetPlatform
  );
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
      const normalized = extractClipboardUrl(initialUrl);
      const detected = resolvePlatformForUrl(normalized, presetPlatform);
      setInputUrl(normalized);
      setPlatform(detected);
      handleAnalyze(normalized, detected);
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

  const handleUrlChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    toast.dismiss('social-paste-feedback');
    setInputUrl(val);
    setMetadata(null);
    setDownloadResult(null);
    setValidationMsg(null);
    setIsValidUrl(null);
    setIsPlayingVideo(false);
    setImageError(false);
    setPlatform(resolvePlatformForUrl(val, platform));
  };

  const handlePasteClipboard = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const rawText = await navigator.clipboard.readText();
        const extracted = extractClipboardUrl(rawText);
        if (!extracted) {
          toast.error('Clipboard is empty. Please copy a video or post link first.', {
            id: 'social-paste-feedback',
            duration: 3000,
          });
          return;
        }

        toast.dismiss('social-paste-feedback');
        const detectedPlatform = resolvePlatformForUrl(extracted, platform);
        setInputUrl(extracted);
        setMetadata(null);
        setDownloadResult(null);
        setValidationMsg(null);
        setIsValidUrl(null);
        setIsPlayingVideo(false);
        setImageError(false);
        setPlatform(detectedPlatform);
        await handleAnalyze(extracted, detectedPlatform);
      } else {
        urlInputRef.current?.focus();
        toast.error('Clipboard access not permitted — click the box and press Ctrl+V.', {
          id: 'social-paste-feedback',
          duration: 3000,
        });
      }
    } catch {
      urlInputRef.current?.focus();
      toast.error('Could not paste from clipboard. Please paste manually.', {
        id: 'social-paste-feedback',
        duration: 3000,
      });
    }
  };

  const handleClear = () => {
    toast.dismiss('social-paste-feedback');
    setInputUrl('');
    setMetadata(null);
    setDownloadResult(null);
    setValidationMsg(null);
    setIsValidUrl(null);
    setIsPlayingVideo(false);
    setImageError(false);
  };

  const handleAnalyze = async (urlToAnalyze?: string, platformOverride?: string) => {
    const targetUrl = extractClipboardUrl(urlToAnalyze ?? inputUrl);
    if (!targetUrl) {
      toast.error('Please paste a public Instagram or video link.', {
        id: 'social-paste-feedback',
        duration: 2200,
      });
      return;
    }

    toast.dismiss('social-paste-feedback');
    const effectivePlatform = platformOverride || resolvePlatformForUrl(targetUrl, platform);
    if (effectivePlatform !== platform) {
      setPlatform(effectivePlatform);
    }
    if (targetUrl !== inputUrl) {
      setInputUrl(targetUrl);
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
        toast.error(valRes.message || 'This URL is not supported.', {
          id: 'social-paste-feedback',
          duration: 2500,
        });
        setIsAnalyzing(false);
        return;
      }

      // 2. Fetch authentic metadata & real media streams using resolved platform (never stale state)
      const meta = await socialApi.analyzeUrl(targetUrl, effectivePlatform);
      setMetadata(meta);
    } catch (err: any) {
      const msg = err?.response?.data?.detail || "We couldn't process this URL. Please verify the link and try again.";
      setValidationMsg(msg);
      setIsValidUrl(false);
      toast.error(msg, {
        id: 'social-paste-feedback',
        duration: 2500,
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleDirectDownload = async (option: SocialMediaOption) => {
    if (!metadata) return;
    if (gate.isSubscriptionLocked) {
      setShowUpgradeModal(true);
      return;
    }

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

  useToolKeyboardAndPaste({
    onPasteText: (rawPastedText) => {
      const extracted = extractClipboardUrl(rawPastedText);
      const detectedPlatform = resolvePlatformForUrl(extracted, platform);
      setInputUrl(extracted);
      setMetadata(null);
      setDownloadResult(null);
      setValidationMsg(null);
      setIsValidUrl(null);
      setIsPlayingVideo(false);
      setImageError(false);
      setPlatform(detectedPlatform);
      handleAnalyze(extracted, detectedPlatform);
    },
    onSubmit: () => handleAnalyze(),
    canSubmit: Boolean(inputUrl.trim() && !isAnalyzing && !showUpgradeModal),
    onEscape: () => handleClear(),
    canEscape: Boolean(inputUrl),
    disabled: showUpgradeModal,
  });


  const { isToolInMaintenance, getToolMaintenanceInfo } = useMaintenanceStore();

  if (isToolInMaintenance('social-downloader')) {
    const info = getToolMaintenanceInfo('social-downloader');
    return (
      <div className="pt-[66px] sm:pt-[72px] pb-4 sm:pb-6 px-4 relative z-10">
        <ToolMaintenanceNotice
          toolName={presetToolName}
          reason={info.reason}
          eta={info.eta}
        />
      </div>
    );
  }

  return (
    <div className="text-slate-900 dark:text-slate-100 pt-[66px] sm:pt-[72px] pb-3 sm:pb-6 px-3 sm:px-6 relative overflow-x-clip">
      <SeoHead
        title={presetToolName || 'Social Video Downloader'}
        description="Free online social media downloader for YouTube, Instagram, Twitter, and TikTok. Download full HD videos and audio MP3."
      />
      {/* Dynamic Background Glows */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-brand-500/[0.02] dark:bg-brand-500/[0.035] rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-1/3 right-1/4 w-96 h-96 bg-brand-500/[0.015] dark:bg-brand-500/[0.025] rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-5xl mx-auto relative z-10">
        {/* Navigation back */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <BackToToolsButton
            defaultCategory="video"
          />

          <div className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 shadow-2xs whitespace-nowrap">
            <Shield className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            100% Free • Safe & Fast
          </div>
        </div>

        {/* Hero Header */}
        <div className="text-center mb-4 sm:mb-5">
          <div className="inline-flex items-center justify-center p-2.5 sm:p-3 rounded-2xl bg-brand-600 text-white shadow-xl shadow-brand-600/20 mb-2.5 sm:mb-3">
            <Share2 className="w-6 h-6 sm:w-8 sm:h-8" />
          </div>
          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-tight mb-1.5 sm:mb-2 text-slate-900 dark:text-white px-1">
            {presetToolName}
          </h1>
          <p className="text-slate-600 dark:text-slate-300 text-xs sm:text-sm md:text-[13.5px] lg:text-base max-w-sm sm:max-w-5xl mx-auto leading-relaxed font-medium px-2 [text-wrap:balance] md:whitespace-nowrap">
            Download public Instagram Reels, Videos, Photos & Audio in full HD. Fast, authentic, and high quality.
          </p>
        </div>

        <GuestModeBanner className="mb-4" />

        {/* Downloader Main Card */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-xl mb-4">
          {/* Step 1: Platform Selection Tabs */}
          <div className="grid grid-cols-3 gap-1 sm:gap-2 mb-4 sm:mb-5 p-1 sm:p-1.5 bg-slate-100 dark:bg-slate-800 rounded-xl sm:rounded-2xl border border-slate-200 dark:border-slate-700 max-w-xl mx-auto shadow-inner">
            {[
              { id: 'instagram', label: 'Instagram', shortLabel: 'Instagram', icon: <Instagram className="w-4 h-4 shrink-0" /> },
              { id: 'video_url', label: 'Public Video URL', shortLabel: 'Video URL', icon: <Video className="w-4 h-4 shrink-0" /> },
              { id: 'public_media', label: 'All Downloader', shortLabel: 'All Media', icon: <Globe className="w-4 h-4 shrink-0" /> },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPlatform(p.id)}
                className={`w-full min-w-0 py-2 sm:py-2.5 px-1.5 sm:px-4 rounded-lg sm:rounded-xl text-[11px] sm:text-sm font-semibold transition-all flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 select-none cursor-pointer ${
                  platform === p.id
                    ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-sm border border-slate-200/90 dark:border-slate-700 font-bold'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-900/40 border border-transparent'
                }`}
              >
                {p.icon}
                <span className="hidden sm:inline whitespace-nowrap truncate">{p.label}</span>
                <span aria-hidden="true" className="sm:hidden whitespace-nowrap leading-none">{p.shortLabel}</span>
              </button>
            ))}
          </div>

          {/* Step 2: URL Input Bar with Paste & Download Buttons */}
          <div className="relative mb-3.5 sm:mb-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center bg-slate-50 dark:bg-slate-800/80 rounded-2xl border-2 border-slate-200 dark:border-slate-700 focus-within:border-brand-600 focus-within:ring-4 focus-within:ring-brand-500/15 transition-all p-1.5 sm:p-2 shadow-xs">
              {/* Input field with icon */}
              <div className="flex items-center flex-1 min-w-0 px-2 sm:px-3 py-1.5 sm:py-1">
                <Link2 className="w-4 h-4 sm:w-5 sm:h-5 text-brand-600 mr-2 sm:mr-3 flex-shrink-0" />
                <input
                  ref={urlInputRef}
                  type="url"
                  value={inputUrl}
                  onChange={handleUrlChange}
                  onPaste={(e) => {
                    const text = e.clipboardData?.getData('text/plain');
                    if (text) {
                      const extracted = extractClipboardUrl(text);
                      if (extracted !== text) {
                        e.preventDefault();
                        const detected = resolvePlatformForUrl(extracted, platform);
                        setInputUrl(extracted);
                        setMetadata(null);
                        setDownloadResult(null);
                        setValidationMsg(null);
                        setIsValidUrl(null);
                        setIsPlayingVideo(false);
                        setImageError(false);
                        setPlatform(detected);
                      }
                    }
                  }}
                  placeholder={
                    platform === 'instagram'
                      ? "Paste Instagram Reel or Post link..."
                      : "Paste video or public media link..."
                  }
                  className="w-full bg-transparent text-slate-900 dark:text-white placeholder-slate-400 text-[13px] sm:text-base focus:outline-none min-w-0 font-medium"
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
              <div className="flex items-center gap-2 mt-1.5 sm:mt-0 px-1 sm:px-0 flex-shrink-0">
                <button
                  type="button"
                  onClick={handlePasteClipboard}
                  title="Paste from clipboard"
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 hover:text-slate-950 text-xs sm:text-sm font-semibold border border-slate-300 transition-all flex-shrink-0 shadow-2xs cursor-pointer"
                >
                  <Clipboard className="w-3.5 h-3.5 text-brand-600" />
                  <span>Paste</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleAnalyze()}
                  disabled={isAnalyzing || !inputUrl.trim()}
                  className="flex-1 sm:flex-initial px-4 sm:px-6 py-2 sm:py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-md shadow-brand-600/25 hover:shadow-brand-600/35 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0 cursor-pointer"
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
                className={`mt-2.5 text-xs sm:text-sm flex items-center gap-2 font-medium px-2 ${
                  isValidUrl ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {isValidUrl ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                {validationMsg}
              </motion.div>
            )}
          </div>

          {/* Quick Features Row */}
          <div className="flex flex-nowrap sm:flex-wrap items-center justify-center gap-1.5 sm:gap-3 text-[10px] sm:text-xs pt-0.5 pb-1">
            {[
              { short: '1080p HD', full: 'Full HD 1080p MP4', iconColor: 'text-emerald-600' },
              { short: 'MP3 Audio', full: 'Audio MP3 Extraction', iconColor: 'text-brand-600' },
              { short: 'No Watermark', full: 'No Watermark / Original', iconColor: 'text-slate-700 dark:text-slate-300' },
            ].map((feat) => (
              <span
                key={feat.full}
                className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 py-1 sm:py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold border border-slate-200/90 dark:border-slate-700 shadow-2xs whitespace-nowrap shrink-0"
              >
                <Check className={`w-3 h-3 sm:w-3.5 sm:h-3.5 ${feat.iconColor} shrink-0`} />
                <span className="hidden sm:inline">{feat.full}</span>
                <span aria-hidden="true" className="sm:hidden">{feat.short}</span>
              </span>
            ))}
          </div>

          {/* Step 3: Analyzed Media Card & Direct Download Buttons */}
          <AnimatePresence>
            {metadata && (
              <motion.div
                initial={{ opacity: 0, scale: 0.98, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98 }}
                className="mt-5 pt-5 border-t border-slate-200 dark:border-slate-800"
              >
                <div className="bg-slate-50/60 dark:bg-slate-900/50 rounded-2xl lg:rounded-3xl p-3 sm:p-5 lg:p-6 border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col lg:flex-row gap-4 sm:gap-6 lg:gap-7 items-stretch lg:items-start">
                  <SocialMediaPreviewCard
                    metadata={metadata}
                    isPlayingVideo={isPlayingVideo}
                    setIsPlayingVideo={setIsPlayingVideo}
                    imageError={imageError}
                    setImageError={setImageError}
                    fallbackVideoUrl={
                      downloadResult?.filename?.toLowerCase().endsWith('.mp4')
                        ? getOpenUrlWithToken(downloadResult.download_url, downloadResult.filename)
                        : null
                    }
                  />

                  <SocialDownloadOptions
                    metadata={metadata}
                    activeDownloadingId={activeDownloadingId}
                    downloadResult={downloadResult}
                    copiedCaption={copiedCaption}
                    onCopyCaption={handleCopyCaption}
                    onDirectDownload={handleDirectDownload}
                    onClear={handleClear}
                    gate={gate}
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Download History Section */}
        <SocialDownloadHistory
          history={history}
          isSubscriptionLocked={gate.isSubscriptionLocked}
          onLockedDownload={() => setShowUpgradeModal(true)}
        />

        {/* 3-Step How It Works Guide & Important Notice */}
        <SocialHowItWorks />
      </div>
      <SubscriptionRequiredModal
        isOpen={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        gate={gate}
        actionLabel="downloading social media files"
      />
    </div>
  );
};


export default SocialMediaToolPage;
