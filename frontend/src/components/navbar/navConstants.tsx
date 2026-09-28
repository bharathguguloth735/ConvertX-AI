import React from 'react';

export interface ConvertOption {
  title: string;
  to: string;
  iconType: 'jpg_to_pdf' | 'pdf_to_jpg' | 'word' | 'ppt' | 'excel' | 'html' | 'pdfa';
  direction: 'to_pdf' | 'from_pdf';
}

export const CONVERT_TO_PDF: ConvertOption[] = [
  { title: 'POWERPOINT to PDF', to: '/tools/pdf/convert?op=powerpoint_to_pdf', iconType: 'ppt', direction: 'to_pdf' },
  { title: 'JPG to PDF', to: '/tools/pdf/convert?op=jpg_to_pdf', iconType: 'jpg_to_pdf', direction: 'to_pdf' },
  { title: 'WORD to PDF', to: '/tools/pdf/convert?op=word_to_pdf', iconType: 'word', direction: 'to_pdf' },
  { title: 'EXCEL to PDF', to: '/tools/pdf/convert?op=excel_to_pdf', iconType: 'excel', direction: 'to_pdf' },
  { title: 'HTML to PDF', to: '/tools/pdf/convert?op=html_to_pdf', iconType: 'html', direction: 'to_pdf' },
];

export const CONVERT_FROM_PDF: ConvertOption[] = [
  { title: 'PDF to POWERPOINT', to: '/tools/pdf/convert?op=pdf_to_powerpoint', iconType: 'ppt', direction: 'from_pdf' },
  { title: 'PDF to JPG', to: '/tools/pdf/convert?op=pdf_to_jpg', iconType: 'pdf_to_jpg', direction: 'from_pdf' },
  { title: 'PDF to WORD', to: '/tools/pdf/convert?op=pdf_to_word', iconType: 'word', direction: 'from_pdf' },
  { title: 'PDF to EXCEL', to: '/tools/pdf/convert?op=pdf_to_excel', iconType: 'excel', direction: 'from_pdf' },
  { title: 'PDF to PDF/A', to: '/tools/pdf/convert?op=pdf_to_pdfa', iconType: 'pdfa', direction: 'from_pdf' },
];

export const ORGANIZE_PDF_TOOLS = [
  { title: 'Merge PDF', to: '/tools/pdf/merge', iconKey: 'merge' },
  { title: 'Split PDF', to: '/tools/pdf/split', iconKey: 'split' },
  { title: 'Add pages', to: '/tools/pdf/add-pages', iconKey: 'add_page' },
  { title: 'Remove pages', to: '/tools/pdf/remove-pages', iconKey: 'remove' },
  { title: 'Extract pages', to: '/tools/pdf/extract-pages', iconKey: 'extract' },
  { title: 'Organize PDF', to: '/tools/pdf/organize', iconKey: 'organize' },
  { title: 'Scan to PDF', to: '/tools/pdf/scan', iconKey: 'scan' },
];

export const OPTIMIZE_PDF_TOOLS = [
  { title: 'Compress PDF', to: '/tools/pdf/compress', highlightRed: true, iconKey: 'compress' },
  { title: 'Repair PDF', to: '/tools/pdf/repair', iconKey: 'repair' },
  { title: 'OCR PDF', to: '/tools/ocr', iconKey: 'ocr' },
];

export const EDIT_PDF_TOOLS = [
  { title: 'Rotate PDF', to: '/tools/pdf/rotate', iconKey: 'rotate' },
  { title: 'Add pages', to: '/tools/pdf/add-pages', iconKey: 'add_page' },
  { title: 'Add page numbers', to: '/tools/pdf/add-page-numbers', iconKey: 'numbers' },
  { title: 'Add watermark', to: '/tools/pdf/watermark', iconKey: 'watermark' },
  { title: 'Crop PDF', to: '/tools/pdf/crop', iconKey: 'crop' },
  { title: 'Edit PDF', to: '/tools/pdf/sign', iconKey: 'edit' },
  { title: 'PDF Forms', to: '/tools/pdf/forms', iconKey: 'forms' },
];

export const SECURITY_PDF_TOOLS = [
  { title: 'Unlock PDF', to: '/tools/pdf/unlock', iconKey: 'unlock' },
  { title: 'Protect PDF', to: '/tools/pdf/protect', iconKey: 'protect' },
  { title: 'Sign PDF', to: '/tools/pdf/sign', iconKey: 'sign' },
  { title: 'Redact PDF', to: '/tools/pdf/redact', iconKey: 'redact' },
  { title: 'Compare PDF', to: '/tools/pdf/compare', iconKey: 'compare' },
];

