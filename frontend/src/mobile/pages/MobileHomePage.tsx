// DocuFlow AI — Mobile Home Dashboard
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Search, ChevronRight, Sparkles, FileText, Image, Music,
  Video, Bot, Layers, ScanLine, FileArchive,
  FileSearch, Mic, ArrowRight, Zap
} from 'lucide-react';
import { MobileLayout } from '../components/MobileLayout';
import { useAuthStore } from '@/store/authStore';

const quickTools = [
  { icon: <FileText className="w-6 h-6" />, label: 'PDF Tools', color: '#ef4444', bg: '#fef2f2', path: '/tools?category=pdf' },
  { icon: <Image className="w-6 h-6" />, label: 'Image Tools', color: '#a855f7', bg: '#faf5ff', path: '/tools?category=image' },
  { icon: <FileSearch className="w-6 h-6" />, label: 'Document Tools', color: '#3b82f6', bg: '#eff6ff', path: '/tools?category=document' },
  { icon: <Music className="w-6 h-6" />, label: 'Audio Tools', color: '#f59e0b', bg: '#fffbeb', path: '/tools?category=audio' },
  { icon: <Video className="w-6 h-6" />, label: 'Video Tools', color: '#ec4899', bg: '#fdf2f8', path: '/tools?category=video' },
  { icon: <Bot className="w-6 h-6" />, label: 'AI Tools', color: '#6366f1', bg: '#eef2ff', path: '/tools?category=ai' },
  { icon: <FileArchive className="w-6 h-6" />, label: 'Compress', color: '#14b8a6', bg: '#f0fdfa', path: '/tools/pdf/compress' },
  { icon: <Layers className="w-6 h-6" />, label: 'Merge PDF', color: '#f97316', bg: '#fff7ed', path: '/tools/pdf/merge' },
  { icon: <ScanLine className="w-6 h-6" />, label: 'Scan to PDF', color: '#06b6d4', bg: '#ecfeff', path: '/tools/pdf/scan' },
];

const recentTools = [
  { icon: <FileText className="w-5 h-5" />, label: 'PDF to Word', color: '#ef4444', path: '/tools/pdf/to-word' },
  { icon: <Bot className="w-5 h-5" />, label: 'AI Summary', color: '#6366f1', path: '/tools/ai/summarize' },
  { icon: <Image className="w-5 h-5" />, label: 'Image Compress', color: '#a855f7', path: '/tools/image/compress' },
  { icon: <Mic className="w-5 h-5" />, label: 'Transcribe', color: '#f59e0b', path: '/tools/transcribe' },
];

const MobileHomePage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [searchQuery, setSearchQuery] = useState('');

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/tools?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  return (
    <MobileLayout>
      <div className="mobile-home">
        {/* Greeting */}
        <motion.div
          className="mobile-home-greeting"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <p className="mobile-greeting-hello">
            Hello, <span className="font-bold">{user?.full_name || user?.username || 'there'}</span> 👋
          </p>
        </motion.div>

        {/* Search Bar */}
        <motion.form
          className="mobile-search-bar"
          onSubmit={handleSearch}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
        >
          <Search className="mobile-search-icon" />
          <input
            type="text"
            placeholder="Search tools, files or ask AI..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="mobile-search-input"
          />
        </motion.form>

        {/* AI Banner */}
        <motion.div
          className="mobile-ai-banner"
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          onClick={() => navigate('/tools?category=ai')}
        >
          <div className="mobile-ai-banner-content">
            <div className="mobile-ai-banner-text">
              <h2 className="mobile-ai-banner-title">
                AI Powered<br />Document Tools
              </h2>
              <p className="mobile-ai-banner-desc">
                Convert, edit, compress and understand your files with AI.
              </p>
              <button className="mobile-ai-banner-btn">
                Explore AI
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
            <div className="mobile-ai-banner-illustration">
              <div className="mobile-ai-bot-circle">
                <Sparkles className="w-10 h-10 text-white" />
              </div>
              <div className="mobile-ai-orbit-1" />
              <div className="mobile-ai-orbit-2" />
            </div>
          </div>
        </motion.div>

        {/* Recent Tools */}
        <motion.div
          className="mobile-section"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.3 }}
        >
          <div className="mobile-section-header">
            <h3 className="mobile-section-title">Recent</h3>
          </div>
          <div className="mobile-recent-tools-row">
            {recentTools.map((tool) => (
              <button
                key={tool.label}
                className="mobile-recent-tool-chip"
                onClick={() => navigate(tool.path)}
              >
                <span style={{ color: tool.color }}>{tool.icon}</span>
                <span className="mobile-recent-tool-label">{tool.label}</span>
              </button>
            ))}
          </div>
        </motion.div>

        {/* Quick Tools Grid */}
        <motion.div
          className="mobile-section"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.4 }}
        >
          <div className="mobile-section-header">
            <h3 className="mobile-section-title">Quick Tools</h3>
            <button className="mobile-section-see-all" onClick={() => navigate('/tools')}>
              See All <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="mobile-tools-grid">
            {quickTools.map((tool, i) => (
              <motion.button
                key={tool.label}
                className="mobile-tool-card"
                onClick={() => navigate(tool.path)}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: 0.4 + i * 0.05 }}
                whileTap={{ scale: 0.95 }}
              >
                <div className="mobile-tool-icon-wrap" style={{ background: tool.bg, color: tool.color }}>
                  {tool.icon}
                </div>
                <span className="mobile-tool-label">{tool.label}</span>
              </motion.button>
            ))}
          </div>
        </motion.div>

        {/* Pro Banner */}
        <motion.div
          className="mobile-pro-banner"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.6 }}
          onClick={() => navigate('/m/subscription')}
        >
          <div className="mobile-pro-banner-icon">
            <Zap className="w-6 h-6 text-amber-500" fill="currentColor" />
          </div>
          <div className="mobile-pro-banner-text">
            <p className="mobile-pro-banner-title">Upgrade to Pro</p>
            <p className="mobile-pro-banner-desc">Unlock AI tools, faster processing & more storage</p>
          </div>
          <ChevronRight className="w-5 h-5 text-amber-600 flex-shrink-0" />
        </motion.div>
      </div>
    </MobileLayout>
  );
};

export default MobileHomePage;
