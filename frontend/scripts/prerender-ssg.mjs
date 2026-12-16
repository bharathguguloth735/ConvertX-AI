/**
 * ConvertXAI — Static Site Generation (SSG) Pre-render Engine
 * Generates static, SEO-optimized HTML pages with unique metadata, single
 * self-referencing canonical links, OpenGraph, Twitter Card, Schema.org JSON-LD,
 * and semantic HTML navigation for public routes.
 * Ensures search engine crawlers (Googlebot, Bingbot) and social scrapers
 * receive complete semantic metadata without relying on client-side JS execution.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '../dist');
const templatePath = path.join(distDir, 'index.html');

export const FALLBACK_SITE_URL = 'https://convertx-ai.vercel.app';

export function getSiteUrl() {
  const raw = process.env.VITE_SITE_URL || process.env.SITE_URL || FALLBACK_SITE_URL;
  return raw.trim().replace(/\/+$/, '');
}

const ROUTES = [
  // Core Pages
  {
    path: '/',
    title: 'ConvertXAI - Convert • Edit • Cut • Compress • Understand',
    description: 'ConvertXAI is the free all-in-one AI workspace to convert, merge, split, compress, edit, OCR, and analyze PDF, Word, image, audio, and video files.',
    keywords: 'ConvertXAI, free online file converter, PDF converter, PDF editor, video compressor, mp3 cutter, AI document analysis, OCR',
    heading: 'The All-in-One AI Workspace to Convert, Edit & Perfect Any File',
    subheading: 'Free, fast & private online file processing across 80+ formats with automatic 2-hour file deletion.',
  },
  {
    path: '/tools',
    title: 'ConvertXAI - All Free Online PDF, Image, Audio, Video & AI Tools',
    description: 'Browse all ConvertXAI online tools to convert, merge, split, compress, edit, OCR, transcribe, and analyze PDF, Word, Excel, image, audio, and video files.',
    keywords: 'online tools, convert pdf, merge pdf, compress video, cut audio, free converters, ConvertXAI',
    heading: 'All-in-One Online Conversion & AI File Tools',
    subheading: 'Choose from specialized tools across PDF, images, audio, video, OCR, and AI document analysis.',
  },
  {
    path: '/pricing',
    title: 'ConvertXAI - Free Plan, Student Offer & Pro Pricing',
    description: 'Start free with ConvertXAI or upgrade for higher file limits, batch processing, REST API access, and priority AI document workflows.',
    keywords: 'ConvertXAI pricing, student discount, file conversion plans',
    heading: 'Simple, Transparent Pricing',
    subheading: 'Get started free or unlock larger quotas, batch ZIP downloads, and priority AI tools.',
  },
  {
    path: '/about',
    title: 'ConvertXAI - About Our AI Document & Media Platform',
    description: 'Learn how ConvertXAI delivers fast, private, zero-hassle document conversion, PDF editing, and AI file intelligence.',
    keywords: 'about ConvertXAI, file conversion platform, document privacy',
    heading: 'About ConvertXAI',
    subheading: 'Built for fast, reliable, privacy-first file conversion and AI document understanding.',
  },
  {
    path: '/blog',
    title: 'ConvertXAI - Guides & File Workflow Blog',
    description: 'Read tutorials, productivity tips, and engineering guides for PDF workflows, image optimization, OCR, and AI document processing.',
    keywords: 'ConvertXAI blog, pdf guides, file conversion tutorials, ocr tips',
    heading: 'ConvertXAI Blog & Guides',
    subheading: 'Tips and tutorials for smarter PDF, media, and AI document workflows.',
  },
  {
    path: '/contact',
    title: 'ConvertXAI - Contact & Support',
    description: 'Contact the ConvertXAI team for support, feedback, enterprise inquiries, or partnership questions.',
    keywords: 'contact ConvertXAI, customer support, help',
    heading: 'Contact ConvertXAI',
    subheading: 'Reach our support team for questions, bug reports, or business inquiries.',
  },
  {
    path: '/help',
    title: 'ConvertXAI - Help Center & FAQs',
    description: 'Find answers on supported file formats, privacy, automatic 2-hour deletion, PDF security, and using ConvertXAI tools.',
    keywords: 'ConvertXAI help center, faq, file conversion support',
    heading: 'ConvertXAI Help Center',
    subheading: 'Frequently asked questions and troubleshooting guides for every tool.',
  },
  {
    path: '/careers',
    title: 'ConvertXAI - Careers',
    description: 'Explore career opportunities and engineering culture at ConvertXAI.',
    keywords: 'ConvertXAI careers, jobs, ai engineering',
    heading: 'Careers at ConvertXAI',
    subheading: 'Build fast, accessible AI file and media tools used around the world.',
  },
  {
    path: '/docs',
    title: 'ConvertXAI - Developer API & Documentation',
    description: 'Integrate ConvertXAI file conversion, PDF processing, OCR, and AI analysis into your applications.',
    keywords: 'developer api, rest api, file conversion api, ConvertXAI docs',
    heading: 'Developer API Documentation',
    subheading: 'Programmatic document conversion, media processing, and AI extraction workflows.',
  },

  // PDF Tools
  {
    path: '/tools/pdf/convert',
    title: 'ConvertXAI - Universal PDF Converter Online Free',
    description: 'Convert PDF files to Word, Excel, PowerPoint, JPG, PNG, Markdown, and Text — or convert documents to PDF online for free.',
    keywords: 'pdf converter, convert pdf online, free pdf converter, ConvertXAI',
    heading: 'Universal PDF Converter',
    subheading: 'Convert documents to and from PDF with accurate formatting and layout preservation.',
  },
  {
    path: '/tools/pdf/compress',
    title: 'ConvertXAI - Compress PDF Online Free Without Losing Quality',
    description: 'Reduce PDF file size cleanly while keeping text sharp and images clear. Free online PDF compressor with instant download.',
    keywords: 'compress pdf, reduce pdf size, shrink pdf online free',
    heading: 'Compress PDF Online',
    subheading: 'Shrink large PDF documents while preserving crisp text and readable graphics.',
  },
  {
    path: '/tools/pdf/merge',
    title: 'ConvertXAI - Merge PDF Files Online Free',
    description: 'Combine multiple PDF documents into a single ordered PDF file quickly in your browser for free.',
    keywords: 'merge pdf, combine pdf files, join pdf online free',
    heading: 'Merge PDF Files',
    subheading: 'Combine multiple PDFs into one clean document in seconds.',
  },
  {
    path: '/tools/pdf/split',
    title: 'ConvertXAI - Split PDF Pages Online Free',
    description: 'Split a PDF into separate page ranges or extract individual pages online without watermarks.',
    keywords: 'split pdf, separate pdf pages, pdf splitter online free',
    heading: 'Split PDF Pages',
    subheading: 'Divide large PDF documents into custom page ranges or individual files.',
  },
  {
    path: '/tools/pdf/to-word',
    title: 'ConvertXAI - PDF to Word (DOCX) Converter Online Free',
    description: 'Convert PDF files into editable Microsoft Word (DOCX) documents with preserved paragraphs and tables.',
    keywords: 'pdf to word, pdf to docx, convert pdf to editable word online',
    heading: 'PDF to Word Converter',
    subheading: 'Turn static PDFs into cleanly formatted, editable DOCX documents.',
  },
  {
    path: '/tools/pdf/to-excel',
    title: 'ConvertXAI - PDF to Excel (XLSX) Converter Online Free',
    description: 'Extract tables from PDF documents directly into editable Excel (XLSX) spreadsheets online for free.',
    keywords: 'pdf to excel, pdf to xlsx, extract pdf table to excel',
    heading: 'PDF to Excel Converter',
    subheading: 'Extract tabular data from PDFs into structured Excel workbooks.',
  },
  {
    path: '/tools/pdf/to-powerpoint',
    title: 'ConvertXAI - PDF to PowerPoint (PPTX) Converter Online Free',
    description: 'Convert PDF slides and decks into editable PowerPoint (PPTX) presentations online for free.',
    keywords: 'pdf to powerpoint, pdf to pptx, convert pdf to slides',
    heading: 'PDF to PowerPoint Converter',
    subheading: 'Transform PDF pages into editable PowerPoint presentation slides.',
  },
  {
    path: '/tools/pdf/to-jpg',
    title: 'ConvertXAI - PDF to JPG Converter Online Free',
    description: 'Convert PDF pages into crisp high-resolution JPG images online for free.',
    keywords: 'pdf to jpg, pdf to image, save pdf pages as jpg',
    heading: 'PDF to JPG Converter',
    subheading: 'Render every PDF page into clear JPG images in seconds.',
  },
  {
    path: '/tools/pdf/to-md',
    title: 'ConvertXAI - PDF to Markdown Converter Online Free',
    description: 'Convert PDF documents into clean Markdown (.md) text with headings, lists, and code structure.',
    keywords: 'pdf to markdown, pdf to md, convert pdf text for llm',
    heading: 'PDF to Markdown Converter',
    subheading: 'Convert PDFs into clean, structured Markdown for docs and AI workflows.',
  },
  {
    path: '/tools/pdf/to-txt',
    title: 'ConvertXAI - PDF to Text (TXT) Converter Online Free',
    description: 'Extract clean plain text (.txt) from any PDF file quickly and privately online.',
    keywords: 'pdf to txt, extract text from pdf, pdf to plain text',
    heading: 'PDF to Text Converter',
    subheading: 'Extract plain UTF-8 text from PDF documents effortlessly.',
  },
  {
    path: '/tools/pdf/rotate',
    title: 'ConvertXAI - Rotate PDF Pages Online Free',
    description: 'Rotate upside-down or sideways PDF pages 90, 180, or 270 degrees permanently.',
    keywords: 'rotate pdf, turn pdf pages, fix sideways pdf',
    heading: 'Rotate PDF Pages',
    subheading: 'Fix orientation across selected or all PDF pages in one click.',
  },
  {
    path: '/tools/pdf/watermark',
    title: 'ConvertXAI - Add Watermark to PDF Online Free',
    description: 'Stamp custom text watermarks with adjustable opacity, rotation, and font size onto PDF pages.',
    keywords: 'watermark pdf, add watermark to pdf, stamp pdf online',
    heading: 'Watermark PDF',
    subheading: 'Protect and brand documents with custom text watermarks.',
  },
  {
    path: '/tools/pdf/protect',
    title: 'ConvertXAI - Protect PDF with Password Online Free',
    description: 'Encrypt and password-protect PDF documents with AES security online for free.',
    keywords: 'protect pdf, password protect pdf, encrypt pdf online',
    heading: 'Protect PDF with Password',
    subheading: 'Lock confidential PDF documents with strong password encryption.',
  },
  {
    path: '/tools/pdf/unlock',
    title: 'ConvertXAI - Unlock Password-Protected PDF Online Free',
    description: 'Remove password protection from authorized PDF documents quickly and safely online.',
    keywords: 'unlock pdf, remove pdf password, decrypt pdf online',
    heading: 'Unlock PDF',
    subheading: 'Remove password restrictions from your PDF documents cleanly.',
  },
  {
    path: '/tools/pdf/extract-pages',
    title: 'ConvertXAI - Extract Pages from PDF Online Free',
    description: 'Select and extract specific pages or ranges from any PDF into a new standalone PDF.',
    keywords: 'extract pdf pages, save selected pdf pages',
    heading: 'Extract PDF Pages',
    subheading: 'Pull only the pages you need into a fresh PDF document.',
  },
  {
    path: '/tools/pdf/remove-pages',
    title: 'ConvertXAI - Remove Pages from PDF Online Free',
    description: 'Delete unwanted pages from any PDF document online in seconds.',
    keywords: 'remove pdf pages, delete pages from pdf',
    heading: 'Remove PDF Pages',
    subheading: 'Cleanly remove unnecessary pages from your PDF.',
  },
  {
    path: '/tools/pdf/add-pages',
    title: 'ConvertXAI - Insert Pages into PDF Online Free',
    description: 'Insert new blank or uploaded PDF pages into an existing document at any position.',
    keywords: 'insert pages into pdf, add pages to pdf',
    heading: 'Add Pages to PDF',
    subheading: 'Insert additional PDF pages exactly where you need them.',
  },
  {
    path: '/tools/pdf/add-page-numbers',
    title: 'ConvertXAI - Add Page Numbers to PDF Online Free',
    description: 'Number PDF pages automatically with customizable format and position.',
    keywords: 'add page numbers pdf, number pdf pages online',
    heading: 'Add Page Numbers to PDF',
    subheading: 'Insert clean page numbering across your PDF document.',
  },
  {
    path: '/tools/pdf/images-to-pdf',
    title: 'ConvertXAI - Images to PDF Converter Online Free',
    description: 'Convert JPG, PNG, WebP, and HEIC images into a single ordered PDF file online.',
    keywords: 'images to pdf, jpg to pdf, png to pdf, photo to pdf',
    heading: 'Images to PDF Converter',
    subheading: 'Turn photos and screenshots into a single shareable PDF.',
  },
  {
    path: '/tools/pdf/repair',
    title: 'ConvertXAI - Repair Corrupted PDF Files Online Free',
    description: 'Recover readable pages and structure from damaged or corrupted PDF documents online.',
    keywords: 'repair pdf, fix corrupted pdf, recover damaged pdf',
    heading: 'Repair PDF',
    subheading: 'Rebuild and recover damaged PDF documents.',
  },
  {
    path: '/tools/pdf/crop',
    title: 'ConvertXAI - Crop PDF Margins Online Free',
    description: 'Trim extra margins and crop PDF page dimensions cleanly online.',
    keywords: 'crop pdf, trim pdf margins, resize pdf canvas',
    heading: 'Crop PDF',
    subheading: 'Trim margins and resize PDF viewports with precision.',
  },
  {
    path: '/tools/pdf/scan',
    title: 'ConvertXAI - Document Scanner to PDF Online Free',
    description: 'Enhance photographed documents and save crisp, high-contrast scanned PDFs online.',
    keywords: 'scan to pdf, mobile document scanner, photo scan to pdf',
    heading: 'Scan to PDF',
    subheading: 'Clean up document photos and save them as crisp PDFs.',
  },
  {
    path: '/tools/pdf/organize',
    title: 'ConvertXAI - Organize, Reorder & Delete PDF Pages Free',
    description: 'Drag, reorder, rotate, and organize PDF pages visually right inside your browser.',
    keywords: 'organize pdf, reorder pdf pages, arrange pdf pages',
    heading: 'Organize PDF Pages',
    subheading: 'Reorder, rotate, and arrange PDF pages visually.',
  },
  {
    path: '/tools/pdf/edit',
    title: 'ConvertXAI - Online PDF Editor & Signer Free',
    description: 'Edit PDFs, add text, annotations, shapes, signatures, and fill forms online for free.',
    keywords: 'edit pdf, pdf editor online free, sign pdf, fill pdf form',
    heading: 'Edit & Sign PDF Online',
    subheading: 'Annotate, fill forms, add text, and e-sign PDF documents effortlessly.',
  },
  {
    path: '/tools/pdf/compare',
    title: 'ConvertXAI - Compare PDF Files Online Free',
    description: 'Compare two PDF document versions to spot text and content differences quickly.',
    keywords: 'compare pdf, pdf diff, check pdf changes',
    heading: 'Compare PDF Documents',
    subheading: 'Highlight differences between two PDF versions side by side.',
  },

  // Image Tools
  {
    path: '/tools/image/convert',
    title: 'ConvertXAI - Free Online Image Converter (JPG, PNG, WebP)',
    description: 'Convert images seamlessly between PNG, JPG, WebP, GIF, BMP, and TIFF online for free.',
    keywords: 'image converter, png to jpg, webp to png, convert image online',
    heading: 'Image Format Converter',
    subheading: 'Convert between PNG, JPG, WebP, and more with high visual fidelity.',
  },
  {
    path: '/tools/image/compress',
    title: 'ConvertXAI - Compress Images Online Free',
    description: 'Shrink JPG, PNG, and WebP file sizes without noticeable loss in clarity.',
    keywords: 'compress image, image optimizer, reduce photo size online',
    heading: 'Compress Images Online',
    subheading: 'Cut image file sizes for faster web uploads and sharing.',
  },
  {
    path: '/tools/image/resize',
    title: 'ConvertXAI - Resize Images Online Free',
    description: 'Resize photos and graphics to exact pixel dimensions or aspect ratios in seconds.',
    keywords: 'resize image, change image dimensions, scale photo online',
    heading: 'Resize Images Online',
    subheading: 'Adjust width, height, and aspect ratio cleanly.',
  },
  {
    path: '/tools/image/crop',
    title: 'ConvertXAI - Crop Images Online Free',
    description: 'Crop photos and graphics precisely in your browser with zero quality loss.',
    keywords: 'crop image, trim photo online, free image cropper',
    heading: 'Crop Images Online',
    subheading: 'Frame and crop photos with custom aspect presets.',
  },
  {
    path: '/tools/image/rotate',
    title: 'ConvertXAI - Rotate & Flip Images Online Free',
    description: 'Rotate and flip images cleanly without re-uploading or losing sharpness.',
    keywords: 'rotate image, flip image horizontally, fix photo orientation',
    heading: 'Rotate Images',
    subheading: 'Fix photo rotation and orientation instantly.',
  },
  {
    path: '/tools/image/exam-resizer',
    title: 'ConvertXAI - Exam & Passport Photo Resizer Online Free',
    description: 'Resize photos and signatures to exact KB limits and dimensions for UPSC, SSC, JEE, NEET, and passport forms.',
    keywords: 'exam photo resizer, resize photo in kb, signature resizer, passport photo size',
    heading: 'Exam & Form Photo Resizer',
    subheading: 'Hit exact pixel and KB requirements for official exam and ID portals.',
  },
  {
    path: '/tools/social',
    title: 'ConvertXAI - Social Media Image Size Converter Free',
    description: 'Crop and export images tailored for Instagram, YouTube thumbnails, LinkedIn, and X.',
    keywords: 'social media image resizer, youtube thumbnail size, instagram cropper',
    heading: 'Social Media Asset Resizer',
    subheading: 'Export crisp images sized for every social platform.',
  },

  // Audio Tools
  {
    path: '/tools/audio/convert',
    title: 'ConvertXAI - Free Online Audio Converter (MP3, WAV, AAC, OGG)',
    description: 'Convert audio recordings and tracks between MP3, WAV, M4A, OGG, and FLAC online.',
    keywords: 'audio converter, wav to mp3, m4a to mp3, convert audio online',
    heading: 'Audio Format Converter',
    subheading: 'Convert tracks between MP3, WAV, AAC, OGG, and FLAC cleanly.',
  },
  {
    path: '/tools/audio/compress',
    title: 'ConvertXAI - Compress Audio Files Online Free',
    description: 'Reduce MP3 and WAV audio file sizes cleanly while keeping voice and music clear.',
    keywords: 'compress audio, reduce mp3 size, shrink audio file',
    heading: 'Compress Audio',
    subheading: 'Make long recordings and audio clips lightweight to share.',
  },
  {
    path: '/tools/audio/merge',
    title: 'ConvertXAI - Merge Audio Files Online Free',
    description: 'Combine multiple audio clips or songs into one seamless MP3 or WAV track.',
    keywords: 'merge audio, join mp3 files, combine audio clips',
    heading: 'Merge Audio Files',
    subheading: 'Stitch multiple audio tracks together seamlessly.',
  },
  {
    path: '/tools/audio/cut',
    title: 'ConvertXAI - Cut & Trim Audio Online Free',
    description: 'Trim MP3, WAV, and voice clips to exact timestamps online for free.',
    keywords: 'cut audio, trim mp3, ringtone maker online',
    heading: 'Cut & Trim Audio',
    subheading: 'Extract exact audio segments quickly without installing software.',
  },

  // Video Tools
  {
    path: '/tools/video/convert',
    title: 'ConvertXAI - Free Online Video Converter (MP4, WebM, MOV)',
    description: 'Convert videos between MP4, WebM, MOV, MKV, and AVI online quickly.',
    keywords: 'video converter, mov to mp4, webm to mp4, convert video online',
    heading: 'Video Format Converter',
    subheading: 'Convert video clips to widely compatible MP4, WebM, or MOV.',
  },
  {
    path: '/tools/video/compress',
    title: 'ConvertXAI - Compress Video Files Online Free',
    description: 'Reduce MP4 and MOV video file sizes for WhatsApp, Discord, email, and web.',
    keywords: 'compress video, reduce mp4 size, video compressor online',
    heading: 'Compress Video Online',
    subheading: 'Cut video file size cleanly while preserving clear playback.',
  },
  {
    path: '/tools/video/merge',
    title: 'ConvertXAI - Merge Video Clips Online Free',
    description: 'Combine multiple video clips into one continuous MP4 video online.',
    keywords: 'merge video, combine mp4 clips, join videos online',
    heading: 'Merge Video Clips',
    subheading: 'Join multiple clips into a single seamless video.',
  },
  {
    path: '/tools/video/cut',
    title: 'ConvertXAI - Trim & Cut Video Clips Online Free',
    description: 'Trim start and end points of MP4 or MOV clips quickly in your browser.',
    keywords: 'cut video, trim video online, mp4 trimmer free',
    heading: 'Trim & Cut Video',
    subheading: 'Clip out the exact video moments you want to keep.',
  },
  {
    path: '/tools/video/extract-audio',
    title: 'ConvertXAI - Extract Audio (MP3) from Video Online Free',
    description: 'Extract clean MP3 or WAV audio tracks directly from MP4 and MOV video files.',
    keywords: 'extract audio from video, mp4 to mp3, video to audio online',
    heading: 'Extract Audio from Video',
    subheading: 'Save crisp MP3 audio tracks from any video clip.',
  },
  {
    path: '/tools/video/to-gif',
    title: 'ConvertXAI - Video to GIF Converter Online Free',
    description: 'Convert short video clips into smooth animated GIFs online for free.',
    keywords: 'video to gif, mp4 to gif, create animated gif',
    heading: 'Video to GIF Converter',
    subheading: 'Turn short clips into shareable animated GIF loops.',
  },

  // AI & Utility Tools
  {
    path: '/tools/ai/analyzer',
    title: 'ConvertXAI - AI Document Analyzer & Summarizer Free',
    description: 'Summarize long PDFs, extract key insights, and analyze documents instantly with ConvertXAI AI.',
    keywords: 'ai document analyzer, ai pdf summarizer, summarize pdf free',
    heading: 'AI Document Analyzer',
    subheading: 'Summarize lengthy documents and pull key insights in seconds.',
  },
  {
    path: '/tools/ai/ask',
    title: 'ConvertXAI - Chat & Ask Questions to Any PDF Free',
    description: 'Upload a PDF or document and ask AI questions to get cited, accurate answers immediately.',
    keywords: 'chat with pdf, ask pdf ai, document q&a online free',
    heading: 'Ask Your Document with AI',
    subheading: 'Query contracts, notes, and research papers with natural-language AI.',
  },
  {
    path: '/tools/ai/translate',
    title: 'ConvertXAI - AI Document Translator Free',
    description: 'Translate documents and PDFs across major languages while preserving context and clarity.',
    keywords: 'ai document translator, translate pdf online, free pdf translation',
    heading: 'AI Document Translator',
    subheading: 'Translate entire documents accurately into dozens of languages.',
  },
  {
    path: '/tools/ai/classify',
    title: 'ConvertXAI - AI Document Classifier & Tagger Free',
    description: 'Automatically categorize documents, detect file types, and extract structured tags with AI.',
    keywords: 'ai document classification, auto tag documents, document sorting',
    heading: 'AI Document Classifier',
    subheading: 'Automatically categorize and label uploaded documents.',
  },
  {
    path: '/tools/ai/invoice',
    title: 'ConvertXAI - AI Invoice & Receipt Data Extractor Free',
    description: 'Extract vendor names, line items, taxes, dates, and totals from PDF invoices automatically.',
    keywords: 'ai invoice extractor, parse pdf invoice, receipt data extraction',
    heading: 'AI Invoice Extractor',
    subheading: 'Extract structured line items and totals from invoices cleanly.',
  },
  {
    path: '/tools/ai/resume',
    title: 'ConvertXAI - AI Resume Analyzer & ATS Scorer Free',
    description: 'Get instant ATS compatibility scores, keyword suggestions, and resume feedback using AI.',
    keywords: 'ai resume checker, ats resume analyzer, resume feedback free',
    heading: 'AI Resume Analyzer',
    subheading: 'Review resume structure, keywords, and ATS readiness in seconds.',
  },
  {
    path: '/tools/ocr',
    title: 'ConvertXAI - Free Online OCR (Image & Scanned PDF to Text)',
    description: 'Recognize and extract searchable, editable text from scanned PDFs and photos using accurate OCR.',
    keywords: 'online ocr, scanned pdf to text, image to text converter free',
    heading: 'OCR — Image & Scanned PDF to Text',
    subheading: 'Turn scanned pages and photos into copyable, searchable text.',
  },
  {
    path: '/tools/transcribe',
    title: 'ConvertXAI - AI Audio & Video Transcription Free',
    description: 'Transcribe speech from recordings, lectures, and videos into accurate readable text.',
    keywords: 'audio to text, transcribe audio free, video speech to text',
    heading: 'AI Audio & Video Transcriber',
    subheading: 'Convert spoken audio and video files into clean transcripts.',
  },
  {
    path: '/tools/batch-converter',
    title: 'ConvertXAI - Batch File Converter Online Free',
    description: 'Convert multiple PDFs, documents, and images together in one batch and download them easily.',
    keywords: 'batch file converter, bulk pdf converter, convert multiple files',
    heading: 'Batch File Converter',
    subheading: 'Process multiple files together cleanly in a single workflow.',
  },

  // Legal Pages
  {
    path: '/privacy',
    title: 'ConvertXAI - Privacy Policy',
    description: 'Read how ConvertXAI handles files privately with encrypted transit and automatic 2-hour temporary file deletion.',
    keywords: 'ConvertXAI privacy policy, data protection, automatic file deletion',
    heading: 'Privacy Policy',
    subheading: 'How we protect your files and privacy across ConvertXAI.',
  },
  {
    path: '/terms',
    title: 'ConvertXAI - Terms of Service',
    description: 'Review ConvertXAI terms of service and acceptable usage policies.',
    keywords: 'ConvertXAI terms of service, user agreement',
    heading: 'Terms of Service',
    subheading: 'Terms governing use of ConvertXAI tools and accounts.',
  },
  {
    path: '/cancellation',
    title: 'ConvertXAI - Cancellation Policy',
    description: 'Learn how subscription renewals and cancellations work on ConvertXAI.',
    keywords: 'ConvertXAI cancellation policy, manage subscription',
    heading: 'Cancellation Policy',
    subheading: 'Information on cancelling paid plans cleanly at any time.',
  },
  {
    path: '/refund',
    title: 'ConvertXAI - Refund Policy',
    description: 'Read ConvertXAI refund eligibility and billing support terms.',
    keywords: 'ConvertXAI refund policy, billing help',
    heading: 'Refund Policy',
    subheading: 'Guidelines and eligibility for billing refunds.',
  },
  {
    path: '/cookies',
    title: 'ConvertXAI - Cookie Policy',
    description: 'Details on essential storage and cookies used by ConvertXAI.',
    keywords: 'ConvertXAI cookie policy, session storage',
    heading: 'Cookie Policy',
    subheading: 'How essential session storage and cookies keep ConvertXAI fast.',
  },
  {
    path: '/accessibility',
    title: 'ConvertXAI - Accessibility Statement',
    description: 'Our commitment to accessible, keyboard-friendly file conversion tools for everyone.',
    keywords: 'ConvertXAI accessibility, wcag commitment',
    heading: 'Accessibility Statement',
    subheading: 'Building inclusive document and media tools for all users.',
  },
];

function escapeAttr(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function generatePrerenderedHtml(templateHtml, route) {
  const siteUrl = getSiteUrl();
  const canonicalUrl = route.path === '/' ? `${siteUrl}/` : `${siteUrl}${route.path}`;
  let html = templateHtml;

  // 1. Replace <title>
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(route.title)}</title>`);

  // 2. Remove existing per-route SEO meta/link/json-ld tags so zero duplicates remain
  html = html
    .replace(/\s*<!--\s*(?:Open Graph \/ Social|Twitter Card|Canonical|Pre-rendered Static SEO & Social Meta Tags)\s*-->/gi, '')
    .replace(/\s*<meta\s+(?:name|property)=["'](?:description|keywords|robots|og:[^"']+|twitter:[^"']+)["'][^>]*\/?>/gi, '')
    .replace(/\s*<link\s+rel=["']canonical["'][^>]*\/?>/gi, '')
    .replace(/\s*<script\s+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi, '');

  // 3. Inject single authoritative SEO, OpenGraph, Twitter & JSON-LD block
  const jsonLd = JSON.stringify(
    {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'ConvertXAI',
      url: canonicalUrl,
      description: route.description,
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'All',
    },
    null,
    6
  ).replace(/</g, '\\u003c');

  const seoTags = `
    <!-- Pre-rendered Static SEO & Social Meta Tags -->
    <meta name="description" content="${escapeAttr(route.description)}" />
    <meta name="keywords" content="${escapeAttr(route.keywords)}" />
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
    <link rel="canonical" href="${escapeAttr(canonicalUrl)}" />
    <meta property="og:title" content="${escapeAttr(route.title)}" />
    <meta property="og:description" content="${escapeAttr(route.description)}" />
    <meta property="og:url" content="${escapeAttr(canonicalUrl)}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="ConvertXAI" />
    <meta property="og:image" content="${escapeAttr(`${siteUrl}/logo.png`)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeAttr(route.title)}" />
    <meta name="twitter:description" content="${escapeAttr(route.description)}" />
    <meta name="twitter:image" content="${escapeAttr(`${siteUrl}/logo.png`)}" />
    <script type="application/ld+json">
    ${jsonLd}
    </script>`;

  html = html.replace('</head>', `${seoTags}\n  </head>`);

  // 4. Inject semantic fallback inside <div id="root"> (supports both empty and skeleton preloader shells)
  // Visually-hidden styling avoids flashing over .cx-preloader before main CSS loads while remaining crawlable.
  const prerenderedBody = `
      <div id="prerender-content" class="sr-only" style="position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;">
        <header>
          <nav aria-label="Main Navigation">
            <a href="/">ConvertXAI Home</a>
            <a href="/tools">All File Tools</a>
            <a href="/tools/pdf/to-word">PDF to Word</a>
            <a href="/tools/pdf/compress">Compress PDF</a>
            <a href="/tools/pdf/merge">Merge PDF</a>
            <a href="/tools/pdf/split">Split PDF</a>
            <a href="/tools/image/convert">Image Converter</a>
            <a href="/tools/ai/analyzer">AI Document Analyzer</a>
            <a href="/pricing">Pricing</a>
            <a href="/docs">API Docs</a>
          </nav>
        </header>
        <main>
          <h1>${escapeHtml(route.heading)}</h1>
          <p>${escapeHtml(route.subheading)}</p>
        </main>
        <footer>
          <p>© 2026 ConvertXAI. All rights reserved. Encrypted transit & automatic 2-hour temporary file deletion.</p>
        </footer>
      </div>`;

  if (/<div\s+id=["']root["']\s*>/i.test(html) && !/id=["']prerender-content["']/i.test(html)) {
    html = html.replace(/<div\s+id=["']root["']\s*>/i, `<div id="root">${prerenderedBody}`);
  }

  return html;
}

export { ROUTES };

export function runPrerender() {
  if (!fs.existsSync(templatePath)) {
    console.log('[SSG Prerender] dist/index.html not found (run vite build first). Skipping pre-rendering.');
    return;
  }

  const templateHtml = fs.readFileSync(templatePath, 'utf-8');
  console.log(`[SSG Prerender] Pre-rendering ${ROUTES.length} static public routes for SEO (${getSiteUrl()})...`);

  for (const route of ROUTES) {
    const outputHtml = generatePrerenderedHtml(templateHtml, route);
    if (route.path === '/') {
      fs.writeFileSync(templatePath, outputHtml, 'utf-8');
    } else {
      const routeDir = path.join(distDir, route.path.replace(/^\//, ''));
      fs.mkdirSync(routeDir, { recursive: true });
      fs.writeFileSync(path.join(routeDir, 'index.html'), outputHtml, 'utf-8');
    }
  }

  console.log(`[SSG Prerender] Static Site Generation complete for ${ROUTES.length} routes!`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  runPrerender();
}