export const INTELLIGENCE_PDF_TOOLS = [
  { title: 'AI Summarizer', to: '/tools/ai/summarize', iconKey: 'summarize' },
  { title: 'Translate PDF', to: '/tools/ai/translate', iconKey: 'translate' },
  { title: 'PDF to Markdown', to: '/tools/pdf/convert?op=to_md', iconKey: 'markdown' },
];

export const IMAGE_CONVERT_TOOLS = [
  { title: 'Image Converter', desc: 'Convert between PNG, JPG, WEBP, GIF, BMP', to: '/tools/image/convert', iconKey: 'img_convert' },
  { title: 'Convert to JPG', desc: 'Convert PNG, WebP or HEIC to JPG format', to: '/tools/image/convert?to=jpg', iconKey: 'to_jpg' },
  { title: 'Convert to PNG', desc: 'Convert to transparent lossless PNG', to: '/tools/image/convert?to=png', iconKey: 'to_png' },
  { title: 'Convert to WEBP', desc: 'Modern high-compression WebP format', to: '/tools/image/convert?to=webp', iconKey: 'to_webp' },
  { title: 'Images to PDF', desc: 'Combine multiple pictures into a PDF', to: '/tools/pdf/images-to-pdf', iconKey: 'img_to_pdf' },
];

export const IMAGE_MODIFY_TOOLS = [
  { title: 'Exam Photo & Signature', desc: 'SSC, UPSC, IBPS exact size & KB limits', to: '/tools/image/exam-resizer', isNew: true, iconKey: 'img_crop' },
  { title: 'Resize Image', desc: 'Scale dimensions by pixels or ratio', to: '/tools/image/resize', iconKey: 'img_resize' },
  { title: 'Crop Image', desc: 'Trim and frame with custom aspect ratio', to: '/tools/image/crop', iconKey: 'img_crop' },
  { title: 'Rotate Image', desc: 'Rotate portrait and landscape angles', to: '/tools/image/rotate', iconKey: 'img_rotate' },
];

export const IMAGE_OPTIMIZE_TOOLS = [
  { title: 'Compress Image', desc: 'Shrink file size without visible loss', to: '/tools/image/compress', highlightGreen: true, iconKey: 'img_compress' },
  { title: 'OCR Image', desc: 'Extract text from screenshots and photos', to: '/tools/ocr', iconKey: 'img_ocr' },
  { title: 'Batch Converter', desc: 'Convert up to 50 files in parallel', to: '/tools/batch-converter', iconKey: 'img_batch' },
];

export const ImageSquareIcon: React.FC<{ iconKey: string }> = ({ iconKey }) => {
  const configs: Record<string, { bg: string; icon: React.ReactNode }> = {
    img_convert: {
      bg: 'bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m16 3 4 4-4 4" />
          <path d="M20 7H4" />
          <path d="m8 21-4-4 4-4" />
          <path d="M4 17h16" />
        </svg>
      ),
    },
    to_jpg: {
      bg: 'bg-gradient-to-br from-amber-500 to-orange-600',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <circle cx="8.5" cy="8.5" r="1.5" fill="currentColor" stroke="none" />
          <path d="m21 15-5-5L5 21" />
        </svg>
      ),
    },
    to_png: {
      bg: 'bg-gradient-to-br from-blue-500 to-indigo-600',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <circle cx="8.5" cy="8.5" r="1.5" fill="currentColor" stroke="none" />
          <path d="M12 11l4 4-4 4" />
          <path d="M8 15h8" />
        </svg>
      ),
    },
    to_webp: {
      bg: 'bg-gradient-to-br from-emerald-500 to-teal-600',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
        </svg>
      ),
    },
    img_to_pdf: {
      bg: 'bg-gradient-to-br from-indigo-600 to-violet-700',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="12" y1="18" x2="12" y2="12" />
          <line x1="9" y1="15" x2="15" y2="15" />
        </svg>
      ),
    },
    img_resize: {
      bg: 'bg-gradient-to-br from-sky-500 to-blue-600',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 3 21 3 21 9" />
          <polyline points="9 21 3 21 3 15" />
          <line x1="21" y1="3" x2="14" y2="10" />
          <line x1="3" y1="21" x2="10" y2="14" />
        </svg>
      ),
    },
    img_crop: {
      bg: 'bg-gradient-to-br from-pink-500 to-rose-600',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 2v14a2 2 0 0 0 2 2h14" />
          <path d="M18 22V8a2 2 0 0 0-2-2H2" />
        </svg>
      ),
    },
    img_rotate: {
      bg: 'bg-gradient-to-br from-purple-500 to-indigo-600',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21.5 2v6h-6" />
          <path d="M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
        </svg>
      ),
    },
    img_compress: {
      bg: 'bg-gradient-to-br from-emerald-500 to-teal-700',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="4 14 10 14 10 20" />
          <polyline points="20 10 14 10 14 4" />
          <line x1="14" y1="10" x2="21" y2="3" />
          <line x1="3" y1="21" x2="10" y2="14" />
        </svg>
      ),
    },
    img_ocr: {
      bg: 'bg-gradient-to-br from-cyan-500 to-blue-600',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 12h5l2-4 3 8 2-5 2 3h6" />
          <circle cx="12" cy="12" r="9" opacity="0.3" stroke="currentColor" />
        </svg>
      ),
    },
    img_batch: {
      bg: 'bg-gradient-to-br from-violet-600 to-purple-800',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="7" width="14" height="14" rx="2" />
          <path d="M6 3h14a2 2 0 0 1 2 2v14" />
        </svg>
      ),
    },
  };

  const cfg = configs[iconKey] || configs.img_convert;

  return (
    <div
      className={`w-8 h-8 rounded-xl ${cfg.bg} text-white flex items-center justify-center shadow-md ring-1 ring-black/10 flex-shrink-0 select-none transition-transform group-hover:scale-105`}
    >
      {cfg.icon}
    </div>
  );
};

