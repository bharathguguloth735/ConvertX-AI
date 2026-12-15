import React, { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  Search, FileText, Image, Music, Video, Bot,
  FileArchive, Layers, Scissors, Shield, Languages,
  Receipt, FileCheck, ArrowRightLeft, Crop, RefreshCw,
  Mic, Volume2, Film, ChevronRight, X
} from 'lucide-react';
import { MobileLayout } from '../components/MobileLayout';

interface ToolItem {
  id: string;
  name: string;
  desc: string;
  category: 'pdf' | 'image' | 'audio' | 'video' | 'ai';
  icon: React.ReactNode;
  color: string;
  bg: string;
  path: string;
  isPopular?: boolean;
}

const allToolsData: ToolItem[] = [
  // PDF Tools
  {
    id: 'pdf-to-word',
    name: 'PDF to Word',
    desc: 'Convert PDF documents to editable DOCX format',
    category: 'pdf',
    icon: <FileText className="w-5 h-5" />,
    color: '#ef4444',
    bg: '#fef2f2',
    path: '/m/convert',
    isPopular: true,
  },
  {
    id: 'word-to-pdf',
    name: 'Word to PDF',
    desc: 'Convert DOC/DOCX files into universal PDF format',
    category: 'pdf',
    icon: <FileText className="w-5 h-5" />,
    color: '#3b82f6',
    bg: '#eff6ff',
    path: '/tools/pdf/convert?op=word_to_pdf',
  },
  {
    id: 'merge-pdf',
    name: 'Merge PDF',
    desc: 'Combine multiple PDFs into one unified file',
    category: 'pdf',
    icon: <Layers className="w-5 h-5" />,
    color: '#f97316',
    bg: '#fff7ed',
    path: '/tools/pdf/merge',
    isPopular: true,
  },
  {
    id: 'split-pdf',
    name: 'Split PDF',
    desc: 'Separate pages or extract specific chapters',
    category: 'pdf',
    icon: <Scissors className="w-5 h-5" />,
    color: '#8b5cf6',
    bg: '#f5f3ff',
    path: '/tools/pdf/split',
  },
  {
    id: 'compress-pdf',
    name: 'Compress PDF',
    desc: 'Reduce file size without sacrificing crisp clarity',
    category: 'pdf',
    icon: <FileArchive className="w-5 h-5" />,
    color: '#10b981',
    bg: '#ecfdf5',
    path: '/tools/pdf/compress',
    isPopular: true,
  },
  {
    id: 'protect-pdf',
    name: 'Protect PDF',
    desc: 'Encrypt with military-grade passwords',
    category: 'pdf',
    icon: <Shield className="w-5 h-5" />,
    color: '#06b6d4',
    bg: '#ecfeff',
    path: '/tools/pdf/protect',
  },

  // AI Tools
  {
    id: 'ai-summary',
    name: 'Document Summary',
    desc: 'Instant AI executive summary & bullet points',
    category: 'ai',
    icon: <Bot className="w-5 h-5" />,
    color: '#6366f1',
    bg: '#eef2ff',
    path: '/m/ai-chat',
    isPopular: true,
  },
  {
    id: 'ask-document',
    name: 'Ask Document',
    desc: 'Conversational chat with any file via AI',
    category: 'ai',
    icon: <Bot className="w-5 h-5" />,
    color: '#a855f7',
    bg: '#faf5ff',
    path: '/m/ai-chat',
    isPopular: true,
  },
  {
    id: 'ai-analyzer',
    name: 'Document Analyser',
    desc: 'Split-view document reader, summary & Q&A',
    category: 'ai',
    icon: <Bot className="w-5 h-5" />,
    color: '#0ea5e9',
    bg: '#f0f9ff',
    path: '/tools/ai/analyzer',
  },
  {
    id: 'ai-invoice',
    name: 'Invoice Extract',
    desc: 'Parse totals, dates, vendor details automatically',
    category: 'ai',
    icon: <Receipt className="w-5 h-5" />,
    color: '#14b8a6',
    bg: '#f0fdfa',
    path: '/tools/ai/invoice',
  },
  {
    id: 'ai-resume',
    name: 'Resume Analyzer',
    desc: 'Score match rates & ATS compatibility analysis',
    category: 'ai',
    icon: <FileCheck className="w-5 h-5" />,
    color: '#ec4899',
    bg: '#fdf2f8',
    path: '/tools/ai/resume',
  },
  {
    id: 'ai-translate',
    name: 'Translation',
    desc: 'Translate documents preserving styles & layouts',
    category: 'ai',
    icon: <Languages className="w-5 h-5" />,
    color: '#3b82f6',
    bg: '#eff6ff',
    path: '/tools/ai/translate',
  },

  // Image Tools
  {
    id: 'image-to-pdf',
    name: 'Image to PDF',
    desc: 'Convert JPG, PNG, and HEIC photos to PDF',
    category: 'image',
    icon: <FileText className="w-5 h-5" />,
    color: '#ef4444',
    bg: '#fef2f2',
    path: '/tools/pdf/images-to-pdf',
  },
  {
    id: 'compress-image',
    name: 'Compress Image',
    desc: 'Shrink JPEG & PNG files up to 80%',
    category: 'image',
    icon: <FileArchive className="w-5 h-5" />,
    color: '#10b981',
    bg: '#ecfdf5',
    path: '/tools/image/compress',
    isPopular: true,
  },
  {
    id: 'resize-image',
    name: 'Resize Image',
    desc: 'Change pixel dimensions with aspect lock',
    category: 'image',
    icon: <ArrowRightLeft className="w-5 h-5" />,
    color: '#3b82f6',
    bg: '#eff6ff',
    path: '/tools/image/resize',
  },
  {
    id: 'crop-image',
    name: 'Crop Image',
    desc: 'Cut custom rectangular and aspect ratios',
    category: 'image',
    icon: <Crop className="w-5 h-5" />,
    color: '#f59e0b',
    bg: '#fffbeb',
    path: '/tools/image/crop',
  },
  {
    id: 'convert-image',
    name: 'Convert Image',
    desc: 'Convert between PNG, JPG, WEBP, and GIF',
    category: 'image',
    icon: <RefreshCw className="w-5 h-5" />,
    color: '#a855f7',
    bg: '#faf5ff',
    path: '/tools/image/convert',
  },
  {
    id: 'remove-bg',
    name: 'Remove Background',
    desc: 'AI cutouts with crisp transparent borders',
    category: 'image',
    icon: <Image className="w-5 h-5" />,
    color: '#ec4899',
    bg: '#fdf2f8',
    path: '/tools/image/exam-resizer',
  },

  // Audio Tools
  {
    id: 'audio-cutter',
    name: 'Audio Cutter',
    desc: 'Trim MP3 and audio clips precisely',
    category: 'audio',
    icon: <Scissors className="w-5 h-5" />,
    color: '#f59e0b',
    bg: '#fffbeb',
    path: '/tools/audio/cut',
  },
  {
    id: 'audio-converter',
    name: 'Audio Converter',
    desc: 'Convert between MP3, WAV, AAC, and FLAC',
    category: 'audio',
    icon: <Volume2 className="w-5 h-5" />,
    color: '#3b82f6',
    bg: '#eff6ff',
    path: '/tools/audio/convert',
  },
  {
    id: 'audio-transcribe',
    name: 'Transcription',
    desc: 'Speech-to-text with timestamps & speakers',
    category: 'audio',
    icon: <Mic className="w-5 h-5" />,
    color: '#6366f1',
    bg: '#eef2ff',
    path: '/m/audio',
    isPopular: true,
  },
  {
    id: 'audio-summary',
    name: 'Audio Summary',
    desc: 'AI insights & meeting minutes extraction',
    category: 'audio',
    icon: <Bot className="w-5 h-5" />,
    color: '#a855f7',
    bg: '#faf5ff',
    path: '/m/audio',
  },

  // Video Tools
  {
    id: 'video-cutter',
    name: 'Video Cutter',
    desc: 'Trim and cut video clips with frame precision',
    category: 'video',
    icon: <Film className="w-5 h-5" />,
    color: '#ec4899',
    bg: '#fdf2f8',
    path: '/tools/video/cut',
  },
  {
    id: 'video-compressor',
    name: 'Video Compressor',
    desc: 'Compress MP4 & MOV files for quick sharing',
    category: 'video',
    icon: <FileArchive className="w-5 h-5" />,
    color: '#10b981',
    bg: '#ecfdf5',
    path: '/tools/video/compress',
    isPopular: true,
  },
  {
    id: 'extract-audio',
    name: 'Extract Audio',
    desc: 'Extract clean MP3 audio soundtrack from video',
    category: 'video',
    icon: <Music className="w-5 h-5" />,
    color: '#f59e0b',
    bg: '#fffbeb',
    path: '/tools/video/extract-audio',
  },
  {
    id: 'video-to-gif',
    name: 'Video to GIF',
    desc: 'Turn video highlights into animated GIFs',
    category: 'video',
    icon: <Video className="w-5 h-5" />,
    color: '#8b5cf6',
    bg: '#f5f3ff',
    path: '/tools/video/to-gif',
  },
];

