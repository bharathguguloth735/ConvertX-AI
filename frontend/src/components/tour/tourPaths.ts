import type { TourIllustrationSceneId } from './TourIllustrations';

export type GuidedTourPathId =
  | 'home'
  | 'tools'
  | 'pdf'
  | 'media'
  | 'ai'
  | 'dashboard'
  | 'pricing';

export interface TourStep {
  id: string;
  tag: string;
  title: string;
  description: string;
  tip: string;
  scene: TourIllustrationSceneId;
  gradient: string;
  targetSelector?: string;
  targetLabel?: string;
}

export interface GuidedTourPath {
  id: GuidedTourPathId;
  label: string;
  route: string;
  pathBadge: string;
  steps: TourStep[];
}

export const GUIDED_TOUR_PATHS: GuidedTourPath[] = [
  {
    id: 'home',
    label: 'Home Hub',
    route: '/',
    pathBadge: '/',
    steps: [
      {
        id: 'home-welcome',
        tag: 'Platform Overview',
        title: 'Welcome to ConvertXAI',
        description:
          'Transfer, edit, convert, and analyze documents, images, audio, and video directly in your browser with animated speed and zero installs.',
        tip: '72+ tools run client-side or over encrypted pipelines with automatic hourly cleanup.',
        scene: 'transfer',
        gradient: 'from-brand-600 via-rose-500 to-pink-500',
        targetSelector: '#quick-studio-deck',
        targetLabel: 'Fast Tools Studio',
      },
      {
        id: 'home-quick-tools',
        tag: 'Quick Launch & Search',
        title: 'Powerful Tools for Every File',
        description:
          'Launch Scan Doc, Merge, Compress, Ask AI, or Format Exam in one tap—or filter by category right below.',
        tip: 'Use Search & Category Pills to filter all 70+ file utilities without leaving Home.',
        scene: 'media-drop',
        gradient: 'from-emerald-500 via-teal-500 to-cyan-600',
        targetSelector: '#search-category-designer-box',
        targetLabel: 'Search & Category Filters',
      },
      {
        id: 'home-ai',
        tag: 'AI Intelligence & OCR',
        title: 'AI That Understands Your Docs',
        description:
          'Chat with PDFs using RAG citations, extract invoice tables, grade resumes, or convert scanned pages into editable text.',
        tip: 'Click Try Tool on any AI Intelligence card to analyze documents in seconds.',
        scene: 'ai-chat',
        gradient: 'from-indigo-600 via-violet-600 to-purple-600',
        targetSelector: '#ai-features',
        targetLabel: 'AI Intelligence Section',
      },
      {
        id: 'home-experience',
        tag: 'Accessibility & Hub',
        title: 'Tailored to Every Screen & Preference',
        description:
          'Open the Workspace Experience Hub anytime from the navbar to adjust dark mode, letter sizing, language, or launch individual path tours.',
        tip: 'Preferences sync cleanly across Home, Tools, and your User Dashboard.',
        scene: 'device-sync',
        gradient: 'from-blue-600 via-indigo-600 to-violet-600',
        targetSelector: '#workspace-hub-trigger',
        targetLabel: 'Workspace Experience Hub',
      },
    ],
  },
  {
    id: 'tools',
    label: 'All Tools',
    route: '/tools',
    pathBadge: '/tools',
    steps: [
      {
        id: 'tools-filter',
        tag: 'Directory Search',
        title: 'Find Any Converter Instantly',
        description:
          'Filter across PDF, Document, Images, Audio, Video, Social Media, and AI Tools or type any format like DOCX, WEBP, or MP3.',
        tip: 'Search matches both tool names and accepted file formats.',
        scene: 'sync',
        gradient: 'from-brand-600 via-rose-500 to-pink-500',
        targetSelector: '#all-tools-search',
        targetLabel: 'Tools Directory Search',
      },
      {
        id: 'tools-launch',
        tag: 'Instant Canvas',
        title: 'Open & Process in One Tab',
        description:
          'Every card opens a focused workspace with drag-and-drop upload, smart presets, and zero software setup.',
        tip: 'Star your favorite tools inside the Dashboard to jump back even faster.',
        scene: 'transfer',
        gradient: 'from-sky-500 via-blue-600 to-indigo-600',
        targetSelector: '#search-category-designer-box',
        targetLabel: 'Category Filter Strip',
      },
      {
        id: 'tools-verify',
        tag: 'Verified Output',
        title: 'Clean Results, Zero Watermarks',
        description:
          'Download crisp converted files straight to your folder while temporary cloud buffers automatically purge.',
        tip: 'Batch Converter lets you convert up to 50 files simultaneously into a ZIP.',
        scene: 'checklist-launch',
        gradient: 'from-emerald-500 via-teal-500 to-cyan-600',
      },
    ],
  },
  {
    id: 'pdf',
    label: 'PDF Studio',
    route: '/tools/pdf/merge',
    pathBadge: '/tools/pdf/*',
    steps: [
      {
        id: 'pdf-upload',
        tag: 'PDF Dropzone',
        title: 'Drop PDFs, Scans, or Office Docs',
        description:
          'Drag files onto the drop zone to merge, split, compress, rotate, protect, or extract pages.',
        tip: 'Many PDF operations process right inside your browser before hitting any server.',
        scene: 'media-drop',
        gradient: 'from-brand-600 via-rose-500 to-pink-500',
        targetSelector: '#file-drop-zone',
        targetLabel: 'File Upload Drop Zone',
      },
      {
        id: 'pdf-engine',
        tag: 'Precision Engine',
        title: 'Reorder, Configure & Preview',
        description:
          'Adjust compression quality, password encryption, page selection, or visual crop bounds with live preview controls.',
        tip: 'Use Organize PDF or Edit PDF to sign and rearrange pages visually.',
        scene: 'engine',
        gradient: 'from-indigo-600 via-blue-600 to-sky-500',
        targetSelector: '#active-file-stage',
        targetLabel: 'Active Workbench',
      },
      {
        id: 'pdf-export',
        tag: 'Secure Download',
        title: 'Fast Export & Auto Cleanup',
        description:
          'Save your finished PDF immediately; temporary job data is wiped automatically for confidentiality.',
        tip: 'Logged-in users can also revisit recent exports under Dashboard → My Files.',
        scene: 'sync',
        gradient: 'from-emerald-500 via-teal-500 to-cyan-600',
      },
    ],
  },
  {
    id: 'media',
    label: 'Media & Exam',
    route: '/tools/image/exam-resizer',
    pathBadge: '/tools/image|audio|video/*',
    steps: [
      {
        id: 'media-input',
        tag: 'Images, Audio & Video',
        title: 'Upload Media or Exam Photos',
        description:
          'Load PNG/JPG/WEBP photos, MP3/WAV tracks, MP4/MOV clips, or paste a supported social media URL.',
        tip: 'Exam Photo & Signature comes preloaded with UPSC, SSC, IBPS, GATE, and Passport presets.',
        scene: 'device-sync',
        gradient: 'from-pink-600 via-rose-500 to-brand-600',
        targetSelector: '#file-drop-zone',
        targetLabel: 'Media Drop Zone',
      },
      {
        id: 'media-tune',
        tag: 'Exact Sizing & Cuts',
        title: 'Fine-Tune Dimensions, KB & Cuts',
        description:
          'Dial exact KB limits, crop aspect ratios, merge audio/video clips, convert GIFs, or extract MP3 audio tracks.',
        tip: 'Live dimension and size checks guarantee zero rejected form uploads.',
        scene: 'engine',
        gradient: 'from-violet-600 via-purple-500 to-fuchsia-500',
      },
      {
        id: 'media-save',
        tag: 'Ready Output',
        title: 'Instant Crisp Download',
        description:
          'Export high-clarity media files across desktop and phone without compression artifacts or watermarks.',
        tip: 'Switch cleanly between Image, Audio, and Video tools via the top navbar.',
        scene: 'sync',
        gradient: 'from-emerald-500 via-teal-500 to-cyan-600',
      },
    ],
  },
  {
    id: 'ai',
    label: 'AI Suite',
    route: '/tools/ai/analyzer',
    pathBadge: '/tools/ai/*',
    steps: [
      {
        id: 'ai-feed',
        tag: 'Smart Ingestion',
        title: 'Feed PDFs, Invoices, or Scans',
        description:
          'Upload any document, receipt, resume, or audio recording to extract text, entities, and structured tables.',
        tip: 'OCR automatically recognizes text inside scanned images and multi-page PDFs.',
        scene: 'ai-chat',
        gradient: 'from-purple-600 via-indigo-600 to-blue-700',
        targetSelector: '#file-drop-zone',
        targetLabel: 'AI Document Drop Zone',
      },
      {
        id: 'ai-analyze',
        tag: 'Deep Analysis',
        title: 'Ask Questions, Summarize & Translate',
        description:
          'Query exact clauses with RAG citations, compare resumes to job specs, or translate reports across languages.',
        tip: 'Check the model badge above the canvas to switch tiers when available.',
        scene: 'analytics',
        gradient: 'from-indigo-600 via-violet-600 to-fuchsia-600',
        targetSelector: '#tool-model-badge',
        targetLabel: 'AI Model Indicator',
      },
      {
        id: 'ai-export',
        tag: 'Actionable Output',
        title: 'Verified Summaries & Structured Data',
        description:
          'Copy clean markdown summaries, structured invoice breakdowns, or verified action checklists in one click.',
        tip: 'Usage credits update live in your Experience Hub and Dashboard.',
        scene: 'checklist-launch',
        gradient: 'from-emerald-600 via-teal-600 to-sky-700',
      },
    ],
  },
  {
    id: 'dashboard',
    label: 'Dashboard',
    route: '/dashboard',
    pathBadge: '/dashboard/*',
    steps: [
      {
        id: 'dash-overview',
        tag: 'Personal Workspace',
        title: 'Monitor Files, Jobs & Credits',
        description:
          'View active conversion jobs, recent outputs, favorite utilities, and real-time storage and AI credit telemetry.',
        tip: 'Use the left navigation sidebar to switch between My Files, Favorites, Usage, and Team Workspaces.',
        scene: 'checklist-launch',
        gradient: 'from-slate-700 via-indigo-700 to-brand-700',
      },
      {
        id: 'dash-team',
        tag: 'Team Collaboration',
        title: 'Organize Workspaces & Transfers',
        description:
          'Invite teammates, share processed files, and keep projects neatly organized in one central space.',
        tip: 'Check Account Settings anytime to manage avatars, passwords, and plan billing.',
        scene: 'transfer',
        gradient: 'from-blue-600 via-indigo-600 to-purple-700',
      },
      {
        id: 'dash-usage',
        tag: 'Telemetry & Controls',
        title: 'Track Analytics & Custom Preferences',
        description:
          'Audit monthly conversion trends and keep Dark Mode, High Contrast, and Reduce Motion tailored to you.',
        tip: 'All accessibility and display settings persist locally in your browser.',
        scene: 'analytics',
        gradient: 'from-emerald-600 via-teal-600 to-cyan-700',
      },
    ],
  },
  {
    id: 'pricing',
    label: 'Plans & Careers',
    route: '/pricing',
    pathBadge: '/pricing | /careers',
    steps: [
      {
        id: 'pricing-compare',
        tag: 'Plans & Open Roles',
        title: 'Transparent Plans & Opportunities',
        description:
          'Compare Free, Pro, and Enterprise allowances, explore open careers roles, or review platform API guides.',
        tip: 'Core file tools stay free on desktop and mobile with zero hidden watermarks.',
        scene: 'analytics',
        gradient: 'from-blue-600 via-indigo-600 to-purple-600',
      },
      {
        id: 'pricing-action',
        tag: 'Next Steps',
        title: 'Jump Straight Into Any Workflow',
        description:
          'Use the guided path selector above to preview any route walkthrough—from PDF Studio to AI Document Intelligence.',
        tip: 'Clicking Open Path takes you straight to that route.',
        scene: 'checklist-launch',
        gradient: 'from-brand-600 via-rose-500 to-pink-500',
      },
    ],
  },
];

