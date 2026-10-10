import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Sparkles } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';

const fileIcons = [
  { label: 'PDF', color: '#ef4444', bg: '#fef2f2', letter: 'PDF' },
  { label: 'DOC', color: '#3b82f6', bg: '#eff6ff', letter: 'W' },
  { label: 'XLS', color: '#22c55e', bg: '#f0fdf4', letter: 'X' },
  { label: 'PPT', color: '#f97316', bg: '#fff7ed', letter: 'P' },
  { label: 'IMG', color: '#a855f7', bg: '#faf5ff', letter: '🖼' },
];

const MobileSplashScreen: React.FC = () => {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuthStore();

  const handleGetStarted = () => {
    if (isAuthenticated) navigate('/m');
    else navigate('/register');
  };

  return (
    <div className="mobile-splash-screen">
      {/* Background Glow Effects */}
      <div className="mobile-splash-glow-1" />
      <div className="mobile-splash-glow-2" />

      {/* Logo */}
      <motion.div
        className="mobile-splash-logo"
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.2 }}
      >
        <div className="mobile-splash-logo-icon">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
          </svg>
        </div>
      </motion.div>

      {/* File Icons Illustration */}
      <motion.div
        className="mobile-splash-illustration"
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.8, delay: 0.4 }}
      >
        <div className="mobile-splash-files-ring">
          {fileIcons.map((f, i) => (
            <motion.div
              key={f.label}
              className="mobile-splash-file-icon"
              style={{ background: f.bg, color: f.color, animationDelay: `${i * 0.3}s` }}
              initial={{ opacity: 0, scale: 0 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.6 + i * 0.12 }}
            >
              <span className="mobile-splash-file-letter">{f.letter}</span>
              <span className="mobile-splash-file-label">{f.label}</span>
            </motion.div>
          ))}
          {/* AI Sparkle in Center */}
          <motion.div
            className="mobile-splash-ai-sparkle"
            animate={{ rotate: [0, 360] }}
            transition={{ duration: 8, repeat: Infinity, ease: 'linear' }}
          >
            <Sparkles className="w-8 h-8 text-violet-500" />
          </motion.div>
        </div>
      </motion.div>

      {/* Title */}
      <motion.div
        className="mobile-splash-text-section"
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.9 }}
      >
        <h1 className="mobile-splash-title">
          DocuFlow<span className="gradient-text">AI</span>
        </h1>
        <p className="mobile-splash-tagline">
          Convert &bull; Edit &bull; Cut &bull; Compress<br />
          Understand
        </p>
        <p className="mobile-splash-subtitle">
          All Your Files.<br />
          One Intelligent Workspace.
        </p>
      </motion.div>

      {/* Buttons */}
      <motion.div
        className="mobile-splash-buttons"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 1.2 }}
      >
        <button className="mobile-splash-btn-primary" onClick={handleGetStarted}>
          Get Started
          <ArrowRight className="w-5 h-5" />
        </button>
        <button className="mobile-splash-btn-secondary" onClick={() => navigate('/login')}>
          Sign In
        </button>
      </motion.div>
    </div>
  );
};

export default MobileSplashScreen;
