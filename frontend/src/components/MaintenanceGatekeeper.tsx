import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ToolMaintenanceNotice } from '@/components/ToolMaintenanceNotice';

const MaintenanceScreen = React.lazy(() =>
  import('@/components/MaintenanceScreen').then((m) => ({ default: m.MaintenanceScreen }))
);
import { ALL_TOOLS } from '@/utils/tools';
import { ToolCard } from '@/types';
import { useMaintenanceStore } from '@/store/maintenanceStore';
import { useAuthStore } from '@/store/authStore';

const OP_PARAM_TO_TOOL_ID: Record<string, string> = {
  to_docx: 'pdf-to-word',
  pdf_to_word: 'pdf-to-word',
  to_jpg: 'pdf-to-jpg',
  pdf_to_jpg: 'pdf-to-jpg',
  to_xlsx: 'pdf-to-excel',
  pdf_to_excel: 'pdf-to-excel',
  to_pptx: 'pdf-to-powerpoint',
  pdf_to_powerpoint: 'pdf-to-powerpoint',
  to_pdfa: 'pdf-to-pdfa',
  pdf_to_pdfa: 'pdf-to-pdfa',
  to_md: 'pdf-to-md',
  pdf_to_md: 'pdf-to-md',
  to_txt: 'pdf-to-txt',
  pdf_to_txt: 'pdf-to-txt',
  jpg_to_pdf: 'jpg-to-pdf',
  word_to_pdf: 'word-to-pdf',
  docx_to_pdf: 'word-to-pdf',
  word_to_txt: 'word-to-txt',
  docx_to_txt: 'word-to-txt',
  word_to_md: 'word-to-md',
  docx_to_md: 'word-to-md',
  word_to_html: 'word-to-html',
  docx_to_html: 'word-to-html',
  word_to_jpg: 'word-to-jpg',
  docx_to_jpg: 'word-to-jpg',
  word_to_png: 'word-to-png',
  docx_to_png: 'word-to-png',
  word_to_tiff: 'word-to-tiff',
  docx_to_tiff: 'word-to-tiff',
  word_to_svg: 'word-to-svg',
  docx_to_svg: 'word-to-svg',
  word_to_rtf: 'word-to-rtf',
  docx_to_rtf: 'word-to-rtf',
  word_to_odt: 'word-to-odt',
  docx_to_odt: 'word-to-odt',
  word_to_xml: 'word-to-xml',
  docx_to_xml: 'word-to-xml',
  powerpoint_to_pdf: 'powerpoint-to-pdf',
  pptx_to_pdf: 'powerpoint-to-pdf',
  excel_to_pdf: 'excel-to-pdf',
  xlsx_to_pdf: 'excel-to-pdf',
  html_to_pdf: 'html-to-pdf',
};

const PATHNAME_TO_TOOL_ID: Record<string, string> = {
  '/tools/ai/ask': 'ask-document',
  '/tools/ai/ask-document': 'ask-document',
  '/tools/ai/chat': 'ask-document',
  '/tools/ai/translate': 'ai-translate',
  '/tools/ai/classify': 'ai-classify',
  '/tools/ai/invoice': 'invoice-ai',
  '/tools/ai/resume': 'resume-ai',
  '/tools/ai/analyzer': 'ai-analyzer',
  '/tools/transcribe': 'transcribe',
  '/tools/ai/transcribe': 'transcribe',
  '/tools/batch': 'batch-converter',
  '/batch': 'batch-converter',
  '/tools/batch-converter': 'batch-converter',
  '/tools/pdf/remove-pages': 'pdf-remove',
  '/tools/pdf/extract-pages': 'pdf-extract',
  '/tools/pdf/images-to-pdf': 'convert-images-to-pdf',
  '/tools/image/exam-resizer': 'exam-photo-signature',
  '/exam-resizer': 'exam-photo-signature',
  '/tools/video/extract-audio': 'video-to-mp3',
  '/tools/audio/extract': 'extract-audio',
  '/tools/audio/cut': 'mp3-cutter',
  '/tools/video/cut': 'video-cutter',
  '/tools/social': 'social-media-downloader',
  '/tools/ocr': 'ocr-pdf',
  '/tools/pdf/to-word': 'pdf-to-word',
  '/tools/pdf/to-jpg': 'pdf-to-jpg',
  '/tools/pdf/to-excel': 'pdf-to-excel',
  '/tools/pdf/to-powerpoint': 'pdf-to-powerpoint',
  '/tools/pdf/to-md': 'pdf-to-md',
  '/tools/pdf/to-txt': 'pdf-to-txt',
};

