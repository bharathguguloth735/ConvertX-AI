// DocuFlow AI — Tool Definitions (all 50+ tools in one catalog)
import { ToolCard } from '@/types';

export const ALL_TOOLS: ToolCard[] = [
  // ─── PDF Tools (Organized according to PDF Studio menu: Manage, Compress, Convert To, Convert From, Edit, Security) ───
  // 1. Manage & Organize
  { id: 'pdf-merge', title: 'Merge PDF', description: 'Combine multiple PDFs into one unified document with PDF merger', icon: '🔗', category: 'pdf', acceptedFormats: ['pdf'], route: '/tools/pdf/merge' },
  { id: 'pdf-split', title: 'Split PDF', description: 'Split a PDF into separate pages, ranges, or chunks', icon: '✂️', category: 'pdf', acceptedFormats: ['pdf'], route: '/tools/pdf/split' },
  { id: 'pdf-remove', title: 'Remove pages', description: 'Delete unwanted pages from a PDF document', icon: '🗑️', category: 'pdf', acceptedFormats: ['pdf'], route: '/tools/pdf/remove-pages' },
  { id: 'pdf-extract', title: 'Extract pages', description: 'Extract specific pages into a new PDF document', icon: '📑', category: 'pdf', acceptedFormats: ['pdf'], route: '/tools/pdf/extract-pages' },
  { id: 'pdf-organize', title: 'Organize PDF', description: 'Sort, reorder, and organize pages in your PDF', icon: '🗂️', category: 'pdf', acceptedFormats: ['pdf'], route: '/tools/pdf/organize' },
  { id: 'pdf-scan', title: 'Scan to PDF', description: 'Capture and convert physical documents into searchable PDF', icon: '📷', category: 'pdf', acceptedFormats: ['jpg', 'jpeg', 'png', 'webp', 'pdf'], route: '/tools/pdf/scan' },

  // 2. Compress & Optimize
  { id: 'pdf-compress', title: 'Compress PDF', description: 'Reduce PDF file size without losing visual quality', icon: '🗜️', category: 'pdf', acceptedFormats: ['pdf'], route: '/tools/pdf/compress' },
  { id: 'pdf-repair', title: 'Repair PDF', description: 'Recover and repair corrupted, unreadable, or damaged PDFs', icon: '🔧', category: 'pdf', acceptedFormats: ['pdf'], route: '/tools/pdf/repair' },
  { id: 'pdf-ocr', title: 'OCR PDF', description: 'Extract and convert scanned PDF pages into editable text', icon: '👁️', category: 'pdf', acceptedFormats: ['pdf', 'jpg', 'jpeg', 'png'], route: '/tools/ocr' },

  // 3. Convert to PDF
  { id: 'jpg-to-pdf', title: 'JPG to PDF', description: 'Convert JPG, PNG, and images to PDF format', icon: '🖼️', category: 'pdf', acceptedFormats: ['jpg', 'jpeg', 'png', 'webp'], route: '/tools/pdf/convert?op=jpg_to_pdf' },
  // 3. Document Conversions (DOCX Options: Document, Web & Code, Image Formats)
  { id: 'word-to-pdf', title: 'WORD to PDF', description: 'Convert Word documents (DOCX, DOC) to standard PDF', icon: '📝', category: 'document', acceptedFormats: ['docx', 'doc'], route: '/tools/pdf/convert?op=word_to_pdf' },
  { id: 'word-to-txt', title: 'WORD to TXT', description: 'Extract plain text from Word documents (DOCX, DOC)', icon: '📋', category: 'document', acceptedFormats: ['docx', 'doc'], route: '/tools/pdf/convert?op=word_to_txt' },
  { id: 'word-to-md', title: 'WORD to Markdown', description: 'Convert Word documents to clean formatted Markdown (.md)', icon: '📝', category: 'document', acceptedFormats: ['docx', 'doc'], route: '/tools/pdf/convert?op=word_to_md' },
  { id: 'word-to-html', title: 'WORD to HTML', description: 'Convert Word documents to clean web-ready HTML5 (.html)', icon: '🌐', category: 'document', acceptedFormats: ['docx', 'doc'], route: '/tools/pdf/convert?op=word_to_html' },
  { id: 'word-to-jpg', title: 'WORD to JPG', description: 'Convert Word document pages into high-resolution JPG images', icon: '🖼️', category: 'document', acceptedFormats: ['docx', 'doc'], route: '/tools/pdf/convert?op=word_to_jpg' },
  { id: 'word-to-png', title: 'WORD to PNG', description: 'Convert Word document pages into lossless transparent PNG images', icon: '🖼️', category: 'document', acceptedFormats: ['docx', 'doc'], route: '/tools/pdf/convert?op=word_to_png' },
  { id: 'word-to-tiff', title: 'WORD to TIFF', description: 'Convert Word documents into print-ready TIFF images', icon: '🖨️', category: 'document', acceptedFormats: ['docx', 'doc'], route: '/tools/pdf/convert?op=word_to_tiff' },
  { id: 'word-to-svg', title: 'WORD to SVG', description: 'Convert Word documents into scalable vector graphics (SVG)', icon: '📐', category: 'document', acceptedFormats: ['docx', 'doc'], route: '/tools/pdf/convert?op=word_to_svg' },
  { id: 'word-to-rtf', title: 'WORD to RTF', description: 'Convert Word documents to Rich Text Format (.rtf)', icon: '📑', category: 'document', acceptedFormats: ['docx', 'doc'], route: '/tools/pdf/convert?op=word_to_rtf' },
  { id: 'word-to-odt', title: 'WORD to ODT', description: 'Convert Word documents to OpenDocument Text (.odt)', icon: '📄', category: 'document', acceptedFormats: ['docx', 'doc'], route: '/tools/pdf/convert?op=word_to_odt' },
  { id: 'word-to-xml', title: 'WORD to XML', description: 'Extract clean structured XML markup from Word documents', icon: '🗂️', category: 'document', acceptedFormats: ['docx', 'doc'], route: '/tools/pdf/convert?op=word_to_xml' },
  { id: 'powerpoint-to-pdf', title: 'POWERPOINT to PDF', description: 'Convert PowerPoint presentations (PPTX, PPT) to PDF', icon: '📊', category: 'document', acceptedFormats: ['pptx', 'ppt'], route: '/tools/pdf/convert?op=powerpoint_to_pdf' },
  { id: 'excel-to-pdf', title: 'EXCEL to PDF', description: 'Convert Excel spreadsheets (XLSX, XLS) to PDF', icon: '📈', category: 'document', acceptedFormats: ['xlsx', 'xls'], route: '/tools/pdf/convert?op=excel_to_pdf' },
  { id: 'html-to-pdf', title: 'HTML to PDF', description: 'Convert HTML web pages and documents to PDF', icon: '🌐', category: 'document', acceptedFormats: ['html', 'htm'], route: '/tools/pdf/convert?op=html_to_pdf' },

  // 4. Convert from PDF
  { id: 'pdf-to-jpg', title: 'PDF to JPG', description: 'Convert PDF pages to high-quality JPG images', icon: '🖼️', category: 'pdf', acceptedFormats: ['pdf'], route: '/tools/pdf/convert?op=pdf_to_jpg' },
  { id: 'pdf-to-word', title: 'PDF to WORD', description: 'Convert PDF files to editable Word (DOCX) documents', icon: '📄', category: 'pdf', acceptedFormats: ['pdf'], route: '/tools/pdf/convert?op=pdf_to_word' },
  { id: 'pdf-to-powerpoint', title: 'PDF to POWERPOINT', description: 'Convert PDF files into editable PowerPoint (PPTX) slides', icon: '📊', category: 'pdf', acceptedFormats: ['pdf'], route: '/tools/pdf/convert?op=pdf_to_powerpoint' },
  { id: 'pdf-to-excel', title: 'PDF to EXCEL', description: 'Extract tables from PDF into Excel (XLSX) spreadsheets', icon: '📈', category: 'pdf', acceptedFormats: ['pdf'], route: '/tools/pdf/convert?op=pdf_to_excel' },
  { id: 'pdf-to-pdfa', title: 'PDF to PDF/A', description: 'Convert PDF to ISO standardized archival PDF/A format', icon: '📑', category: 'pdf', acceptedFormats: ['pdf'], route: '/tools/pdf/convert?op=pdf_to_pdfa' },

  // 5. Edit & Annotate
  { id: 'pdf-rotate', title: 'Rotate PDF', description: 'Rotate pages in your PDF document', icon: '🔄', category: 'pdf', acceptedFormats: ['pdf'], route: '/tools/pdf/rotate' },
  { id: 'pdf-add-pages', title: 'Add pages to PDF', description: 'Insert blank pages, other PDFs, or images into an existing PDF or image document', icon: '➕', category: 'pdf', acceptedFormats: ['pdf', 'jpg', 'jpeg', 'png', 'webp'], route: '/tools/pdf/add-pages', isNew: true },
  { id: 'pdf-add-page-numbers', title: 'Add page numbers', description: 'Add page numbers to your PDF documents or images with custom styling', icon: '🔢', category: 'pdf', acceptedFormats: ['pdf', 'jpg', 'jpeg', 'png', 'webp'], route: '/tools/pdf/add-page-numbers' },
  { id: 'pdf-watermark', title: 'Add watermark', description: 'Add text or image watermarks to PDF pages', icon: '💧', category: 'pdf', acceptedFormats: ['pdf'], route: '/tools/pdf/watermark' },
  { id: 'pdf-crop', title: 'Crop PDF', description: 'Crop PDF page margins and trim borders', icon: '✂️', category: 'pdf', acceptedFormats: ['pdf', 'jpg', 'jpeg', 'png', 'webp'], route: '/tools/pdf/crop' },
  { id: 'pdf-edit', title: 'Edit PDF', description: 'Add annotations, signatures, and edit PDF files', icon: '✏️', category: 'pdf', acceptedFormats: ['pdf'], route: '/tools/pdf/sign' },
  { id: 'pdf-forms', title: 'PDF Forms', description: 'Fill and manage interactive PDF forms', icon: '📋', category: 'pdf', acceptedFormats: ['pdf'], route: '/tools/pdf/forms' },

  // 6. Security & Privacy
  { id: 'pdf-unlock', title: 'Unlock PDF', description: 'Remove password encryption and restrictions from a PDF', icon: '🔓', category: 'pdf', acceptedFormats: ['pdf'], route: '/tools/pdf/unlock' },
  { id: 'pdf-protect', title: 'Protect PDF', description: 'Add a password and strong encryption to protect your PDF', icon: '🔒', category: 'pdf', acceptedFormats: ['pdf'], route: '/tools/pdf/protect' },
  { id: 'pdf-sign', title: 'Sign & Fill PDF', description: 'Draw, type, or upload signatures and fill interactive PDF forms with cryptographic security', icon: '✍️', category: 'pdf', acceptedFormats: ['pdf'], route: '/tools/pdf/sign', isNew: true },
  { id: 'pdf-redact', title: 'Redact & Mask PII', description: 'Detect and permanently burn out credit cards, SSN, PAN, Aadhaar, and sensitive data', icon: '🛡️', category: 'pdf', acceptedFormats: ['pdf'], route: '/tools/pdf/redact', isNew: true },
  { id: 'pdf-compare', title: 'Compare PDF', description: 'Compare two PDF documents side-by-side to highlight differences', icon: '📖', category: 'pdf', acceptedFormats: ['pdf'], route: '/tools/pdf/compare' },

  // Additional PDF Operations & Enterprise Tools
  { id: 'batch-converter', title: 'Batch File Converter', description: 'Convert up to 50 files simultaneously in parallel and download as a ZIP bundle', icon: '📦', category: 'pdf', acceptedFormats: ['pdf', 'docx', 'jpg', 'jpeg', 'png', 'webp'], route: '/tools/batch-converter', isNew: true },
  { id: 'pdf-to-md', title: 'PDF to Markdown', description: 'Convert PDF to clean Markdown text', icon: '📝', category: 'pdf', acceptedFormats: ['pdf'], route: '/tools/pdf/convert?op=to_md' },
  { id: 'pdf-to-txt', title: 'PDF to TXT', description: 'Extract plain text from PDF files', icon: '📝', category: 'pdf', acceptedFormats: ['pdf'], route: '/tools/pdf/convert?op=to_txt' },

  // Image Tools (Organized according to Image Converter menu: Convert Images, Modify & Transform, Optimize & Extract)
  { id: 'image-convert', title: 'Image Converter', description: 'Convert between PNG, JPG, WEBP, GIF, and BMP formats', icon: '🔄', category: 'image', acceptedFormats: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'], route: '/tools/image/convert', isNew: true },
  { id: 'convert-to-jpg', title: 'Convert to JPG', description: 'Convert PNG, WebP or HEIC to JPG format', icon: '🖼️', category: 'image', acceptedFormats: ['png', 'webp', 'heic', 'bmp', 'gif'], route: '/tools/image/convert?to=jpg' },
  { id: 'convert-to-png', title: 'Convert to PNG', description: 'Convert to transparent lossless PNG format', icon: '🖼️', category: 'image', acceptedFormats: ['jpg', 'jpeg', 'webp', 'bmp', 'gif'], route: '/tools/image/convert?to=png' },
  { id: 'convert-to-webp', title: 'Convert to WEBP', description: 'Modern high-compression WebP format for fast web delivery', icon: '⚡', category: 'image', acceptedFormats: ['jpg', 'jpeg', 'png', 'gif', 'bmp'], route: '/tools/image/convert?to=webp' },
  { id: 'convert-images-to-pdf', title: 'Images to PDF', description: 'Combine multiple pictures into a single PDF document', icon: '📑', category: 'image', acceptedFormats: ['jpg', 'jpeg', 'png', 'webp'], route: '/tools/pdf/images-to-pdf' },
  { id: 'image-resize', title: 'Resize Image', description: 'Scale dimensions by pixels or ratio', icon: '📐', category: 'image', acceptedFormats: ['jpg', 'jpeg', 'png', 'webp'], route: '/tools/image/resize' },
  { id: 'image-crop', title: 'Crop Image', description: 'Trim and frame with custom aspect ratios', icon: '✂️', category: 'image', acceptedFormats: ['jpg', 'jpeg', 'png', 'webp', 'bmp'], route: '/tools/image/crop' },
  { id: 'image-rotate', title: 'Rotate Image', description: 'Rotate portrait and landscape angles', icon: '↩️', category: 'image', acceptedFormats: ['jpg', 'jpeg', 'png', 'webp'], route: '/tools/image/rotate' },
  { id: 'image-compress', title: 'Compress Image', description: 'Shrink file size without visible loss', icon: '🗜️', category: 'image', acceptedFormats: ['jpg', 'jpeg', 'png', 'webp'], route: '/tools/image/compress' },
  { id: 'ocr-image', title: 'OCR Image', description: 'Extract text from screenshots and photos', icon: '👁️', category: 'image', acceptedFormats: ['jpg', 'jpeg', 'png', 'webp'], route: '/tools/ocr' },
  { id: 'batch-image-converter', title: 'Batch Converter', description: 'Convert up to 50 files in parallel', icon: '📦', category: 'image', acceptedFormats: ['jpg', 'jpeg', 'png', 'webp', 'pdf', 'docx'], route: '/tools/batch-converter' },
  { id: 'exam-photo-signature', title: 'Exam Photo & Signature', description: 'Resize & format passport photos and signatures to exact dimensions & KB brackets for UPSC, SSC, IBPS, GATE, RRB, and Passports', icon: '🎓', category: 'image', acceptedFormats: ['jpg', 'jpeg', 'png', 'webp', 'bmp'], route: '/tools/image/exam-resizer', isNew: true },

  // Audio Tools
  { id: 'audio-merge', title: 'Audio Merger', description: 'Combine multiple audio tracks into a single unified file', icon: '🔗', category: 'audio', acceptedFormats: ['mp3', 'wav', 'aac', 'ogg', 'flac', 'm4a'], route: '/tools/audio/merge', isNew: true },
  { id: 'mp3-cutter', title: 'MP3 Cutter', description: 'Cut and trim audio files with precision', icon: '🎵', category: 'audio', acceptedFormats: ['mp3', 'wav', 'aac', 'ogg'], route: '/tools/audio/cut' },
  { id: 'audio-convert', title: 'Audio Converter', description: 'Convert audio between MP3, WAV, AAC formats', icon: '🔊', category: 'audio', acceptedFormats: ['mp3', 'wav', 'aac', 'ogg', 'flac'], route: '/tools/audio/convert' },
  { id: 'audio-compress', title: 'Audio Compressor', description: 'Reduce audio file size', icon: '🗜️', category: 'audio', acceptedFormats: ['mp3', 'wav', 'aac'], route: '/tools/audio/compress' },
  { id: 'extract-audio', title: 'Extract Audio', description: 'Extract audio track from any video file', icon: '🎙️', category: 'audio', acceptedFormats: ['mp4', 'mov', 'avi', 'mkv', 'webm'], route: '/tools/audio/extract' },

  // Video Tools
  { id: 'video-merge', title: 'Video Merger', description: 'Combine multiple video clips into one cohesive video', icon: '🔗', category: 'video', acceptedFormats: ['mp4', 'mov', 'avi', 'mkv', 'webm'], route: '/tools/video/merge', isNew: true },
  { id: 'video-convert', title: 'Video Converter', description: 'Convert video between MP4, WebM, AVI, MOV, and MKV', icon: '🔄', category: 'video', acceptedFormats: ['mp4', 'mov', 'avi', 'mkv', 'webm', 'flv'], route: '/tools/video/convert', isNew: true },
  { id: 'video-cutter', title: 'Video Cutter', description: 'Cut and trim video clips with ease', icon: '🎬', category: 'video', acceptedFormats: ['mp4', 'mov', 'avi', 'mkv', 'webm'], route: '/tools/video/cut' },
  { id: 'video-compress', title: 'Video Compressor', description: 'Compress videos to smaller file sizes', icon: '🗜️', category: 'video', acceptedFormats: ['mp4', 'mov', 'avi', 'mkv'], route: '/tools/video/compress' },
  { id: 'video-to-mp3', title: 'Video to MP3', description: 'Extract MP3 audio from video files', icon: '🎵', category: 'video', acceptedFormats: ['mp4', 'mov', 'avi', 'mkv', 'webm'], route: '/tools/video/extract-audio' },
  { id: 'video-to-gif', title: 'Video to GIF', description: 'Convert video clips to animated GIFs', icon: '🎆', category: 'video', acceptedFormats: ['mp4', 'mov', 'webm'], route: '/tools/video/to-gif' },

  // OCR & Transcription
  { id: 'ocr', title: 'OCR Text Extractor', description: 'Extract text from scanned PDFs and images', icon: '👁️', category: 'ocr', acceptedFormats: ['pdf', 'jpg', 'jpeg', 'png', 'tiff'], route: '/tools/ocr' },
  { id: 'transcribe', title: 'Audio Transcription', description: 'Convert speech to text using Whisper AI', icon: '🎙️', category: 'ai', acceptedFormats: ['mp3', 'wav', 'mp4', 'mov'], route: '/tools/transcribe', isPremium: true },

  // AI Tools
  { id: 'ai-analyzer', title: 'AI Document Analyser', description: 'Split-view document reader, automatic summarizer and Q&A assistant', icon: '✨', category: 'ai', acceptedFormats: ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'docx', 'txt'], route: '/tools/ai/analyzer', isNew: true },
  { id: 'ai-summarize', title: 'AI Summarizer', description: 'Generate intelligent summaries of any document', icon: '🤖', category: 'ai', acceptedFormats: ['pdf', 'docx', 'txt', 'png', 'jpg'], route: '/tools/ai/summarize' },
  { id: 'ask-document', title: 'Ask Your Document', description: 'Chat with your documents using AI (RAG)', icon: '💬', category: 'ai', acceptedFormats: ['pdf', 'docx', 'txt'], route: '/tools/ai/ask-document', isPremium: true, isNew: true },
  { id: 'invoice-ai', title: 'Invoice AI', description: 'Extract structured data from invoices automatically', icon: '🧾', category: 'ai', acceptedFormats: ['pdf', 'jpg', 'jpeg', 'png'], route: '/tools/ai/invoice', isPremium: true, isNew: true },
  { id: 'resume-ai', title: 'Resume AI', description: 'Analyze resumes and match with job descriptions', icon: '📋', category: 'ai', acceptedFormats: ['pdf', 'docx'], route: '/tools/ai/resume', isPremium: true, isNew: true },
  { id: 'ai-translate', title: 'AI Translator', description: 'Translate documents into 10+ languages', icon: '🌐', category: 'ai', acceptedFormats: ['pdf', 'docx', 'txt'], route: '/tools/ai/translate', isPremium: true },
  { id: 'ai-classify', title: 'Document Classifier', description: 'Automatically classify document types with AI', icon: '🏷️', category: 'ai', acceptedFormats: ['pdf', 'docx', 'txt', 'jpg'], route: '/tools/ai/classify', isNew: true },

  // Social Media Tools
  { id: 'social-media-downloader', title: 'Social Media Downloader', description: 'Download videos, photos, audio, and reels from Instagram, YouTube, TikTok, Twitter, Facebook, and 100+ more sites.', icon: '⬇️', category: 'social', acceptedFormats: ['url'], route: '/tools/social', isNew: true },
];