export function resolveTourForPath(pathname: string): GuidedTourPath {
  const path = (pathname || '/').toLowerCase();

  if (
    path.startsWith('/tools/ai') ||
    path.startsWith('/ai-analy') ||
    path.startsWith('/tools/ocr') ||
    path.startsWith('/tools/transcribe')
  ) {
    return GUIDED_TOUR_PATHS.find((t) => t.id === 'ai')!;
  }

  if (
    path.startsWith('/tools/pdf') ||
    path.startsWith('/tools/batch')
  ) {
    return GUIDED_TOUR_PATHS.find((t) => t.id === 'pdf')!;
  }

  if (
    path.startsWith('/tools/image') ||
    path.startsWith('/tools/audio') ||
    path.startsWith('/tools/video') ||
    path.startsWith('/tools/social') ||
    path.startsWith('/exam-resizer')
  ) {
    return GUIDED_TOUR_PATHS.find((t) => t.id === 'media')!;
  }

  if (path === '/tools' || path.startsWith('/tools/')) {
    return GUIDED_TOUR_PATHS.find((t) => t.id === 'tools')!;
  }

  if (path.startsWith('/dashboard')) {
    return GUIDED_TOUR_PATHS.find((t) => t.id === 'dashboard')!;
  }

  if (
    path.startsWith('/pricing') ||
    path.startsWith('/careers') ||
    path.startsWith('/about') ||
    path.startsWith('/contact') ||
    path.startsWith('/docs') ||
    path.startsWith('/help')
  ) {
    return GUIDED_TOUR_PATHS.find((t) => t.id === 'pricing')!;
  }

  return GUIDED_TOUR_PATHS[0];
}