export function findToolForPath(pathname: string, search: string = ''): ToolCard | undefined {
  if (
    !pathname.startsWith('/tools') &&
    !pathname.startsWith('/batch') &&
    !pathname.startsWith('/exam-resizer') &&
    !pathname.startsWith('/ai-analy')
  ) {
    return undefined;
  }

  const normalizedPath = pathname.replace(/\/+$/, '') || '/';
  const full = `${normalizedPath}${search}`;
  let matched = ALL_TOOLS.find((t) => t.route === full);
  if (matched) return matched;

  if (search) {
    const params = new URLSearchParams(search);
    const op = params.get('op')?.toLowerCase();
    if (op) {
      const mappedId = OP_PARAM_TO_TOOL_ID[op];
      if (mappedId) {
        matched = ALL_TOOLS.find((t) => t.id === mappedId);
        if (matched) return matched;
      }
      matched = ALL_TOOLS.find((t) => t.route.includes(`op=${op}`));
      if (matched) return matched;
    }
    const mode = params.get('mode')?.toLowerCase();
    if (mode === 'images' && normalizedPath === '/tools/batch-converter') {
      matched = ALL_TOOLS.find((t) => t.id === 'batch-image-converter');
      if (matched) return matched;
    }
  }

  const mappedPathId = PATHNAME_TO_TOOL_ID[normalizedPath];
  if (mappedPathId) {
    matched = ALL_TOOLS.find((t) => t.id === mappedPathId);
    if (matched) return matched;
  }

  matched = ALL_TOOLS.find((t) => t.route.split('?')[0] === normalizedPath);
  if (matched) return matched;

  const segments = normalizedPath.split('/').filter(Boolean);
  if (segments.length >= 2 && segments[0] === 'tools') {
    const joinedId = segments.slice(1).join('-');
    matched = ALL_TOOLS.find((t) => t.id === joinedId);
    if (matched) return matched;

    const lastSeg = segments[segments.length - 1];
    matched = ALL_TOOLS.find((t) => t.id === `pdf-${lastSeg}` || t.id === `image-${lastSeg}` || t.id === `ai-${lastSeg}`);
    if (matched) return matched;
  }

  return undefined;
}

export const MaintenanceGatekeeper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    maintenanceMode,
    isToolInMaintenance,
    isToolEnabled,
    getToolMaintenanceInfo,
    fetchMaintenanceStatus,
  } = useMaintenanceStore();
  const { user } = useAuthStore();
  const { pathname, search } = useLocation();
  const [adminDisabledBypass, setAdminDisabledBypass] = useState<Record<string, boolean>>({});

  useEffect(() => {
    fetchMaintenanceStatus();
    const interval = setInterval(fetchMaintenanceStatus, 15000);
    return () => clearInterval(interval);
  }, [fetchMaintenanceStatus]);

  const isAuthOrAdminRoute =
    pathname.startsWith('/admin') ||
    pathname === '/login' ||
    pathname === '/admin/login' ||
    pathname === '/reset-password';

  const isAdmin = user?.role === 'admin';
  const matchedTool = useMemo(() => findToolForPath(pathname, search), [pathname, search]);

  if (maintenanceMode && !isAdmin && !isAuthOrAdminRoute) {
    return (
      <Suspense fallback={null}>
        <MaintenanceScreen />
      </Suspense>
    );
  }

  const isToolMaint = matchedTool ? isToolInMaintenance(matchedTool.id) : false;
  const isToolDisabled = matchedTool ? !isToolEnabled(matchedTool.id) : false;
  const toolInfo = matchedTool ? getToolMaintenanceInfo(matchedTool.id) : null;

  if (matchedTool && (isToolMaint || isToolDisabled)) {
    if (!isAdmin) {
      return (
        <ToolMaintenanceNotice
          toolName={matchedTool.title}
          reason={
            isToolDisabled
              ? 'This tool has been temporarily disabled by an administrator.'
              : toolInfo?.reason
          }
          eta={isToolDisabled ? 'Unavailable' : toolInfo?.eta}
          category={matchedTool.category}
        />
      );
    }

    if (!adminDisabledBypass[matchedTool.id]) {
      return (
        <ToolMaintenanceNotice
          toolName={matchedTool.title}
          reason={
            isToolDisabled
              ? 'Admin Preview: This tool is currently disabled for regular users.'
              : toolInfo?.reason
          }
          eta={isToolDisabled ? 'Disabled' : toolInfo?.eta}
          category={matchedTool.category}
          isAdmin={true}
          onAdminBypass={() => setAdminDisabledBypass((p) => ({ ...p, [matchedTool.id]: true }))}
        />
      );
    }
  }

  // Note: Subscription-gated tools intentionally remain open so visitors/free users can upload,
  // preview, and process files. Plan verification happens at the Download / Export stage.
  return (
    <>
      {maintenanceMode && isAdmin && !pathname.startsWith('/admin') && (
        <div className="bg-amber-500 text-slate-950 font-bold px-4 py-1.5 text-xs text-center flex items-center justify-center gap-2 sticky top-0 z-[99999] shadow-md select-none">
          <span>⚠️ Global Maintenance Mode is ACTIVE for regular visitors. You are previewing in Administrator Bypass mode.</span>
          <a href="/admin" className="underline font-black text-slate-900 hover:text-black">
            Open Admin Panel →
          </a>
        </div>
      )}

      {matchedTool && (isToolMaint || isToolDisabled) && isAdmin && adminDisabledBypass[matchedTool.id] && (
        <div className="bg-amber-600 text-white font-bold px-4 py-1.5 text-xs text-center flex items-center justify-center gap-3 sticky top-0 z-[99999] shadow-md select-none">
          <span>🛡️ Tool is currently {isToolDisabled ? 'DISABLED' : 'UNDER MAINTENANCE'} for regular users (Admin Bypass Active)</span>
          <button
            type="button"
            onClick={() => setAdminDisabledBypass((p) => ({ ...p, [matchedTool.id]: false }))}
            className="underline text-amber-100 hover:text-white font-extrabold cursor-pointer"
          >
            View Notice
          </button>
        </div>
      )}

      {children}
    </>
  );
};