export const TOOL_CATEGORIES = [
  { id: 'all', label: 'All Tools', icon: '⚡' },
  { id: 'pdf', label: 'PDF', icon: '📄' },
  { id: 'document', label: 'Document', icon: '📝' },
  { id: 'image', label: 'Images', icon: '🖼️' },
  { id: 'audio', label: 'Audio', icon: '🎵' },
  { id: 'video', label: 'Video', icon: '🎬' },
  { id: 'social', label: 'Social Media', icon: '📱' },
  { id: 'ai', label: 'AI Tools', icon: '🤖' },
  { id: 'ocr', label: 'OCR', icon: '👁️' },
];

export const searchTools = (query: string): ToolCard[] => {
  if (!query.trim()) return ALL_TOOLS;
  const q = query.toLowerCase();
  return ALL_TOOLS.filter(
    (t) =>
      t.title.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      t.category.includes(q) ||
      t.acceptedFormats.some((f) => f.includes(q))
  );
};

export const getToolsByCategory = (category: string): ToolCard[] => {
  const cat = category === 'images' ? 'image' : category;
  if (cat === 'all') return ALL_TOOLS;
  return ALL_TOOLS.filter((t) => t.category === cat);
};

export const filterTools = (category: string, query: string): ToolCard[] => {
  const tools = getToolsByCategory(category);
  if (!query.trim()) return tools;
  const q = query.toLowerCase();
  return tools.filter(
    (t) =>
      t.title.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      t.category.includes(q) ||
      t.acceptedFormats.some((f) => f.includes(q))
  );
};

