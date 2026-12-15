// ConvertXAI — Mobile Processing / Success / Error Screens
import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2, Download, Share2, RotateCw, ArrowLeft,
  FileText, AlertTriangle, WifiOff, ShieldX, FileX2, HardDrive
} from 'lucide-react';
import { MobileLayout } from '../components/MobileLayout';
import { executeSmartBack } from '@/utils/navigationTracker';

/* ─── Processing Screen ──────────────────────────────────────────────────────── */

interface ProcessingState {
  filename: string;
  steps: { label: string; done: boolean }[];
  progress: number;
  message: string;
}

export const MobileProcessingScreen: React.FC<{
  filename?: string;
  progress?: number;
  onComplete?: () => void;
}> = ({ filename = 'Document.pdf', progress: externalProgress, onComplete }) => {
  const [state, setState] = useState<ProcessingState>({
    filename,
    steps: [
      { label: 'Uploading', done: false },
      { label: 'Processing', done: false },
      { label: 'AI Analysis', done: false },
      { label: 'Finalizing', done: false },
    ],
    progress: externalProgress || 0,
    message: 'Preparing your file...',
  });

  useEffect(() => {
    if (externalProgress !== undefined) {
      setState(s => ({ ...s, progress: externalProgress }));
      return;
    }
    // Demo progress animation
    const interval = setInterval(() => {
      setState(prev => {
        const p = Math.min(prev.progress + Math.random() * 5 + 1, 100);
        const steps = prev.steps.map((s, i) => ({
          ...s,
          done: p > (i + 1) * 25,
        }));
        let message = 'Preparing your file...';
        if (p > 25) message = 'Processing your file...';
        if (p > 50) message = 'Running AI analysis...';
        if (p > 75) message = 'Finalizing output...';
        if (p >= 100) {
          clearInterval(interval);
          message = 'Almost done!';
          if (onComplete) setTimeout(onComplete, 500);
        }
        return { ...prev, progress: p, steps, message };
      });
    }, 200);
    return () => clearInterval(interval);
  }, [externalProgress, onComplete]);

  return (
    <div className="mobile-processing-screen">
      {/* Animated Progress Circle */}
      <motion.div
        className="mobile-progress-circle-wrap"
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.5 }}
      >
        <svg className="mobile-progress-circle" viewBox="0 0 120 120">
          <circle cx="60" cy="60" r="52" className="mobile-progress-bg" />
          <motion.circle
            cx="60" cy="60" r="52"
            className="mobile-progress-fill"
            strokeDasharray={2 * Math.PI * 52}
            strokeDashoffset={2 * Math.PI * 52 * (1 - state.progress / 100)}
            initial={{ strokeDashoffset: 2 * Math.PI * 52 }}
          />
        </svg>
        <div className="mobile-progress-text">
          <span className="mobile-progress-percent">{Math.round(state.progress)}%</span>
        </div>
      </motion.div>

      <p className="mobile-processing-message">{state.message}</p>
      <p className="mobile-processing-filename">{state.filename}</p>

      {/* Steps */}
      <div className="mobile-processing-steps">
        {state.steps.map((step, i) => (
          <div key={step.label} className={`mobile-processing-step ${step.done ? 'done' : ''}`}>
            <div className={`mobile-processing-step-dot ${step.done ? 'done' : i === state.steps.findIndex(s => !s.done) ? 'active' : ''}`}>
              {step.done && <CheckCircle2 className="w-4 h-4" />}
            </div>
            <span>{step.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ─── Success Screen ─────────────────────────────────────────────────────────── */

export const MobileSuccessScreen: React.FC<{
  originalFile?: string;
  outputFile?: string;
  downloadUrl?: string;
}> = ({
  originalFile = 'Uploaded document',
  outputFile = 'Converted document',
  downloadUrl,
}) => {
    const navigate = useNavigate();

    return (
      <MobileLayout title="Complete" showBack hideNav>
        <div className="mobile-success-screen">
          <motion.div
            className="mobile-success-checkmark"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 300, damping: 15 }}
          >
            <CheckCircle2 className="w-16 h-16 text-emerald-500" />
          </motion.div>

          <motion.h2
            className="mobile-success-title"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            Conversion Complete!
          </motion.h2>

          <motion.div
            className="mobile-success-files"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
          >
            <div className="mobile-success-file-row">
              <span className="mobile-success-file-label">Original:</span>
              <span className="mobile-success-file-name">{originalFile}</span>
            </div>
            <div className="mobile-success-file-row">
              <span className="mobile-success-file-label">Output:</span>
              <span className="mobile-success-file-name output">{outputFile}</span>
            </div>
          </motion.div>

          <motion.div
            className="mobile-success-actions"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
          >
            <button className="mobile-success-btn primary" onClick={() => downloadUrl && window.open(downloadUrl, '_blank')}>
              <Download className="w-5 h-5" /> Download
            </button>
            <button className="mobile-success-btn">
              <FileText className="w-5 h-5" /> Open File
            </button>
            <button className="mobile-success-btn">
              <Share2 className="w-5 h-5" /> Share
            </button>
            <button className="mobile-success-btn" onClick={() => executeSmartBack(navigate, { fallbackUrl: '/m/convert' })}>
              <RotateCw className="w-5 h-5" /> Process Again
            </button>
          </motion.div>
        </div>
      </MobileLayout>
    );
  };

/* ─── Error Screen ───────────────────────────────────────────────────────────── */

type ErrorType = 'invalid_file' | 'file_too_large' | 'unsupported_format' | 'processing_failed' | 'network_error' | 'ai_unavailable';

const errorConfig: Record<ErrorType, { icon: React.ReactNode; title: string; desc: string }> = {
  invalid_file: { icon: <FileX2 className="w-12 h-12 text-red-400" />, title: 'Invalid File', desc: 'The file you selected appears to be corrupted or empty.' },
  file_too_large: { icon: <HardDrive className="w-12 h-12 text-amber-400" />, title: 'File Too Large', desc: 'This file exceeds the maximum allowed size for your plan.' },
  unsupported_format: { icon: <FileX2 className="w-12 h-12 text-orange-400" />, title: 'Unsupported Format', desc: 'This file format is not supported for this operation.' },
  processing_failed: { icon: <AlertTriangle className="w-12 h-12 text-red-400" />, title: 'Processing Failed', desc: 'Something went wrong while processing your file. Please try again.' },
  network_error: { icon: <WifiOff className="w-12 h-12 text-slate-400" />, title: 'Network Error', desc: 'Unable to connect to the server. Please check your internet connection.' },
  ai_unavailable: { icon: <ShieldX className="w-12 h-12 text-violet-400" />, title: 'AI Service Unavailable', desc: 'The AI service is temporarily unavailable. Please try again later.' },
};

export const MobileErrorScreen: React.FC<{
  type?: ErrorType;
  message?: string;
  onRetry?: () => void;
}> = ({ type = 'processing_failed', message, onRetry }) => {
  const navigate = useNavigate();
  const config = errorConfig[type];

  return (
    <MobileLayout title="Error" showBack hideNav>
      <div className="mobile-error-screen">
        <motion.div
          className="mobile-error-icon"
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 200 }}
        >
          {config.icon}
        </motion.div>
        <h2 className="mobile-error-title">{config.title}</h2>
        <p className="mobile-error-desc">{message || config.desc}</p>
        <div className="mobile-error-actions">
          {onRetry && (
            <button className="mobile-error-btn primary" onClick={onRetry}>
              <RotateCw className="w-5 h-5" /> Retry
            </button>
          )}
          <button className="mobile-error-btn" onClick={() => executeSmartBack(navigate, { fallbackUrl: '/m/convert' })}>
            <ArrowLeft className="w-5 h-5" /> Go Back
          </button>
        </div>
      </div>
    </MobileLayout>
  );
};
