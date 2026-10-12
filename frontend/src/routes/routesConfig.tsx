import React, { Suspense } from 'react';
import { Navigate, RouteObject } from 'react-router-dom';

// Guards & Loaders
import { RequireAuth, RequireAdmin, PageLoader, PDFConvertWrapper } from './guards';
import { ErrorBoundary } from '@/components/ErrorBoundary';

// Public & Static Core Pages
import LandingPage from '@/pages/LandingPage';
import { LoginPage, RegisterPage, OAuthCallbackPage, VerifyEmailPage } from '@/pages/auth';
import { DashboardLayout, DashboardOverview, MyFilesPage } from '@/pages/dashboard';

// Legal Pages
import PrivacyPage from '@/pages/legal/PrivacyPage';
import TermsPage from '@/pages/legal/TermsPage';
import RefundPage from '@/pages/legal/RefundPage';
import CookiePage from '@/pages/legal/CookiePage';
import AccessibilityPage from '@/pages/legal/AccessibilityPage';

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

// Mobile Screens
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

// ─── Declarative Route Configuration Manifest ─────────────────────────────────

export const routesConfig: RouteObject[] = [
  // Home & Public Auth Routes
  { path: '/', element: <LandingPage /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/verify-email', element: <VerifyEmailPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  { path: '/admin/login', element: <AdminLoginPage /> },
  { path: '/auth/callback', element: <OAuthCallbackPage /> },
  {
    path: '/admin',
    element: (
      <ErrorBoundary sectionName="Admin Portal">
        <RequireAdmin>
          <AdminPage />
        </RequireAdmin>
      </ErrorBoundary>
    ),
  },

  // Tools Catalog
  {
    path: '/tools',
    element: (
      <Suspense fallback={<PageLoader />}>
        <AllToolsPage />
      </Suspense>
    ),
  },

  // PDF Edit Studio
  { path: '/tools/pdf/edit', element: <PDFSignatureStudioPage defaultMode="edit_text" /> },
  { path: '/tools/pdf/forms', element: <Navigate to="/tools/pdf/edit" replace /> },
  { path: '/tools/pdf/sign', element: <Navigate to="/tools/pdf/edit" replace /> },
  { path: '/tools/pdf/redact', element: <Navigate to="/tools/pdf/edit" replace /> },

  // Batch Converter
  { path: '/tools/batch-converter', element: <BatchConverterPage /> },
  { path: '/batch-converter', element: <BatchConverterPage /> },

  // PDF Operations & Conversions
  { path: '/tools/pdf/convert', element: <PDFConvertWrapper toolComponent={PDFConvertTool} /> },
  { path: '/tools/pdf/to-md', element: <PDFConvertTool operation="to_md" /> },
  { path: '/tools/pdf-to-md', element: <PDFConvertTool operation="to_md" /> },
  { path: '/tools/pdf/to-word', element: <PDFConvertTool operation="to_docx" /> },
  { path: '/tools/pdf-to-word', element: <PDFConvertTool operation="to_docx" /> },
  { path: '/tools/pdf/to-jpg', element: <PDFConvertTool operation="to_jpg" /> },
  { path: '/tools/pdf-to-jpg', element: <PDFConvertTool operation="to_jpg" /> },
  { path: '/tools/pdf/to-excel', element: <PDFConvertTool operation="to_xlsx" /> },
  { path: '/tools/pdf-to-excel', element: <PDFConvertTool operation="to_xlsx" /> },
  { path: '/tools/pdf/to-powerpoint', element: <PDFConvertTool operation="to_pptx" /> },
  { path: '/tools/pdf-to-powerpoint', element: <PDFConvertTool operation="to_pptx" /> },
  { path: '/tools/pdf/to-txt', element: <PDFConvertTool operation="to_txt" /> },
  { path: '/tools/pdf-to-txt', element: <PDFConvertTool operation="to_txt" /> },
  { path: '/tools/pdf/compress', element: <PDFCompressTool /> },
  { path: '/tools/pdf/merge', element: <PDFMergerTool /> },
  { path: '/tools/pdf/split', element: <PDFSplitTool /> },
  { path: '/tools/pdf/rotate', element: <PDFRotateTool /> },
  { path: '/tools/pdf/watermark', element: <PDFWatermarkTool /> },
  { path: '/tools/pdf/protect', element: <PDFProtectTool /> },
  { path: '/tools/pdf/unlock', element: <PDFUnlockTool /> },
  { path: '/tools/pdf/extract-pages', element: <PDFExtractPagesTool /> },
  { path: '/tools/pdf/remove-pages', element: <PDFRemovePagesTool /> },
  { path: '/tools/pdf/add-pages', element: <PDFAddPagesTool /> },
  { path: '/tools/pdf/add-page-numbers', element: <PDFAddPageNumbersTool /> },
  { path: '/tools/pdf/images-to-pdf', element: <ImagesToPDFTool /> },
  { path: '/tools/pdf/repair', element: <PDFRepairTool /> },
  { path: '/tools/pdf/crop', element: <PDFCropTool /> },
  {
    path: '/tools/pdf/compare',
    element: (
      <Suspense fallback={<PageLoader />}>
        <PDFCompareTool />
      </Suspense>
    ),
  },
  { path: '/tools/pdf/scan', element: <ScanToPDFToolPage /> },
  { path: '/tools/pdf/organize', element: <PDFOrganizeStudioPage /> },

  // Image Tools
  { path: '/tools/image/exam-resizer', element: <ExamPhotoSignatureTool /> },
  { path: '/exam-resizer', element: <ExamPhotoSignatureTool /> },
  { path: '/tools/image/convert', element: <ImageConverterTool /> },
  { path: '/tools/image/crop', element: <ImageCropTool /> },
  { path: '/tools/image/resize', element: <ImageResizeTool /> },
  { path: '/tools/image/rotate', element: <ImageRotateTool /> },
  { path: '/tools/image/compress', element: <ImageCompressorTool /> },

  // Audio & Video Tools
  { path: '/tools/audio/merge', element: <AudioMergerTool /> },
  { path: '/tools/audio/cut', element: <MP3CutterTool /> },
  { path: '/tools/audio/convert', element: <AudioConverterTool /> },
  { path: '/tools/audio/compress', element: <AudioCompressTool /> },
  { path: '/tools/audio/extract', element: <VideoToMP3Tool /> },
  { path: '/tools/video/merge', element: <VideoMergerTool /> },
  { path: '/tools/video/convert', element: <VideoConverterTool /> },
  { path: '/tools/video/cut', element: <VideoCutterTool /> },
  { path: '/tools/video/extract-audio', element: <VideoToMP3Tool /> },
  { path: '/tools/video/compress', element: <VideoCompressTool /> },

  // AI Document Tools
  { path: '/tools/ocr', element: <Navigate to="/tools" replace /> },
  { path: '/tools/ai/ocr', element: <Navigate to="/tools" replace /> },
  { path: '/tools/ai/analyzer', element: <AIDocumentAnalyzerPage /> },
  { path: '/ai-analyser', element: <AIDocumentAnalyzerPage /> },
  { path: '/ai-analyzer', element: <AIDocumentAnalyzerPage /> },
  { path: '/tools/ai/summarize', element: <AISummarizerPage /> },
  { path: '/tools/ai/summarize-image', element: <Navigate to="/tools/ai/summarize" replace /> },
  { path: '/tools/ai/image-analysis', element: <Navigate to="/tools/ai/analyzer" replace /> },
  { path: '/tools/ai/ask-document', element: <AskDocumentPage /> },
  { path: '/tools/ai/chat', element: <Navigate to="/tools/ai/ask-document" replace /> },
  { path: '/tools/ai/classify', element: <AIDocumentClassifierPage /> },
  { path: '/tools/transcribe', element: <AudioTranscriptionPage /> },
  { path: '/tools/ai/transcribe', element: <Navigate to="/tools/transcribe" replace /> },
  { path: '/tools/video/to-gif', element: <VideoToGifTool /> },
  { path: '/tools/ai/invoice', element: <InvoiceAIPage /> },
  { path: '/tools/ai/resume', element: <ResumeAIPage /> },
  { path: '/tools/ai/translate', element: <AITranslatorPage /> },
  { path: '/tools/ai', element: <AIDocumentAnalyzerPage /> },

  // Legacy Tool Aliases & Fallbacks
  { path: '/tools/convert/image', element: <Navigate to="/tools/image/convert" replace /> },
  { path: '/tools/convert/pdf', element: <Navigate to="/tools/pdf/convert" replace /> },
  { path: '/tools/image', element: <Navigate to="/tools/image/convert" replace /> },
  { path: '/tools/pdf', element: <Navigate to="/tools/pdf/convert" replace /> },
  { path: '/tools/audio', element: <Navigate to="/tools/audio/convert" replace /> },
  { path: '/tools/video', element: <Navigate to="/tools/video/convert" replace /> },

  // Company Pages
  { path: '/about', element: <AboutPage /> },
  { path: '/blog', element: <BlogPage /> },
  { path: '/pricing', element: <PricingPage /> },
  { path: '/contact', element: <ContactPage /> },
  { path: '/docs', element: <ApiDocsPage /> },
  { path: '/api-docs', element: <ApiDocsPage /> },
  { path: '/developer', element: <Navigate to="/docs" replace /> },

  // Legal Pages
  { path: '/legal', element: <Navigate to="/privacy" replace /> },
  { path: '/privacy', element: <PrivacyPage /> },
  { path: '/terms', element: <TermsPage /> },
  { path: '/refund', element: <RefundPage /> },
  { path: '/cookies', element: <CookiePage /> },
  { path: '/accessibility', element: <AccessibilityPage /> },

  // Social Media Tools
  {
    path: '/tools/social',
    element: <SocialMediaToolPage presetPlatform="instagram" presetToolName="Social Media Downloader" />,
  },

  // Protected User Dashboard (Nested Routes)
  {
    path: '/dashboard',
    element: (
      <ErrorBoundary sectionName="User Dashboard">
        <RequireAuth>
          <DashboardLayout />
        </RequireAuth>
      </ErrorBoundary>
    ),
    children: [
      { index: true, element: <DashboardOverview /> },
      { path: 'files', element: <MyFilesPage /> },
      { path: 'history', element: <MyFilesPage /> },
      { path: 'favorites', element: <DashboardFavoritesPage /> },
      { path: 'usage', element: <DashboardUsagePage /> },
      { path: 'settings', element: <DashboardSettingsPage /> },
      { path: 'subscription', element: <SubscriptionPage /> },
      { path: '*', element: <DashboardOverview /> },
    ],
  },

  // Mobile Application Routes
  { path: '/m', element: <MobileHomePage /> },
  { path: '/m/splash', element: <MobileSplashScreen /> },
  { path: '/m/welcome', element: <MobileSplashScreen /> },
  { path: '/m/files', element: <MobileFilesPage /> },
  { path: '/m/ai-chat', element: <MobileAIChatPage /> },
  { path: '/m/profile', element: <MobileProfilePage /> },
  { path: '/m/subscription', element: <MobileSubscriptionPage /> },
  { path: '/m/audio', element: <MobileAudioScreen /> },
  { path: '/m/convert', element: <MobileConvertPage /> },
  { path: '/m/tools', element: <MobileToolsPage /> },
  { path: '/m/processing', element: <MobileProcessingScreen /> },
  { path: '/m/success', element: <MobileSuccessScreen /> },
  { path: '/m/error', element: <MobileErrorScreen /> },
  { path: '/mobile', element: <Navigate to="/m" replace /> },

  // Wildcard Catch-all Route
  { path: '*', element: <NotFoundPage /> },
];