export const getCategoryCounts = (): Record<string, number> => {
  const counts: Record<string, number> = {
    all: ALL_TOOLS.length,
  };
  for (const cat of TOOL_CATEGORIES) {
    if (cat.id !== 'all') {
      counts[cat.id] = getToolsByCategory(cat.id).length;
    }
  }
  return counts;
};

export const getCategorySearchHint = (catId: string): string => {
  switch (catId) {
    case 'pdf':
      return 'Merge, Split, Sign, Compress';
    case 'document':
      return 'Word, Excel, PowerPoint';
    case 'image':
      return 'Convert, JPG, PNG, WEBP, Resize, Crop';
    case 'audio':
      return 'MP3 Cutter, Convert, Compress';
    case 'video':
      return 'Cut, Compress, MP3, GIF';
    case 'social':
      return 'Instagram, Video URL';
    case 'ai':
      return 'Analyzer, Summarize, Ask Document';
    case 'ocr':
      return 'OCR, Scanned Text';
    default:
      return 'Merge, Convert, Sign, JPG, MP3';
  }
};

export interface CategoryPill {
  id: string;
  label: string;
}

export const CATEGORY_PILLS: CategoryPill[] = [
  { id: 'all', label: 'All' },
  { id: 'workflows', label: 'Workflows' },
  { id: 'organize', label: 'Organize PDF' },
  { id: 'optimize', label: 'Optimize PDF' },
  { id: 'convert', label: 'Convert PDF' },
  { id: 'edit', label: 'Edit PDF' },
  { id: 'security', label: 'PDF Security' },
  { id: 'intelligence', label: 'PDF Intelligence' },
  { id: 'images', label: 'Image Tools' },
  { id: 'media', label: 'Audio & Video' },
  { id: 'social', label: 'Social Media' },
];

