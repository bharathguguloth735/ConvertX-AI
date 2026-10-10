import React, { Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useSearchParams, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { useAuthStore } from '@/store/authStore';
import LandingPage from '@/pages/LandingPage';
import { LoginPage, RegisterPage, OAuthCallbackPage, VerifyEmailPage } from '@/pages/AuthPages';
import {
  DashboardLayout,
  DashboardOverview,
  MyFilesPage,
} from '@/pages/DashboardPage';
import { FileFlowBackground } from '@/components/FileFlowBackground';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { ErrorBoundary } from '@/components/ErrorBoundary';

// ─── Code-Split Lazy Loaded Tools & Pages ─────────────────────────────────────
const AllToolsPage = React.lazy(() => import('@/pages/AllToolsPage'));

const PDFCompressTool = React.lazy(() => import('@/tools/FileToolPage').then(m => ({ default: m.PDFCompressTool })));
const ImageCropTool = React.lazy(() => import('@/tools/FileToolPage').then(m => ({ default: m.ImageCropTool })));
const ImageCompressorTool = React.lazy(() => import('@/tools/FileToolPage').then(m => ({ default: m.ImageCompressorTool })));
const ImageConverterTool = React.lazy(() => import('@/tools/FileToolPage').then(m => ({ default: m.ImageConverterTool })));
const ImageResizeTool = React.lazy(() => import('@/tools/FileToolPage').then(m => ({ default: m.ImageResizeTool })));
const ImageRotateTool = React.lazy(() => import('@/tools/FileToolPage').then(m => ({ default: m.ImageRotateTool })));
const MP3CutterTool = React.lazy(() => import('@/tools/FileToolPage').then(m => ({ default: m.MP3CutterTool })));
const AudioConverterTool = React.lazy(() => import('@/tools/FileToolPage').then(m => ({ default: m.AudioConverterTool })));
const AudioCompressTool = React.lazy(() => import('@/tools/FileToolPage').then(m => ({ default: m.AudioCompressTool })));
const VideoCutterTool = React.lazy(() => import('@/tools/FileToolPage').then(m => ({ default: m.VideoCutterTool })));
const VideoToMP3Tool = React.lazy(() => import('@/tools/FileToolPage').then(m => ({ default: m.VideoToMP3Tool })));
const VideoCompressTool = React.lazy(() => import('@/tools/FileToolPage').then(m => ({ default: m.VideoCompressTool })));
const OCRTool = React.lazy(() => import('@/tools/FileToolPage').then(m => ({ default: m.OCRTool })));
const PDFConvertTool = React.lazy(() => import('@/tools/FileToolPage').then(m => ({ default: m.PDFConvertTool })));
const PDFProtectTool = React.lazy(() => import('@/tools/FileToolPage').then(m => ({ default: m.PDFProtectTool })));
const PDFUnlockTool = React.lazy(() => import('@/tools/FileToolPage').then(m => ({ default: m.PDFUnlockTool })));
const PDFExtractPagesTool = React.lazy(() => import('@/tools/FileToolPage').then(m => ({ default: m.PDFExtractPagesTool })));
const PDFRemovePagesTool = React.lazy(() => import('@/tools/FileToolPage').then(m => ({ default: m.PDFRemovePagesTool })));
const PDFAddPagesTool = React.lazy(() => import('@/tools/FileToolPage').then(m => ({ default: m.PDFAddPagesTool })));
const PDFAddPageNumbersTool = React.lazy(() => import('@/tools/FileToolPage').then(m => ({ default: m.PDFAddPageNumbersTool })));
const PDFSplitTool = React.lazy(() => import('@/tools/FileToolPage').then(m => ({ default: m.PDFSplitTool })));
const PDFRotateTool = React.lazy(() => import('@/tools/FileToolPage').then(m => ({ default: m.PDFRotateTool })));
const PDFWatermarkTool = React.lazy(() => import('@/tools/FileToolPage').then(m => ({ default: m.PDFWatermarkTool })));
const PDFRepairTool = React.lazy(() => import('@/tools/FileToolPage').then(m => ({ default: m.PDFRepairTool })));
const PDFCropTool = React.lazy(() => import('@/tools/pdf/PdfTools').then(m => ({ default: m.PDFCropTool })));

const PDFMergerTool = React.lazy(() => import('@/tools/PDFMergerTool'));
const ImagesToPDFTool = React.lazy(() => import('@/tools/ImagesToPDFTool'));
const AudioMergerTool = React.lazy(() => import('@/tools/audio/AudioMergerTool'));
const VideoMergerTool = React.lazy(() => import('@/tools/video/VideoMergerTool'));
const VideoConverterTool = React.lazy(() => import('@/tools/video/VideoTools').then(m => ({ default: m.VideoConverterTool })));
const VideoToGifTool = React.lazy(() => import('@/tools/video/VideoTools').then(m => ({ default: m.VideoToGifTool })));

const PDFSignatureStudioPage = React.lazy(() => import('@/tools/PDFSignatureStudioPage').then(m => ({ default: m.PDFSignatureStudioPage })));
const BatchConverterPage = React.lazy(() => import('@/tools/BatchConverterPage').then(m => ({ default: m.BatchConverterPage })));
const PDFOrganizeStudioPage = React.lazy(() => import('@/tools/PDFOrganizeStudioPage'));
const ScanToPDFToolPage = React.lazy(() => import('@/tools/ScanToPDFToolPage'));
const PDFCompareTool = React.lazy(() => import('@/tools/PDFCompareTool').then(m => ({ default: m.PDFCompareTool })));
const ExamPhotoSignatureTool = React.lazy(() => import('@/tools/image/ExamPhotoSignatureTool'));

const InvoiceAIPage = React.lazy(() => import('@/pages/ai/InvoiceAIPage'));
const ResumeAIPage = React.lazy(() => import('@/pages/ai/ResumeAIPage'));
const AITranslatorPage = React.lazy(() => import('@/pages/ai/AITranslatorPage'));
const AISummarizerPage = React.lazy(() => import('@/pages/ai/AISummarizerPage'));
const AskDocumentPage = React.lazy(() => import('@/pages/ai/AskDocumentPage'));
const AIDocumentClassifierPage = React.lazy(() => import('@/pages/ai/AIDocumentClassifierPage'));
const AudioTranscriptionPage = React.lazy(() => import('@/pages/ai/AudioTranscriptionPage'));
const AIDocumentAnalyzerPage = React.lazy(() => import('@/pages/AIDocumentAnalyzerPage'));

const SocialMediaToolPage = React.lazy(() => import('@/tools/SocialMediaToolPage'));
const AdminPage = React.lazy(() => import('@/pages/AdminPage'));
const AdminLoginPage = React.lazy(() => import('@/pages/AdminLoginPage').then(m => ({ default: m.AdminLoginPage })));
const SubscriptionPage = React.lazy(() => import('@/pages/SubscriptionPage'));
const DashboardSettingsPage = React.lazy(() => import('@/pages/DashboardSettingsPage').then(m => ({ default: m.DashboardSettingsPage })));
const DashboardFavoritesPage = React.lazy(() => import('@/pages/DashboardFavoritesPage').then(m => ({ default: m.DashboardFavoritesPage })));
const DashboardUsagePage = React.lazy(() => import('@/pages/DashboardUsagePage').then(m => ({ default: m.DashboardUsagePage })));

const AboutPage = React.lazy(() => import('@/pages/company/AboutPage'));
const BlogPage = React.lazy(() => import('@/pages/company/BlogPage'));
const PricingPage = React.lazy(() => import('@/pages/company/PricingPage'));
const ContactPage = React.lazy(() => import('@/pages/company/ContactPage'));
const ApiDocsPage = React.lazy(() => import('@/pages/company/ApiDocsPage'));
const NotFoundPage = React.lazy(() => import('@/pages/NotFoundPage'));
const ResetPasswordPage = React.lazy(() => import('@/pages/ResetPasswordPage'));

// ─── Legal Pages ──────────────────────────────────────────────────────────────
const PrivacyPage = React.lazy(() => import('@/pages/legal/PrivacyPage'));
const TermsPage = React.lazy(() => import('@/pages/legal/TermsPage'));
const RefundPage = React.lazy(() => import('@/pages/legal/RefundPage'));
const CookiePage = React.lazy(() => import('@/pages/legal/CookiePage'));
const AccessibilityPage = React.lazy(() => import('@/pages/legal/AccessibilityPage'));

// ─── Mobile Application Screens ───────────────────────────────────────────────
const MobileSplashScreen = React.lazy(() => import('@/mobile/pages/MobileSplashScreen'));
const MobileHomePage = React.lazy(() => import('@/mobile/pages/MobileHomePage'));
const MobileFilesPage = React.lazy(() => import('@/mobile/pages/MobileFilesPage'));
const MobileAIChatPage = React.lazy(() => import('@/mobile/pages/MobileAIChatPage'));
const MobileProfilePage = React.lazy(() => import('@/mobile/pages/MobileProfilePage'));
const MobileSubscriptionPage = React.lazy(() => import('@/mobile/pages/MobileSubscriptionPage'));
const MobileAudioScreen = React.lazy(() => import('@/mobile/pages/MobileAudioScreen'));
const MobileConvertPage = React.lazy(() => import('@/mobile/pages/MobileConvertPage'));
const MobileToolsPage = React.lazy(() => import('@/mobile/pages/MobileToolsPage'));
const MobileProcessingScreen = React.lazy(() => import('@/mobile/pages/MobileStatusScreens').then(m => ({ default: m.MobileProcessingScreen })));
const MobileSuccessScreen = React.lazy(() => import('@/mobile/pages/MobileStatusScreens').then(m => ({ default: m.MobileSuccessScreen })));
const MobileErrorScreen = React.lazy(() => import('@/mobile/pages/MobileStatusScreens').then(m => ({ default: m.MobileErrorScreen })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

// ─── Auth Guard (Only for Dashboard) ──────────────────────────────────────────

const RequireAuth: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuthStore();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

const RequireAdmin: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, user } = useAuthStore();
  if (!isAuthenticated) return <Navigate to="/admin/login" replace />;
  if (user?.role !== 'admin') return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
};

// ─── PDF Convert Wrapper ──────────────────────────────────────────────────────

const PDFConvertWrapper: React.FC = () => {
  const [searchParams] = useSearchParams();
  const op = searchParams.get('op') || 'to_docx';
  return <PDFConvertTool operation={op} />;
};

// ─── Loading Spinner ──────────────────────────────────────────────────────────

const PageLoader: React.FC = () => (
  <div className="min-h-screen flex items-center justify-center">
    <div className="w-12 h-12 rounded-full border-2 border-brand-500/20 border-t-brand-500 animate-spin" />
  </div>
);

// The public marketing chrome must not wrap authenticated workspaces.
// Dashboard and admin have their own navigation and full-height layouts.
const SiteChrome: React.FC = () => {
  const { pathname } = useLocation();
  if (pathname.startsWith('/dashboard') || pathname.startsWith('/admin') || pathname.startsWith('/m')) return null;
  return <>
    <FileFlowBackground />
    <Navbar />
  </>;
};

const SiteFooter: React.FC = () => {
  const { pathname } = useLocation();
  const hideFooter = pathname.startsWith('/dashboard') || 
                     pathname.startsWith('/admin') ||
                     pathname.startsWith('/m') ||
                     pathname === '/developer' ||
                     pathname === '/tools/ai/analyzer' ||
                     pathname === '/ai-analyser' ||
                     pathname === '/ai-analyzer';
  return hideFooter ? null : <Footer />;
};

// ─── Scroll to top on route change ───────────────────────────────────────────
const ScrollToTop: React.FC = () => {
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname, search]);
  return null;
};

