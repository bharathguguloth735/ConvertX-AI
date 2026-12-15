// Shared metadata and formatting helpers for ConvertXAI stored file categories.

export interface FileCategoryMeta {
  key: string;
  label: string;
  shortLabel: string;
  description: string;
  barClass: string;
  dotClass: string;
  badgeClass: string;
  filterable?: boolean;
}

const KNOWN_FILE_CATEGORIES: FileCategoryMeta[] = [
  {
    key: 'pdf',
    label: 'PDF Documents',
    shortLabel: 'PDF',
    description: 'Converted, merged, split & edited PDFs',
    barClass: 'bg-red-500',
    dotClass: 'bg-red-500',
    badgeClass: 'bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400',
    filterable: true,
  },
  {
    key: 'ai',
    label: 'AI Tools & Q&A',
    shortLabel: 'AI',
    description: 'Summaries, Neural RAG chat, Invoice & Resume AI',
    barClass: 'bg-fuchsia-500',
    dotClass: 'bg-fuchsia-500',
    badgeClass: 'bg-fuchsia-50 text-fuchsia-600 dark:bg-fuchsia-950/50 dark:text-fuchsia-400',
    filterable: true,
  },
  {
    key: 'ocr',
    label: 'OCR Scans',
    shortLabel: 'OCR',
    description: 'Text-extracted scans & searchable PDFs',
    barClass: 'bg-sky-500',
    dotClass: 'bg-sky-500',
    badgeClass: 'bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-400',
    filterable: true,
  },
  {
    key: 'image',
    label: 'Image Studio',
    shortLabel: 'Images',
    description: 'Converted, resized, cropped & studio photos',
    barClass: 'bg-violet-500',
    dotClass: 'bg-violet-500',
    badgeClass: 'bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-400',
    filterable: true,
  },
  {
    key: 'video',
    label: 'Video Tools',
    shortLabel: 'Video',
    description: 'Trimmed, compressed & transcoded videos',
    barClass: 'bg-amber-500',
    dotClass: 'bg-amber-500',
    badgeClass: 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400',
    filterable: true,
  },
  {
    key: 'audio',
    label: 'Audio Studio',
    shortLabel: 'Audio',
    description: 'Merged, trimmed & converted audio tracks',
    barClass: 'bg-emerald-500',
    dotClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400',
    filterable: true,
  },
  {
    key: 'document',
    label: 'Office Documents',
    shortLabel: 'Documents',
    description: 'Word, spreadsheet & presentation files',
    barClass: 'bg-blue-500',
    dotClass: 'bg-blue-500',
    badgeClass: 'bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400',
    filterable: true,
  },
  {
    key: 'social',
    label: 'Social Exports',
    shortLabel: 'Social',
    description: 'Downloaded & formatted social media clips',
    barClass: 'bg-cyan-500',
    dotClass: 'bg-cyan-500',
    badgeClass: 'bg-cyan-50 text-cyan-600 dark:bg-cyan-950/50 dark:text-cyan-400',
    filterable: true,
  },
  {
    key: 'auth',
    label: 'Profile & Account',
    shortLabel: 'Account',
    description: 'Uploaded profile & account workspace assets',
    barClass: 'bg-indigo-500',
    dotClass: 'bg-indigo-500',
    badgeClass: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400',
    filterable: false,
  },
  {
    key: 'other',
    label: 'Other Files',
    shortLabel: 'Other',
    description: 'General uploads & uncategorized files',
    barClass: 'bg-slate-500',
    dotClass: 'bg-slate-500',
    badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    filterable: true,
  },
];

const CATEGORY_MAP: Record<string, FileCategoryMeta> = Object.fromEntries(
  KNOWN_FILE_CATEGORIES.map((item) => [item.key, item])
);

export const FILTERABLE_FILE_CATEGORIES: FileCategoryMeta[] = KNOWN_FILE_CATEGORIES.filter(
  (item) => item.filterable
);

export function getFileCategoryMeta(rawKey: string): FileCategoryMeta {
  const key = (rawKey || 'other').trim().toLowerCase();
  if (CATEGORY_MAP[key]) {
    return CATEGORY_MAP[key];
  }
  const readable = key.replace(/[-_]+/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
  return {
    key,
    label: readable,
    shortLabel: readable,
    description: `Workspace files tagged as ${readable}`,
    barClass: 'bg-slate-500',
    dotClass: 'bg-slate-500',
    badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    filterable: true,
  };
}