export const getFilteredToolsByPill = (tools: ToolCard[], categoryId: string): ToolCard[] => {
  switch (categoryId) {
    case 'workflows':
      return tools.filter((t) =>
        ['batch-converter', 'convert-images-to-pdf', 'pdf-merge', 'pdf-split'].includes(t.id)
      );
    case 'organize':
      return tools.filter((t) =>
        ['pdf-merge', 'pdf-split', 'pdf-add-pages', 'pdf-rotate', 'pdf-extract', 'pdf-remove', 'pdf-add-page-numbers', 'convert-images-to-pdf'].includes(t.id)
      );
    case 'optimize':
      return tools.filter((t) =>
        t.id.includes('compress') || t.title.toLowerCase().includes('compress')
      );
    case 'convert':
      return tools.filter(
        (t) =>
          t.id.includes('convert') ||
          t.id.includes('-to-') ||
          t.title.toLowerCase().includes('to ') ||
          t.title.toLowerCase().includes('convert')
      );
    case 'edit':
      return tools.filter((t) =>
        ['pdf-sign', 'pdf-watermark', 'pdf-add-pages', 'pdf-add-page-numbers'].includes(t.id)
      );
    case 'security':
      return tools.filter((t) =>
        ['pdf-sign', 'pdf-redact', 'pdf-protect', 'pdf-unlock'].includes(t.id)
      );
    case 'intelligence':
    case 'ai':
      return tools.filter((t) => t.category === 'ai' || t.category === 'ocr');
    case 'images':
    case 'image':
      return tools.filter((t) => t.category === 'image');
    case 'media':
    case 'audio':
    case 'video':
      return tools.filter((t) => t.category === 'audio' || t.category === 'video');
    case 'social':
      return tools.filter((t) => t.category === 'social');
    case 'pdf':
      return tools.filter((t) => t.category === 'pdf' || t.category === 'document');
    case 'all':
    default:
      return tools;
  }
};