export interface IconConfig {
  bg: string;
  icon: React.ReactNode;
}

export const ConvertBadgeIcon: React.FC<{
  type: 'jpg_to_pdf' | 'pdf_to_jpg' | 'word' | 'ppt' | 'excel' | 'html' | 'pdfa';
  direction: 'to_pdf' | 'from_pdf';
}> = ({ type, direction }) => {
  const isToPdf = direction === 'to_pdf';

  const configs: Record<'jpg_to_pdf' | 'pdf_to_jpg' | 'word' | 'ppt' | 'excel' | 'html' | 'pdfa', IconConfig> = {
    jpg_to_pdf: {
      bg: 'bg-gradient-to-br from-amber-500 via-amber-600 to-orange-600',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <circle cx="8.5" cy="8.5" r="1.5" fill="currentColor" stroke="none" />
          <path d="M21 15l-5-5L5 21" />
        </svg>
      ),
    },
    pdf_to_jpg: {
      bg: 'bg-gradient-to-br from-rose-500 via-pink-600 to-purple-600',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="7" y="7" width="14" height="14" rx="2.5" />
          <path d="M4 17V5a2 2 0 0 1 2-2h12" opacity="0.6" />
          <circle cx="11.5" cy="11.5" r="1.5" fill="currentColor" stroke="none" />
          <path d="m21 16-3.5-3.5-6.5 6.5" />
        </svg>
      ),
    },
    word: {
      bg: 'bg-gradient-to-br from-blue-500 via-blue-600 to-indigo-700',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="8" y1="13" x2="16" y2="13" />
          <line x1="8" y1="17" x2="13" y2="17" />
        </svg>
      ),
    },
    ppt: {
      bg: 'bg-gradient-to-br from-orange-500 via-rose-500 to-red-600',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="3" width="20" height="14" rx="2.5" />
          <line x1="8" y1="21" x2="16" y2="21" />
          <line x1="12" y1="17" x2="12" y2="21" />
          <circle cx="8" cy="10" r="2" fill="currentColor" stroke="none" />
          <path d="M13 11h4" />
          <path d="M13 8h2" />
        </svg>
      ),
    },
    excel: {
      bg: 'bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="2.5" />
          <line x1="3" y1="9" x2="21" y2="9" />
          <line x1="3" y1="15" x2="21" y2="15" />
          <line x1="9" y1="3" x2="9" y2="21" />
          <line x1="15" y1="3" x2="15" y2="21" />
        </svg>
      ),
    },
    html: {
      bg: 'bg-gradient-to-br from-cyan-500 via-sky-600 to-blue-700',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="3" width="20" height="18" rx="2.5" />
          <line x1="2" y1="8" x2="22" y2="8" />
          <polyline points="7 13 5 15 7 17" />
          <polyline points="13 13 15 15 13 17" />
          <line x1="11" y1="12" x2="9" y2="18" />
        </svg>
      ),
    },
    pdfa: {
      bg: 'bg-gradient-to-br from-indigo-800 via-slate-800 to-slate-900',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <polyline points="9 12 11 14 15 10" />
        </svg>
      ),
    },
  };

  const cfg = configs[type] || configs.jpg_to_pdf;

  return (
    <div className="relative w-8 h-8 flex-shrink-0 select-none">
      <div
        className={`w-8 h-8 rounded-xl ${cfg.bg} flex items-center justify-center shadow-md ring-1 ring-black/10 transition-transform group-hover:scale-105`}
      >
        {cfg.icon}
      </div>

      {isToPdf ? (
        <div
          className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-slate-900 border-2 border-white flex items-center justify-center shadow-xs"
          title="Convert to PDF"
        >
          <svg className="w-2.5 h-2.5 text-sky-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
        </div>
      ) : (
        <div
          className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-slate-900 border-2 border-white flex items-center justify-center shadow-xs"
          title="Export from PDF"
        >
          <svg className="w-2.5 h-2.5 text-rose-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 3 21 3 21 9" />
            <line x1="10" y1="14" x2="21" y2="3" />
          </svg>
        </div>
      )}
    </div>
  );
};