// ─── App ──────────────────────────────────────────────────────────────────────

const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[9999] focus:px-4 focus:py-2.5 focus:bg-[#7c3aed] focus:text-white focus:font-bold focus:rounded-xl focus:shadow-2xl focus:ring-4 focus:ring-purple-300 outline-none transition-all"
        >
          Skip to main content
        </a>
        <ScrollToTop />
        <SiteChrome />
        <main id="main-content" className="relative z-0 min-h-screen">
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <Routes>
              {/* Home & Public Auth Routes */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route path="/auth/callback" element={<OAuthCallbackPage />} />
              <Route path="/admin" element={<RequireAdmin><AdminPage /></RequireAdmin>} />

              {/* Tools Catalog */}
              <Route path="/tools" element={<Suspense fallback={<PageLoader />}><AllToolsPage /></Suspense>} />
              
              {/* PDF Edit flagship studio — unified interactive document editor */}
              <Route path="/tools/pdf/edit" element={<PDFSignatureStudioPage defaultMode="edit_text" />} />
              <Route path="/tools/pdf/forms" element={<Navigate to="/tools/pdf/edit" replace />} />
              <Route path="/tools/pdf/sign" element={<Navigate to="/tools/pdf/edit" replace />} />

              {/* Other PDF Tools */}
              <Route path="/tools/pdf/redact" element={<Navigate to="/tools/pdf/edit" replace />} />
              <Route path="/tools/batch-converter" element={<BatchConverterPage />} />
              <Route path="/batch-converter" element={<BatchConverterPage />} />
              <Route path="/tools/pdf/convert" element={<PDFConvertWrapper />} />
              <Route path="/tools/pdf/to-md" element={<PDFConvertTool operation="to_md" />} />
              <Route path="/tools/pdf-to-md" element={<PDFConvertTool operation="to_md" />} />
              <Route path="/tools/pdf/to-word" element={<PDFConvertTool operation="to_docx" />} />
              <Route path="/tools/pdf-to-word" element={<PDFConvertTool operation="to_docx" />} />
              <Route path="/tools/pdf/to-jpg" element={<PDFConvertTool operation="to_jpg" />} />
              <Route path="/tools/pdf-to-jpg" element={<PDFConvertTool operation="to_jpg" />} />
              <Route path="/tools/pdf/to-excel" element={<PDFConvertTool operation="to_xlsx" />} />
              <Route path="/tools/pdf-to-excel" element={<PDFConvertTool operation="to_xlsx" />} />
              <Route path="/tools/pdf/to-powerpoint" element={<PDFConvertTool operation="to_pptx" />} />
              <Route path="/tools/pdf-to-powerpoint" element={<PDFConvertTool operation="to_pptx" />} />
              <Route path="/tools/pdf/to-txt" element={<PDFConvertTool operation="to_txt" />} />
              <Route path="/tools/pdf-to-txt" element={<PDFConvertTool operation="to_txt" />} />
              <Route path="/tools/pdf/compress" element={<PDFCompressTool />} />
              <Route path="/tools/pdf/merge" element={<PDFMergerTool />} />
              <Route path="/tools/pdf/split" element={<PDFSplitTool />} />
              <Route path="/tools/pdf/rotate" element={<PDFRotateTool />} />
              <Route path="/tools/pdf/watermark" element={<PDFWatermarkTool />} />
              <Route path="/tools/pdf/protect" element={<PDFProtectTool />} />
              <Route path="/tools/pdf/unlock" element={<PDFUnlockTool />} />
              <Route path="/tools/pdf/extract-pages" element={<PDFExtractPagesTool />} />
              <Route path="/tools/pdf/remove-pages" element={<PDFRemovePagesTool />} />
              <Route path="/tools/pdf/add-pages" element={<PDFAddPagesTool />} />
              <Route path="/tools/pdf/add-page-numbers" element={<PDFAddPageNumbersTool />} />
              <Route path="/tools/pdf/images-to-pdf" element={<ImagesToPDFTool />} />
              <Route path="/tools/pdf/repair" element={<PDFRepairTool />} />
              <Route path="/tools/pdf/crop" element={<PDFCropTool />} />
              <Route path="/tools/pdf/compare" element={<Suspense fallback={<PageLoader />}><PDFCompareTool /></Suspense>} />
              <Route path="/tools/pdf/scan" element={<ScanToPDFToolPage />} />
              <Route path="/tools/pdf/organize" element={<PDFOrganizeStudioPage />} />
              
              {/* Image Tools */}
              <Route path="/tools/image/exam-resizer" element={<ExamPhotoSignatureTool />} />
              <Route path="/exam-resizer" element={<ExamPhotoSignatureTool />} />
              <Route path="/tools/image/convert" element={<ImageConverterTool />} />
              <Route path="/tools/image/crop" element={<ImageCropTool />} />
              <Route path="/tools/image/resize" element={<ImageResizeTool />} />
              <Route path="/tools/image/rotate" element={<ImageRotateTool />} />
              <Route path="/tools/image/compress" element={<ImageCompressorTool />} />

              {/* Audio & Video Tools */}
              <Route path="/tools/audio/merge" element={<AudioMergerTool />} />
              <Route path="/tools/audio/cut" element={<MP3CutterTool />} />
              <Route path="/tools/audio/convert" element={<AudioConverterTool />} />
              <Route path="/tools/audio/compress" element={<AudioCompressTool />} />
              <Route path="/tools/audio/extract" element={<VideoToMP3Tool />} />
              <Route path="/tools/video/merge" element={<VideoMergerTool />} />
              <Route path="/tools/video/convert" element={<VideoConverterTool />} />
              <Route path="/tools/video/cut" element={<VideoCutterTool />} />
              <Route path="/tools/video/extract-audio" element={<VideoToMP3Tool />} />
              <Route path="/tools/video/compress" element={<VideoCompressTool />} />

              {/* OCR & AI Tools */}
              <Route path="/tools/ocr" element={<OCRTool />} />
              <Route path="/tools/ai/ocr" element={<Navigate to="/tools/ocr" replace />} />
              <Route path="/tools/ai/analyzer" element={<AIDocumentAnalyzerPage />} />
              <Route path="/ai-analyser" element={<AIDocumentAnalyzerPage />} />
              <Route path="/ai-analyzer" element={<AIDocumentAnalyzerPage />} />
              <Route path="/tools/ai/summarize" element={<AISummarizerPage />} />
              <Route path="/tools/ai/summarize-image" element={<Navigate to="/tools/ai/summarize" replace />} />
              <Route path="/tools/ai/image-analysis" element={<Navigate to="/tools/ai/analyzer" replace />} />
              <Route path="/tools/ai/ask-document" element={<AskDocumentPage />} />
              <Route path="/tools/ai/chat" element={<Navigate to="/tools/ai/ask-document" replace />} />
              <Route path="/tools/ai/classify" element={<AIDocumentClassifierPage />} />
              <Route path="/tools/transcribe" element={<AudioTranscriptionPage />} />
              <Route path="/tools/ai/transcribe" element={<Navigate to="/tools/transcribe" replace />} />
              <Route path="/tools/video/to-gif" element={<VideoToGifTool />} />
              <Route path="/tools/ai/invoice" element={<InvoiceAIPage />} />
              <Route path="/tools/ai/resume" element={<ResumeAIPage />} />
              <Route path="/tools/ai/translate" element={<AITranslatorPage />} />
              <Route path="/tools/ai" element={<AIDocumentAnalyzerPage />} />

              {/* Common Fallbacks & Aliases */}
              <Route path="/tools/convert/image" element={<Navigate to="/tools/image/convert" replace />} />
              <Route path="/tools/convert/pdf" element={<Navigate to="/tools/pdf/convert" replace />} />
              <Route path="/tools/image" element={<Navigate to="/tools/image/convert" replace />} />
              <Route path="/tools/pdf" element={<Navigate to="/tools/pdf/convert" replace />} />
              <Route path="/tools/audio" element={<Navigate to="/tools/audio/convert" replace />} />
              <Route path="/tools/video" element={<Navigate to="/tools/video/convert" replace />} />

              {/* Company Pages */}
              <Route path="/about" element={<AboutPage />} />
              <Route path="/blog" element={<BlogPage />} />
              <Route path="/pricing" element={<PricingPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/docs" element={<ApiDocsPage />} />
              <Route path="/api-docs" element={<ApiDocsPage />} />
              <Route path="/developer" element={<Navigate to="/docs" replace />} />

              {/* Legal Pages */}
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/refund" element={<RefundPage />} />
              <Route path="/cookies" element={<CookiePage />} />
              <Route path="/accessibility" element={<AccessibilityPage />} />

              {/* Social Media Tools */}
              <Route path="/tools/social" element={<SocialMediaToolPage presetPlatform="instagram" presetToolName="Social Media Downloader" />} />

              {/* Protected Dashboard */}
              <Route path="/dashboard" element={<RequireAuth><DashboardLayout /></RequireAuth>}>
                <Route index element={<DashboardOverview />} />
                <Route path="files" element={<MyFilesPage />} />
                <Route path="history" element={<MyFilesPage />} />
                <Route path="favorites" element={<DashboardFavoritesPage />} />
                <Route path="usage" element={<DashboardUsagePage />} />
                <Route path="settings" element={<DashboardSettingsPage />} />
                <Route path="subscription" element={<SubscriptionPage />} />
                <Route path="*" element={<DashboardOverview />} />
              </Route>

              {/* ─── Mobile Application Routes ────────────────────────────── */}
              <Route path="/m" element={<MobileHomePage />} />
              <Route path="/m/splash" element={<MobileSplashScreen />} />
              <Route path="/m/welcome" element={<MobileSplashScreen />} />
              <Route path="/m/files" element={<MobileFilesPage />} />
              <Route path="/m/ai-chat" element={<MobileAIChatPage />} />
              <Route path="/m/profile" element={<MobileProfilePage />} />
              <Route path="/m/subscription" element={<MobileSubscriptionPage />} />
              <Route path="/m/audio" element={<MobileAudioScreen />} />
              <Route path="/m/convert" element={<MobileConvertPage />} />
              <Route path="/m/tools" element={<MobileToolsPage />} />
              <Route path="/m/processing" element={<MobileProcessingScreen />} />
              <Route path="/m/success" element={<MobileSuccessScreen />} />
              <Route path="/m/error" element={<MobileErrorScreen />} />
              <Route path="/mobile" element={<Navigate to="/m" replace />} />

              {/* Catch-all */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </main>
        <SiteFooter />

      </BrowserRouter>
    </QueryClientProvider>
  );
};

export default App;
