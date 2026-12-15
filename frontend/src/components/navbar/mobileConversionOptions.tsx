import React from 'react';
import {
  FileText,
  Table,
  Presentation,
  Image as ImageIcon,
  Minimize2,
  FileCode,
  FileSignature,
  Bot,
  Music,
  Video,
  Layers,
} from 'lucide-react';

export interface ConversionOption {
  id: string;
  label: string;
  ext: string;
  description: string;
  route: string;
  icon: React.ReactNode;
  iconBg: string;
  badgeColor: string;
}

export function getFileBadgeInfo(filename: string) {
  const ext = '.' + (filename.split('.').pop()?.toLowerCase() || '');
  if (ext === '.pdf') {
    return { label: 'PDF', bg: 'bg-red-500 text-white' };
  }
  if (['.docx', '.doc', '.odt', '.rtf'].includes(ext)) {
    return { label: 'WORD', bg: 'bg-blue-600 text-white' };
  }
  if (['.xlsx', '.xls', '.csv'].includes(ext)) {
    return { label: 'EXCEL', bg: 'bg-emerald-600 text-white' };
  }
  if (['.pptx', '.ppt'].includes(ext)) {
    return { label: 'PPT', bg: 'bg-amber-600 text-white' };
  }
  if (['.jpg', '.jpeg', '.png', '.webp', '.svg', '.bmp', '.gif', '.tiff'].includes(ext)) {
    return { label: 'IMAGE', bg: 'bg-purple-600 text-white' };
  }
  if (['.mp3', '.wav', '.m4a', '.aac', '.flac', '.ogg'].includes(ext)) {
    return { label: 'AUDIO', bg: 'bg-indigo-600 text-white' };
  }
  if (['.mp4', '.mov', '.avi', '.mkv', '.webm'].includes(ext)) {
    return { label: 'VIDEO', bg: 'bg-rose-600 text-white' };
  }
  return { label: ext.replace('.', '').toUpperCase() || 'FILE', bg: 'bg-slate-700 text-white' };
}