export interface ToolIconConfig {
  bg: string;
  icon: React.ReactNode;
}

export const CategorySquareIcon: React.FC<{
  category: 'organize' | 'optimize' | 'edit' | 'security' | 'intelligence';
  iconKey: string;
}> = ({ category, iconKey }) => {
  const toolConfigs: Record<string, ToolIconConfig> = {
    // Manage & Organize
    merge: {
      bg: 'bg-gradient-to-br from-orange-500 via-amber-500 to-amber-600',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="8" y="2" width="13" height="15" rx="2" />
          <polyline points="4 6 4 20 18 20" />
          <line x1="12" y1="9.5" x2="17" y2="9.5" />
          <line x1="14.5" y1="7" x2="14.5" y2="12" />
        </svg>
      ),
    },
    split: {
      bg: 'bg-gradient-to-br from-rose-500 via-pink-600 to-red-600',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="4" width="8" height="16" rx="1.5" />
          <rect x="14" y="4" width="8" height="16" rx="1.5" />
          <line x1="12" y1="2" x2="12" y2="22" strokeDasharray="2 2" strokeWidth="2" />
        </svg>
      ),
    },
    add_page: {
      bg: 'bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-700',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="12" y1="18" x2="12" y2="12" />
          <line x1="9" y1="15" x2="15" y2="15" />
        </svg>
      ),
    },
    remove: {
      bg: 'bg-gradient-to-br from-red-500 via-rose-600 to-red-700',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="9.5" y1="12.5" x2="14.5" y2="17.5" />
          <line x1="14.5" y1="12.5" x2="9.5" y2="17.5" />
        </svg>
      ),
    },
    extract: {
      bg: 'bg-gradient-to-br from-amber-500 via-amber-600 to-yellow-600',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <polyline points="12 18 16 14 12 10" />
          <line x1="8" y1="14" x2="16" y2="14" />
        </svg>
      ),
    },
    organize: {
      bg: 'bg-gradient-to-br from-blue-500 via-indigo-500 to-indigo-600',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
        </svg>
      ),
    },
    scan: {
      bg: 'bg-gradient-to-br from-teal-500 via-emerald-600 to-teal-700',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
          <line x1="7" y1="12" x2="17" y2="12" strokeWidth="2.5" />
        </svg>
      ),
    },

    // Optimize
    compress: {
      bg: 'bg-gradient-to-br from-emerald-500 via-green-600 to-teal-600',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="4 14 10 14 10 20" />
          <polyline points="20 10 14 10 14 4" />
          <line x1="14" y1="10" x2="21" y2="3" />
          <line x1="3" y1="21" x2="10" y2="14" />
        </svg>
      ),
    },
    repair: {
      bg: 'bg-gradient-to-br from-teal-500 via-cyan-600 to-emerald-600',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
        </svg>
      ),
    },
    ocr: {
      bg: 'bg-gradient-to-br from-cyan-500 via-blue-600 to-indigo-600',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 12h5l2-4 3 8 2-5 2 3h6" />
          <circle cx="12" cy="12" r="9" opacity="0.3" stroke="currentColor" />
        </svg>
      ),
    },

    // Edit
    rotate: {
      bg: 'bg-gradient-to-br from-purple-500 via-indigo-600 to-violet-700',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21.5 2v6h-6" />
          <path d="M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
        </svg>
      ),
    },
    numbers: {
      bg: 'bg-gradient-to-br from-fuchsia-500 via-purple-600 to-indigo-600',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="2" width="16" height="20" rx="2" />
          <line x1="8" y1="8" x2="16" y2="8" strokeWidth="2" />
          <line x1="8" y1="12" x2="14" y2="12" strokeWidth="2" />
          <circle cx="15" cy="16" r="1.5" fill="currentColor" stroke="none" />
        </svg>
      ),
    },
    watermark: {
      bg: 'bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-600',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
          <circle cx="12" cy="13" r="2.5" fill="currentColor" opacity="0.4" stroke="none" />
        </svg>
      ),
    },
    crop: {
      bg: 'bg-gradient-to-br from-pink-500 via-rose-600 to-red-600',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 2v14a2 2 0 0 0 2 2h14" />
          <path d="M18 22V8a2 2 0 0 0-2-2H2" />
        </svg>
      ),
    },
    edit: {
      bg: 'bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-700',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
        </svg>
      ),
    },
    forms: {
      bg: 'bg-gradient-to-br from-blue-600 via-indigo-600 to-slate-700',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <line x1="7" y1="8" x2="17" y2="8" />
          <line x1="7" y1="12" x2="13" y2="12" />
          <polyline points="7 16 9 18 13 14" strokeWidth="1.5" />
        </svg>
      ),
    },

    // Security
    unlock: {
      bg: 'bg-gradient-to-br from-emerald-500 via-teal-600 to-emerald-700',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 9.9-1" />
        </svg>
      ),
    },
    protect: {
      bg: 'bg-gradient-to-br from-amber-500 via-orange-600 to-red-600',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      ),
    },
    sign: {
      bg: 'bg-gradient-to-br from-blue-500 via-indigo-600 to-purple-600',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z" />
          <line x1="16" y1="8" x2="2" y2="22" />
          <line x1="17.5" y1="15" x2="9" y2="15" />
        </svg>
      ),
    },
    redact: {
      bg: 'bg-gradient-to-br from-slate-700 via-slate-800 to-slate-900',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <rect x="6" y="8" width="12" height="4" rx="1" fill="currentColor" />
          <line x1="6" y1="15" x2="14" y2="15" strokeWidth="2" />
        </svg>
      ),
    },
    compare: {
      bg: 'bg-gradient-to-br from-indigo-500 via-blue-600 to-cyan-600',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="8" height="16" rx="1.5" />
          <rect x="13" y="4" width="8" height="16" rx="1.5" />
          <line x1="6" y1="8" x2="8" y2="8" />
          <line x1="16" y1="8" x2="18" y2="8" />
        </svg>
      ),
    },

    // Intelligence
    summarize: {
      bg: 'bg-gradient-to-br from-violet-600 via-purple-600 to-indigo-700',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
        </svg>
      ),
    },
    translate: {
      bg: 'bg-gradient-to-br from-blue-500 via-cyan-600 to-indigo-600',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <line x1="2" y1="12" x2="22" y2="12" />
          <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
        </svg>
      ),
    },
    markdown: {
      bg: 'bg-gradient-to-br from-indigo-600 via-slate-700 to-slate-800',
      icon: (
        <svg className="w-4 h-4 text-white drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <polyline points="7 15 7 9 10 12 13 9 13 15" strokeWidth="1.8" />
          <polyline points="18 12 16 15 14 12" strokeWidth="1.8" />
        </svg>
      ),
    },
  };

  const defaultCategoryBg: Record<string, string> = {
    organize: 'bg-gradient-to-br from-orange-500 to-amber-600',
    optimize: 'bg-gradient-to-br from-emerald-500 to-teal-600',
    edit: 'bg-gradient-to-br from-purple-500 to-indigo-600',
    security: 'bg-gradient-to-br from-blue-600 to-indigo-700',
    intelligence: 'bg-gradient-to-br from-violet-600 to-indigo-700',
  };

  const cfg = toolConfigs[iconKey] || {
    bg: defaultCategoryBg[category] || 'bg-gradient-to-br from-blue-500 to-indigo-600',
    icon: <span className="font-bold text-xs">PDF</span>,
  };

  return (
    <div
      className={`w-8 h-8 rounded-xl ${cfg.bg} text-white flex items-center justify-center shadow-md ring-1 ring-black/10 flex-shrink-0 select-none transition-transform group-hover:scale-105`}
    >
      {cfg.icon}
    </div>
  );
};