const categoryTabs = [
  { id: 'all', label: 'All' },
  { id: 'pdf', label: 'PDF' },
  { id: 'image', label: 'Image' },
  { id: 'audio', label: 'Audio' },
  { id: 'video', label: 'Video' },
  { id: 'ai', label: 'AI' },
];

const categoryHeaders: Record<string, { title: string; color: string }> = {
  pdf: { title: 'PDF Tools', color: '#ef4444' },
  ai: { title: 'AI Tools', color: '#6366f1' },
  image: { title: 'Image Tools', color: '#a855f7' },
  audio: { title: 'Audio Tools', color: '#f59e0b' },
  video: { title: 'Video Tools', color: '#ec4899' },
};

const MobileToolsPage: React.FC = () => {
  const navigate = useNavigate();
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredTools = useMemo(() => {
    return allToolsData.filter(t => {
      const matchCat = selectedCategory === 'all' || t.category === selectedCategory;
      const matchQuery = !searchQuery.trim() ||
        t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.desc.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.category.toLowerCase().includes(searchQuery.toLowerCase());
      return matchCat && matchQuery;
    });
  }, [selectedCategory, searchQuery]);

  // Group by category if "All" is active and no search query
  const groupedCategories = useMemo(() => {
    if (selectedCategory !== 'all' || searchQuery.trim()) return null;
    const groups: { category: string; title: string; color: string; tools: ToolItem[] }[] = [];
    const order = ['pdf', 'ai', 'image', 'audio', 'video'];
    order.forEach(cat => {
      const items = allToolsData.filter(t => t.category === cat);
      if (items.length > 0) {
        groups.push({
          category: cat,
          title: categoryHeaders[cat]?.title || cat,
          color: categoryHeaders[cat]?.color || '#3b82f6',
          tools: items,
        });
      }
    });
    return groups;
  }, [selectedCategory, searchQuery]);

  return (
    <MobileLayout title="All Tools" showBack showBell>
      <div className="mobile-tools-page-content">
        {/* Search Bar */}
        <div className="mobile-tools-search-wrap">
          <Search className="mobile-tools-search-icon" />
          <input
            type="text"
            className="mobile-tools-search-input"
            placeholder="Search all 26+ tools..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              className="mobile-tools-search-clear"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Filter Chips */}
        <div className="mobile-filter-chips no-scrollbar">
          {categoryTabs.map(tab => (
            <button
              key={tab.id}
              className={`mobile-filter-chip ${selectedCategory === tab.id ? 'active' : ''}`}
              onClick={() => setSelectedCategory(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tools Section */}
        {groupedCategories ? (
          <div className="mobile-tools-grouped-sections">
            {groupedCategories.map(group => (
              <section key={group.category} className="mobile-tool-group-section">
                <div className="mobile-tool-group-header">
                  <h3 className="mobile-tool-group-title" style={{ color: group.color }}>
                    {group.title}
                  </h3>
                  <span className="mobile-tool-group-count">{group.tools.length}</span>
                </div>
                <div className="mobile-tool-cards-list">
                  {group.tools.map(tool => (
                    <motion.div
                      key={tool.id}
                      className="mobile-tool-list-card"
                      whileTap={{ scale: 0.98 }}
                      onClick={() =>
                        navigate(tool.path, {
                          state: {
                            from: `/tools${selectedCategory !== 'all' ? `?category=${selectedCategory}` : ''}`,
                          },
                        })
                      }
                    >
                      <div className="mobile-tool-card-icon-box" style={{ background: tool.bg, color: tool.color }}>
                        {tool.icon}
                      </div>
                      <div className="mobile-tool-card-info">
                        <div className="mobile-tool-card-name-row">
                          <span className="mobile-tool-card-title">{tool.name}</span>
                          {tool.isPopular && <span className="mobile-popular-badge">Popular</span>}
                        </div>
                        <p className="mobile-tool-card-desc">{tool.desc}</p>
                      </div>
                      <ChevronRight className="w-4 h-4 mobile-tool-chevron" />
                    </motion.div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="mobile-tool-cards-list">
            {filteredTools.length === 0 ? (
              <div className="mobile-tools-empty-state">
                <Search className="w-10 h-10 text-slate-300 mb-2" />
                <p className="text-slate-500 font-medium">No tools found for "{searchQuery}"</p>
                <button
                  className="mobile-tools-reset-btn"
                  onClick={() => { setSearchQuery(''); setSelectedCategory('all'); }}
                >
                  View All Tools
                </button>
              </div>
            ) : (
              filteredTools.map(tool => (
                <motion.div
                  key={tool.id}
                  className="mobile-tool-list-card"
                  whileTap={{ scale: 0.98 }}
                  onClick={() =>
                    navigate(tool.path, {
                      state: {
                        from: `/tools${selectedCategory !== 'all' ? `?category=${selectedCategory}` : ''}`,
                      },
                    })
                  }
                >
                  <div className="mobile-tool-card-icon-box" style={{ background: tool.bg, color: tool.color }}>
                    {tool.icon}
                  </div>
                  <div className="mobile-tool-card-info">
                    <div className="mobile-tool-card-name-row">
                      <span className="mobile-tool-card-title">{tool.name}</span>
                      {tool.isPopular && <span className="mobile-popular-badge">Popular</span>}
                    </div>
                    <p className="mobile-tool-card-desc">{tool.desc}</p>
                  </div>
                  <ChevronRight className="w-4 h-4 mobile-tool-chevron" />
                </motion.div>
              ))
            )}
          </div>
        )}
      </div>
    </MobileLayout>
  );
};

export default MobileToolsPage;