export function getConversionOptionsForFile(file: File): ConversionOption[] {
  const ext = '.' + (file.name.toLowerCase().split('.').pop() || '');

  if (ext === '.pdf') {
    return [
      {
        id: 'pdf-to-word',
        label: 'Microsoft Word',
        ext: '.docx',
        description: 'Convert PDF into an editable Word document with preserved formatting',
        route: '/tools/pdf/to-word',
        icon: <FileText className="w-5 h-5 text-blue-600" />,
        iconBg: 'bg-blue-50 border-blue-200',
        badgeColor: 'bg-blue-100 text-blue-700 border-blue-200',
      },
      {
        id: 'pdf-to-excel',
        label: 'Excel Spreadsheet',
        ext: '.xlsx',
        description: 'Extract tables, charts and numerical figures into Microsoft Excel',
        route: '/tools/pdf/to-excel',
        icon: <Table className="w-5 h-5 text-emerald-600" />,
        iconBg: 'bg-emerald-50 border-emerald-200',
        badgeColor: 'bg-emerald-100 text-emerald-700 border-emerald-200',
      },
      {
        id: 'pdf-to-powerpoint',
        label: 'PowerPoint Presentation',
        ext: '.pptx',
        description: 'Convert PDF pages into presentation slides',
        route: '/tools/pdf/to-powerpoint',
        icon: <Presentation className="w-5 h-5 text-amber-600" />,
        iconBg: 'bg-amber-50 border-amber-200',
        badgeColor: 'bg-amber-100 text-amber-700 border-amber-200',
      },
      {
        id: 'pdf-to-jpg',
        label: 'JPG Images',
        ext: '.jpg',
        description: 'Export pages as crystal clear high-resolution JPG images',
        route: '/tools/pdf/to-jpg',
        icon: <ImageIcon className="w-5 h-5 text-pink-600" />,
        iconBg: 'bg-pink-50 border-pink-200',
        badgeColor: 'bg-pink-100 text-pink-700 border-pink-200',
      },
      {
        id: 'pdf-compress',
        label: 'Compress PDF',
        ext: 'Optimize',
        description: 'Reduce file size up to 80% while preserving sharp readability',
        route: '/tools/pdf/compress',
        icon: <Minimize2 className="w-5 h-5 text-indigo-600" />,
        iconBg: 'bg-indigo-50 border-indigo-200',
        badgeColor: 'bg-indigo-100 text-indigo-700 border-indigo-200',
      },
      {
        id: 'pdf-to-txt',
        label: 'Plain Text (OCR)',
        ext: '.txt',
        description: 'Extract raw text and paragraphs with high accuracy OCR',
        route: '/tools/pdf/to-txt',
        icon: <FileCode className="w-5 h-5 text-slate-600" />,
        iconBg: 'bg-slate-100 border-slate-200',
        badgeColor: 'bg-slate-100 text-slate-700 border-slate-200',
      },
      {
        id: 'pdf-edit-sign',
        label: 'Edit & Sign Studio',
        ext: 'Studio',
        description: 'Add legal signatures, fill forms, redact and annotate PDF',
        route: '/tools/pdf/edit',
        icon: <FileSignature className="w-5 h-5 text-violet-600" />,
        iconBg: 'bg-violet-50 border-violet-200',
        badgeColor: 'bg-violet-100 text-violet-700 border-violet-200',
      },
      {
        id: 'pdf-ai-ask',
        label: 'AI Chat & Analysis',
        ext: 'AI',
        description: 'Ask questions, summarize key points and audit document clauses',
        route: '/tools/ai/ask',
        icon: <Bot className="w-5 h-5 text-purple-600" />,
        iconBg: 'bg-purple-50 border-purple-200',
        badgeColor: 'bg-purple-100 text-purple-700 border-purple-200',
      },
    ];
  }

  if (['.docx', '.doc', '.odt', '.rtf'].includes(ext)) {
    return [
      {
        id: 'word-to-pdf',
        label: 'Convert to PDF',
        ext: '.pdf',
        description: 'Convert Microsoft Word document into a standard, secure PDF',
        route: '/tools/pdf/convert?op=word_to_pdf',
        icon: <FileText className="w-5 h-5 text-red-600" />,
        iconBg: 'bg-red-50 border-red-200',
        badgeColor: 'bg-red-100 text-red-700 border-red-200',
      },
      {
        id: 'word-to-txt',
        label: 'Plain Text',
        ext: '.txt',
        description: 'Extract raw unformatted text from document',
        route: '/tools/pdf/convert?op=word_to_txt',
        icon: <FileCode className="w-5 h-5 text-slate-600" />,
        iconBg: 'bg-slate-100 border-slate-200',
        badgeColor: 'bg-slate-100 text-slate-700 border-slate-200',
      },
      {
        id: 'word-ai-ask',
        label: 'AI Document Chat',
        ext: 'AI',
        description: 'Query, analyze, and generate intelligent summaries with AI',
        route: '/tools/ai/ask',
        icon: <Bot className="w-5 h-5 text-purple-600" />,
        iconBg: 'bg-purple-50 border-purple-200',
        badgeColor: 'bg-purple-100 text-purple-700 border-purple-200',
      },
    ];
  }

  if (['.xlsx', '.xls', '.csv'].includes(ext)) {
    return [
      {
        id: 'excel-to-pdf',
        label: 'Convert to PDF',
        ext: '.pdf',
        description: 'Print and render spreadsheet tables into a clean PDF document',
        route: '/tools/pdf/convert?op=excel_to_pdf',
        icon: <FileText className="w-5 h-5 text-red-600" />,
        iconBg: 'bg-red-50 border-red-200',
        badgeColor: 'bg-red-100 text-red-700 border-red-200',
      },
      {
        id: 'excel-ai-ask',
        label: 'AI Data Chat & Insights',
        ext: 'AI',
        description: 'Calculate metrics, spot outliers, and ask questions to spreadsheet',
        route: '/tools/ai/ask',
        icon: <Bot className="w-5 h-5 text-emerald-600" />,
        iconBg: 'bg-emerald-50 border-emerald-200',
        badgeColor: 'bg-emerald-100 text-emerald-700 border-emerald-200',
      },
    ];
  }

  if (['.pptx', '.ppt'].includes(ext)) {
    return [
      {
        id: 'powerpoint-to-pdf',
        label: 'Convert to PDF',
        ext: '.pdf',
        description: 'Convert presentation slides into high-resolution PDF document',
        route: '/tools/pdf/convert?op=powerpoint_to_pdf',
        icon: <FileText className="w-5 h-5 text-red-600" />,
        iconBg: 'bg-red-50 border-red-200',
        badgeColor: 'bg-red-100 text-red-700 border-red-200',
      },
      {
        id: 'ppt-ai-ask',
        label: 'AI Presentation Summary',
        ext: 'AI',
        description: 'Extract talking points, executive summaries, and action items',
        route: '/tools/ai/ask',
        icon: <Bot className="w-5 h-5 text-amber-600" />,
        iconBg: 'bg-amber-50 border-amber-200',
        badgeColor: 'bg-amber-100 text-amber-700 border-amber-200',
      },
    ];
  }

  if (['.jpg', '.jpeg', '.png', '.webp', '.svg', '.bmp', '.gif', '.tiff'].includes(ext)) {
    return [
      {
        id: 'img-to-pdf',
        label: 'Convert to PDF',
        ext: '.pdf',
        description: 'Compile photo or scan into a clean, searchable PDF document',
        route: '/tools/pdf/convert?op=jpg_to_pdf',
        icon: <FileText className="w-5 h-5 text-red-600" />,
        iconBg: 'bg-red-50 border-red-200',
        badgeColor: 'bg-red-100 text-red-700 border-red-200',
      },
      {
        id: 'img-convert',
        label: 'Convert Image Format',
        ext: 'PNG / JPG / WebP',
        description: 'Convert between PNG, JPG, WebP with custom quality & dimensions',
        route: '/tools/image/convert',
        icon: <ImageIcon className="w-5 h-5 text-violet-600" />,
        iconBg: 'bg-violet-50 border-violet-200',
        badgeColor: 'bg-violet-100 text-violet-700 border-violet-200',
      },
      {
        id: 'img-compress',
        label: 'Compress Image',
        ext: 'Optimize',
        description: 'Reduce byte size up to 75% while keeping visual clarity',
        route: '/tools/image/compress',
        icon: <Minimize2 className="w-5 h-5 text-emerald-600" />,
        iconBg: 'bg-emerald-50 border-emerald-200',
        badgeColor: 'bg-emerald-100 text-emerald-700 border-emerald-200',
      },
      {
        id: 'img-ocr',
        label: 'Extract Text with OCR',
        ext: '.txt',
        description: 'Scan and extract printed or handwritten text from image',
        route: '/tools/ai/analyzer',
        icon: <FileCode className="w-5 h-5 text-blue-600" />,
        iconBg: 'bg-blue-50 border-blue-200',
        badgeColor: 'bg-blue-100 text-blue-700 border-blue-200',
      },
    ];
  }

  if (['.mp3', '.wav', '.m4a', '.aac', '.flac', '.ogg'].includes(ext)) {
    return [
      {
        id: 'audio-convert',
        label: 'Convert Audio',
        ext: 'MP3 / WAV / M4A',
        description: 'Convert audio to different bitrates and audio formats',
        route: '/tools/audio/convert',
        icon: <Music className="w-5 h-5 text-indigo-600" />,
        iconBg: 'bg-indigo-50 border-indigo-200',
        badgeColor: 'bg-indigo-100 text-indigo-700 border-indigo-200',
      },
      {
        id: 'audio-compress',
        label: 'Compress Audio',
        ext: 'Optimize',
        description: 'Reduce audio file size for fast streaming and sharing',
        route: '/tools/audio/compress',
        icon: <Minimize2 className="w-5 h-5 text-emerald-600" />,
        iconBg: 'bg-emerald-50 border-emerald-200',
        badgeColor: 'bg-emerald-100 text-emerald-700 border-emerald-200',
      },
      {
        id: 'audio-transcribe',
        label: 'Transcribe with AI',
        ext: 'Transcript',
        description: 'Generate speech-to-text transcript with speaker timestamps',
        route: '/tools/transcribe',
        icon: <Bot className="w-5 h-5 text-purple-600" />,
        iconBg: 'bg-purple-50 border-purple-200',
        badgeColor: 'bg-purple-100 text-purple-700 border-purple-200',
      },
    ];
  }

  if (['.mp4', '.mov', '.avi', '.mkv', '.webm'].includes(ext)) {
    return [
      {
        id: 'video-convert',
        label: 'Convert Video Format',
        ext: 'MP4 / WebM',
        description: 'Convert between popular video formats',
        route: '/tools/video/convert',
        icon: <Video className="w-5 h-5 text-rose-600" />,
        iconBg: 'bg-rose-50 border-rose-200',
        badgeColor: 'bg-rose-100 text-rose-700 border-rose-200',
      },
      {
        id: 'video-compress',
        label: 'Compress Video',
        ext: 'Optimize',
        description: 'Smart bitrate video compression with H.264 encoding',
        route: '/tools/video/compress',
        icon: <Minimize2 className="w-5 h-5 text-emerald-600" />,
        iconBg: 'bg-emerald-50 border-emerald-200',
        badgeColor: 'bg-emerald-100 text-emerald-700 border-emerald-200',
      },
      {
        id: 'video-extract-audio',
        label: 'Extract MP3 Audio',
        ext: '.mp3',
        description: 'Rip soundtrack, voice, or audio track to high-bitrate MP3',
        route: '/tools/video/extract-audio',
        icon: <Music className="w-5 h-5 text-indigo-600" />,
        iconBg: 'bg-indigo-50 border-indigo-200',
        badgeColor: 'bg-indigo-100 text-indigo-700 border-indigo-200',
      },
      {
        id: 'video-to-gif',
        label: 'Convert to GIF',
        ext: '.gif',
        description: 'Turn a video clip into a looping animated GIF',
        route: '/tools/video/to-gif',
        icon: <ImageIcon className="w-5 h-5 text-amber-600" />,
        iconBg: 'bg-amber-50 border-amber-200',
        badgeColor: 'bg-amber-100 text-amber-700 border-amber-200',
      },
    ];
  }

  return [
    {
      id: 'general-pdf',
      label: 'Convert to PDF',
      ext: '.pdf',
      description: 'Convert this document into a standard universal PDF',
      route: '/tools/pdf/convert?op=word_to_pdf',
      icon: <FileText className="w-5 h-5 text-red-600" />,
      iconBg: 'bg-red-50 border-red-200',
      badgeColor: 'bg-red-100 text-red-700 border-red-200',
    },
    {
      id: 'general-ai',
      label: 'AI Document Analysis',
      ext: 'AI',
      description: 'Analyze document contents and extract intelligence',
      route: '/tools/ai/ask',
      icon: <Bot className="w-5 h-5 text-purple-600" />,
      iconBg: 'bg-purple-50 border-purple-200',
      badgeColor: 'bg-purple-100 text-purple-700 border-purple-200',
    },
    {
      id: 'general-batch',
      label: 'Batch Multi-Tool Processing',
      ext: 'Batch',
      description: 'Process files through custom batch transformation workflows',
      route: '/batch-converter',
      icon: <Layers className="w-5 h-5 text-slate-600" />,
      iconBg: 'bg-slate-100 border-slate-200',
      badgeColor: 'bg-slate-100 text-slate-700 border-slate-200',
    },
  ];
}