export const SUBSCRIPTION_PLANS = [
  {
    id: 'free',
    name: 'Free',
    price: 0,
    currency: 'INR',
    period: 'monthly' as const,
    features: [
      { label: '10 conversions / month', included: true },
      { label: '500MB storage', included: true },
      { label: 'PDF tools', included: true },
      { label: 'Image tools', included: true },
      { label: 'AI tools', included: false },
      { label: 'Batch processing', included: false },
      { label: 'Priority support', included: false },
    ],
    limits: { conversions_per_month: 10, storage_gb: 0.5, ai_requests_per_month: 0, max_file_size_mb: 10, batch_processing: false, api_access: false },
  },
  {
    id: 'student',
    name: 'Student',
    price: 9,
    originalPrice: 99,
    currency: 'INR',
    period: 'monthly' as const,
    features: [
      { label: '100 conversions / month', included: true },
      { label: '5GB storage', included: true },
      { label: 'All file tools', included: true },
      { label: '50 AI requests / month', included: true },
      { label: 'Batch processing', included: false },
      { label: 'Priority support', included: false },
      { label: 'API access', included: false },
    ],
    limits: { conversions_per_month: 100, storage_gb: 5, ai_requests_per_month: 50, max_file_size_mb: 50, batch_processing: false, api_access: false },
  },
  {
    id: 'pro',
    name: 'Pro',
    price: 499,
    currency: 'INR',
    period: 'monthly' as const,
    features: [
      { label: '1000 conversions / month', included: true },
      { label: '25GB storage', included: true },
      { label: 'All file tools', included: true },
      { label: '500 AI requests / month', included: true },
      { label: 'Batch processing', included: true },
      { label: 'Priority support', included: true },
      { label: 'API access', included: false },
    ],
    limits: { conversions_per_month: 1000, storage_gb: 25, ai_requests_per_month: 500, max_file_size_mb: 200, batch_processing: true, api_access: false },
  },
  {
    id: 'business',
    name: 'Business',
    price: 1999,
    currency: 'INR',
    period: 'monthly' as const,
    features: [
      { label: 'Unlimited conversions', included: true },
      { label: '100GB storage', included: true },
      { label: 'All tools + AI', included: true },
      { label: 'Unlimited AI requests', included: true },
      { label: 'Batch processing', included: true },
      { label: 'Priority support', included: true },
      { label: 'API access', included: true },
    ],
    limits: { conversions_per_month: -1, storage_gb: 100, ai_requests_per_month: -1, max_file_size_mb: 500, batch_processing: true, api_access: true },
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: 4999,
    currency: 'INR',
    period: 'monthly' as const,
    features: [
      { label: 'Unlimited conversions', included: true },
      { label: '200GB secure storage', included: true },
      { label: 'All file tools + Advanced AI', included: true },
      { label: '25,000 AI requests / month', included: true },
      { label: 'Unlimited batch processing', included: true },
      { label: 'Dedicated 24/7 priority support', included: true },
      { label: 'Full API & Webhook access', included: true },
    ],
    limits: { conversions_per_month: -1, storage_gb: 200, ai_requests_per_month: 25000, max_file_size_mb: 2000, batch_processing: true, api_access: true },
  },
];
