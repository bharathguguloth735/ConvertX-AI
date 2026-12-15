import React, { Suspense } from 'react';
import { Navigate, RouteObject } from 'react-router-dom';
import { QueryErrorResetBoundary } from '@tanstack/react-query';
import { lazyDefault, lazyImport } from '@/utils/lazyImport';

// Guards & Loaders
import { RequireAuth, RequireAdmin, PageLoader, PDFConvertWrapper } from './guards';
import { ErrorBoundary } from '@/components/ErrorBoundary';

// ─── Route-Level Error Boundary + Suspense Wrapper ──────────────────────────
// Wraps lazy-loaded tool/page routes with QueryErrorResetBoundary, ErrorBoundary (crash recovery),
// and Suspense fallback (loading skeleton) so failures in one route reset cleanly and never break the app.
const ToolRoute: React.FC<{ children: React.ReactNode; section?: string }> = ({ children, section }) => (
  <QueryErrorResetBoundary>
    {({ reset }) => (
      <ErrorBoundary sectionName={section} onReset={reset}>
        <Suspense fallback={<PageLoader />}>
          {children}
        </Suspense>
      </ErrorBoundary>
    )}
  </QueryErrorResetBoundary>
);

// Public & Static Core Pages
import LandingPage from '@/pages/LandingPage';
const LoginPage = lazyImport(() => import('@/pages/auth'), 'LoginPage');
const RegisterPage = lazyImport(() => import('@/pages/auth'), 'RegisterPage');
const OAuthCallbackPage = lazyImport(() => import('@/pages/auth'), 'OAuthCallbackPage');
const VerifyEmailPage = lazyImport(() => import('@/pages/auth'), 'VerifyEmailPage');

const DashboardLayout = lazyImport(() => import('@/pages/dashboard'), 'DashboardLayout');
const DashboardOverview = lazyImport(() => import('@/pages/dashboard'), 'DashboardOverview');
const MyFilesPage = lazyImport(() => import('@/pages/dashboard'), 'MyFilesPage');
const WorkspacePage = lazyImport(() => import('@/pages/dashboard'), 'WorkspacePage');

// Legal Pages
const PrivacyPage = React.lazy(() => import('@/pages/legal/PrivacyPage'));
const TermsPage = React.lazy(() => import('@/pages/legal/TermsPage'));
const CancellationPage = React.lazy(() => import('@/pages/legal/CancellationPage'));
const RefundPage = React.lazy(() => import('@/pages/legal/RefundPage'));
const CookiePage = React.lazy(() => import('@/pages/legal/CookiePage'));
const AccessibilityPage = React.lazy(() => import('@/pages/legal/AccessibilityPage'));

// ─── Code-Split Lazy Loaded Tools & Pages ─────────────────────────────────────
const AllToolsPage = React.lazy(() => import('@/pages/AllToolsPage'));

const PDFCompressTool = lazyImport(() => import('@/tools/FileToolPage'), 'PDFCompressTool');
const ImageCropTool = lazyImport(() => import('@/tools/FileToolPage'), 'ImageCropTool');
const ImageCompressorTool = lazyImport(() => import('@/tools/FileToolPage'), 'ImageCompressorTool');
const ImageConverterTool = lazyImport(() => import('@/tools/FileToolPage'), 'ImageConverterTool');
const ImageResizeTool = lazyImport(() => import('@/tools/FileToolPage'), 'ImageResizeTool');
const ImageRotateTool = lazyImport(() => import('@/tools/FileToolPage'), 'ImageRotateTool');
const MP3CutterTool = lazyImport(() => import('@/tools/FileToolPage'), 'MP3CutterTool');
const AudioConverterTool = lazyImport(() => import('@/tools/FileToolPage'), 'AudioConverterTool');
const AudioCompressTool = lazyImport(() => import('@/tools/FileToolPage'), 'AudioCompressTool');
const VideoCutterTool = lazyImport(() => import('@/tools/FileToolPage'), 'VideoCutterTool');
const VideoToMP3Tool = lazyImport(() => import('@/tools/FileToolPage'), 'VideoToMP3Tool');
const VideoCompressTool = lazyImport(() => import('@/tools/FileToolPage'), 'VideoCompressTool');
const PDFConvertTool = lazyImport(() => import('@/tools/FileToolPage'), 'PDFConvertTool');
const PDFProtectTool = lazyImport(() => import('@/tools/FileToolPage'), 'PDFProtectTool');
const PDFUnlockTool = lazyImport(() => import('@/tools/FileToolPage'), 'PDFUnlockTool');
const PDFExtractPagesTool = lazyImport(() => import('@/tools/FileToolPage'), 'PDFExtractPagesTool');
const PDFRemovePagesTool = lazyImport(() => import('@/tools/FileToolPage'), 'PDFRemovePagesTool');
const PDFAddPagesTool = lazyImport(() => import('@/tools/FileToolPage'), 'PDFAddPagesTool');
const PDFAddPageNumbersTool = lazyImport(() => import('@/tools/FileToolPage'), 'PDFAddPageNumbersTool');
const PDFSplitTool = lazyImport(() => import('@/tools/FileToolPage'), 'PDFSplitTool');
const PDFRotateTool = lazyImport(() => import('@/tools/FileToolPage'), 'PDFRotateTool');
const PDFWatermarkTool = lazyImport(() => import('@/tools/FileToolPage'), 'PDFWatermarkTool');
const PDFRepairTool = lazyImport(() => import('@/tools/FileToolPage'), 'PDFRepairTool');
const PDFCropTool = React.lazy(() => import('@/tools/pdf/PdfTools').then(m => ({ default: m.PDFCropTool })));

const PDFMergerTool = React.lazy(() => import('@/tools/PDFMergerTool'));
const PDFPageGridPage = React.lazy(() => import('@/tools/PDFPageGridPage'));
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
const OCRTool = React.lazy(() => import('@/tools/OCRTool'));

const InvoiceAIPage = React.lazy(() => import('@/pages/ai/InvoiceAIPage'));
const ResumeAIPage = React.lazy(() => import('@/pages/ai/ResumeAIPage'));
const AITranslatorPage = React.lazy(() => import('@/pages/ai/AITranslatorPage'));
const AskDocumentPage = React.lazy(() => import('@/pages/ai/AskDocumentPage'));
const AIDocumentClassifierPage = React.lazy(() => import('@/pages/ai/AIDocumentClassifierPage'));
const AudioTranscriptionPage = React.lazy(() => import('@/pages/ai/AudioTranscriptionPage'));
const AIDocumentAnalyzerPage = React.lazy(() => import('@/pages/AIDocumentAnalyzerPage'));

const SocialMediaToolPage = React.lazy(() => import('@/tools/SocialMediaToolPage'));
const AdminPage = lazyDefault(() => import('@/pages/AdminPage'));
const AdminLoginPage = React.lazy(() => import('@/pages/AdminLoginPage').then(m => ({ default: m.AdminLoginPage })));
const SubscriptionPage = lazyDefault(() => import('@/pages/SubscriptionPage'));
const DashboardSettingsPage = React.lazy(() => import('@/pages/DashboardSettingsPage').then(m => ({ default: m.DashboardSettingsPage })));
const DashboardFavoritesPage = React.lazy(() => import('@/pages/DashboardFavoritesPage').then(m => ({ default: m.DashboardFavoritesPage })));
const DashboardUsagePage = React.lazy(() => import('@/pages/DashboardUsagePage').then(m => ({ default: m.DashboardUsagePage })));

const AboutPage = React.lazy(() => import('@/pages/company/AboutPage'));
const BlogPage = React.lazy(() => import('@/pages/company/BlogPage'));
const PricingPage = React.lazy(() => import('@/pages/company/PricingPage'));
const ContactPage = React.lazy(() => import('@/pages/company/ContactPage'));
const ApiDocsPage = React.lazy(() => import('@/pages/company/ApiDocsPage'));
const KnowledgeBasePage = React.lazy(() => import('@/pages/company/KnowledgeBasePage'));
const CareersPage = React.lazy(() => import('@/pages/company/CareersPage'));
const NotFoundPage = React.lazy(() => import('@/pages/NotFoundPage'));
const ResetPasswordPage = React.lazy(() => import('@/pages/ResetPasswordPage'));
const WorkspaceInvitePage = React.lazy(() => import('@/pages/WorkspaceInvitePage'));

// ─── Declarative Route Configuration Manifest ─────────────────────────────────

export const routesConfig: RouteObject[] = [
  // Home & Public Auth Routes
  { path: '/', element: <ErrorBoundary sectionName="Home"><LandingPage /></ErrorBoundary> },
  { path: '/login', element: <ToolRoute section="Login"><LoginPage /></ToolRoute> },
  { path: '/register', element: <ToolRoute section="Register"><RegisterPage /></ToolRoute> },
  { path: '/verify-email', element: <ToolRoute section="Email Verification"><VerifyEmailPage /></ToolRoute> },
  { path: '/reset-password', element: <ToolRoute section="Reset Password"><ResetPasswordPage /></ToolRoute> },
  { path: '/workspace/invite', element: <ToolRoute section="Workspace Invitation"><WorkspaceInvitePage /></ToolRoute> },
  { path: '/admin/login', element: <ToolRoute section="Admin Login"><AdminLoginPage /></ToolRoute> },
  { path: '/auth/callback', element: <ToolRoute section="OAuth Callback"><OAuthCallbackPage /></ToolRoute> },
  {
    path: '/admin',
    element: (
      <ToolRoute section="Admin Portal">
        <RequireAdmin>
          <AdminPage />
        </RequireAdmin>
      </ToolRoute>
    ),
  },

  // Tools Catalog
  {
    path: '/tools',
    element: (
      <ToolRoute section="Tools Catalog">
        <AllToolsPage />
      </ToolRoute>
    ),
  },

  // PDF Edit Studio
  { path: '/tools/pdf/edit', element: <ToolRoute section="PDF Editor"><PDFSignatureStudioPage defaultMode="edit_text" /></ToolRoute> },
  { path: '/tools/pdf/forms', element: <Navigate to="/tools/pdf/edit" replace /> },
  { path: '/tools/pdf/sign', element: <Navigate to="/tools/pdf/edit" replace /> },
  { path: '/tools/pdf/redact', element: <Navigate to="/tools/pdf/edit" replace /> },

  // Batch Converter
  { path: '/tools/batch-converter', element: <ToolRoute section="Batch Converter"><BatchConverterPage /></ToolRoute> },
  { path: '/tools/batch', element: <Navigate to="/tools/batch-converter" replace /> },
  { path: '/batch', element: <Navigate to="/tools/batch-converter" replace /> },

  // PDF Operations & Conversions
  { path: '/tools/pdf/convert', element: <ToolRoute section="PDF Convert"><PDFConvertWrapper toolComponent={PDFConvertTool} /></ToolRoute> },
  { path: '/tools/pdf/to-md', element: <ToolRoute section="PDF to Markdown"><PDFConvertTool operation="to_md" /></ToolRoute> },
  { path: '/tools/pdf-to-md', element: <Navigate to="/tools/pdf/to-md" replace /> },
  { path: '/tools/pdf/to-word', element: <ToolRoute section="PDF to Word"><PDFConvertTool operation="to_docx" /></ToolRoute> },
  { path: '/tools/pdf-to-word', element: <Navigate to="/tools/pdf/to-word" replace /> },
  { path: '/tools/pdf/to-jpg', element: <ToolRoute section="PDF to JPG"><PDFConvertTool operation="to_jpg" /></ToolRoute> },
  { path: '/tools/pdf-to-jpg', element: <Navigate to="/tools/pdf/to-jpg" replace /> },
  { path: '/tools/pdf/to-excel', element: <ToolRoute section="PDF to Excel"><PDFConvertTool operation="to_xlsx" /></ToolRoute> },
  { path: '/tools/pdf-to-excel', element: <Navigate to="/tools/pdf/to-excel" replace /> },
  { path: '/tools/pdf/to-powerpoint', element: <ToolRoute section="PDF to PowerPoint"><PDFConvertTool operation="to_pptx" /></ToolRoute> },
  { path: '/tools/pdf-to-powerpoint', element: <Navigate to="/tools/pdf/to-powerpoint" replace /> },
  { path: '/tools/pdf/to-txt', element: <ToolRoute section="PDF to Text"><PDFConvertTool operation="to_txt" /></ToolRoute> },
  { path: '/tools/pdf-to-txt', element: <Navigate to="/tools/pdf/to-txt" replace /> },
  { path: '/tools/pdf/compress', element: <ToolRoute section="PDF Compress"><PDFCompressTool /></ToolRoute> },
  { path: '/tools/pdf/merge', element: <ToolRoute section="PDF Merge"><PDFMergerTool /></ToolRoute> },
  { path: '/tools/pdf/page-grid', element: <ErrorBoundary sectionName="PDF Page Grid"><PDFPageGridPage /></ErrorBoundary> },
  { path: '/tools/pdf/split', element: <ToolRoute section="PDF Split"><PDFSplitTool /></ToolRoute> },
  { path: '/tools/pdf/rotate', element: <ToolRoute section="PDF Rotate"><PDFRotateTool /></ToolRoute> },
  { path: '/tools/pdf/watermark', element: <ToolRoute section="PDF Watermark"><PDFWatermarkTool /></ToolRoute> },
  { path: '/tools/pdf/protect', element: <ToolRoute section="PDF Protect"><PDFProtectTool /></ToolRoute> },
  { path: '/tools/pdf/unlock', element: <ToolRoute section="PDF Unlock"><PDFUnlockTool /></ToolRoute> },
  { path: '/tools/pdf/extract-pages', element: <ToolRoute section="PDF Extract Pages"><PDFExtractPagesTool /></ToolRoute> },
  { path: '/tools/pdf/remove-pages', element: <ToolRoute section="PDF Remove Pages"><PDFRemovePagesTool /></ToolRoute> },
  { path: '/tools/pdf/add-pages', element: <ToolRoute section="PDF Add Pages"><PDFAddPagesTool /></ToolRoute> },
  { path: '/tools/pdf/add-page-numbers', element: <ToolRoute section="PDF Page Numbers"><PDFAddPageNumbersTool /></ToolRoute> },
  { path: '/tools/pdf/images-to-pdf', element: <ToolRoute section="Images to PDF"><ImagesToPDFTool /></ToolRoute> },
  { path: '/tools/pdf/repair', element: <ToolRoute section="PDF Repair"><PDFRepairTool /></ToolRoute> },
  { path: '/tools/pdf/crop', element: <ToolRoute section="PDF Crop"><PDFCropTool /></ToolRoute> },
  { path: '/tools/pdf/compare', element: <ToolRoute section="PDF Compare"><PDFCompareTool /></ToolRoute> },
  { path: '/tools/pdf/scan', element: <ToolRoute section="Scan to PDF"><ScanToPDFToolPage /></ToolRoute> },
  { path: '/tools/pdf/organize', element: <ToolRoute section="PDF Organize"><PDFOrganizeStudioPage /></ToolRoute> },
  // OCR — single canonical route with redirects from aliases
  { path: '/tools/ocr', element: <ToolRoute section="OCR"><OCRTool /></ToolRoute> },
  { path: '/tools/ocr-pdf', element: <Navigate to="/tools/ocr" replace /> },
  { path: '/tools/pdf/ocr', element: <Navigate to="/tools/ocr" replace /> },
  { path: '/tools/image/ocr', element: <Navigate to="/tools/ocr" replace /> },

  // Image Tools
  { path: '/tools/image/exam-resizer', element: <ToolRoute section="Exam Photo Resizer"><ExamPhotoSignatureTool /></ToolRoute> },
  { path: '/exam-resizer', element: <Navigate to="/tools/image/exam-resizer" replace /> },
  { path: '/tools/image/convert', element: <ToolRoute section="Image Converter"><ImageConverterTool /></ToolRoute> },
  { path: '/tools/image/crop', element: <ToolRoute section="Image Crop"><ImageCropTool /></ToolRoute> },
  { path: '/tools/image/resize', element: <ToolRoute section="Image Resize"><ImageResizeTool /></ToolRoute> },
  { path: '/tools/image/rotate', element: <ToolRoute section="Image Rotate"><ImageRotateTool /></ToolRoute> },
  { path: '/tools/image/compress', element: <ToolRoute section="Image Compress"><ImageCompressorTool /></ToolRoute> },

  // Audio & Video Tools
  { path: '/tools/audio/merge', element: <ToolRoute section="Audio Merger"><AudioMergerTool /></ToolRoute> },
  { path: '/tools/audio/cut', element: <ToolRoute section="MP3 Cutter"><MP3CutterTool /></ToolRoute> },
  { path: '/tools/audio/convert', element: <ToolRoute section="Audio Converter"><AudioConverterTool /></ToolRoute> },
  { path: '/tools/audio/compress', element: <ToolRoute section="Audio Compress"><AudioCompressTool /></ToolRoute> },
  { path: '/tools/audio/extract', element: <Navigate to="/tools/video/extract-audio" replace /> },
  { path: '/tools/video/merge', element: <ToolRoute section="Video Merger"><VideoMergerTool /></ToolRoute> },
  { path: '/tools/video/convert', element: <ToolRoute section="Video Converter"><VideoConverterTool /></ToolRoute> },
  { path: '/tools/video/cut', element: <ToolRoute section="Video Cutter"><VideoCutterTool /></ToolRoute> },
  { path: '/tools/video/extract-audio', element: <ToolRoute section="Video to Audio"><VideoToMP3Tool /></ToolRoute> },
  { path: '/tools/video/compress', element: <ToolRoute section="Video Compress"><VideoCompressTool /></ToolRoute> },

  // AI Document Tools
  { path: '/tools/ai/ocr', element: <Navigate to="/tools/ocr" replace /> },
  { path: '/tools/ai/analyzer', element: <ToolRoute section="AI Document Analyzer"><AIDocumentAnalyzerPage /></ToolRoute> },
  { path: '/ai-analyser', element: <Navigate to="/tools/ai/analyzer" replace /> },
  { path: '/ai-analyzer', element: <Navigate to="/tools/ai/analyzer" replace /> },
  { path: '/tools/ai/image-analysis', element: <Navigate to="/tools/ai/analyzer" replace /> },
  { path: '/tools/ai/ask-document', element: <Navigate to="/tools/ai/ask" replace /> },
  { path: '/tools/ai/ask', element: <ToolRoute section="Ask Your Document"><AskDocumentPage /></ToolRoute> },
  { path: '/tools/ai/chat', element: <Navigate to="/tools/ai/ask" replace /> },
  { path: '/tools/ai/classify', element: <ToolRoute section="Document Classifier"><AIDocumentClassifierPage /></ToolRoute> },
  { path: '/tools/transcribe', element: <ToolRoute section="Audio Transcription"><AudioTranscriptionPage /></ToolRoute> },
  { path: '/tools/ai/transcribe', element: <Navigate to="/tools/transcribe" replace /> },
  { path: '/tools/video/to-gif', element: <ToolRoute section="Video to GIF"><VideoToGifTool /></ToolRoute> },
  { path: '/tools/ai/invoice', element: <ToolRoute section="Invoice AI"><InvoiceAIPage /></ToolRoute> },
  { path: '/tools/ai/resume', element: <ToolRoute section="Resume AI"><ResumeAIPage /></ToolRoute> },
  { path: '/tools/ai/translate', element: <ToolRoute section="AI Translator"><AITranslatorPage /></ToolRoute> },
  { path: '/tools/ai', element: <Navigate to="/tools/ai/analyzer" replace /> },

  // Legacy Tool Aliases & Fallbacks — redirect to canonical paths
  { path: '/tools/convert/image', element: <Navigate to="/tools/image/convert" replace /> },
  { path: '/tools/convert/pdf', element: <Navigate to="/tools/pdf/convert" replace /> },
  { path: '/tools/image', element: <Navigate to="/tools/image/convert" replace /> },
  { path: '/tools/pdf', element: <Navigate to="/tools/pdf/convert" replace /> },
  { path: '/tools/audio', element: <Navigate to="/tools/audio/convert" replace /> },
  { path: '/tools/video', element: <Navigate to="/tools/video/convert" replace /> },

  // Company Pages
  { path: '/about', element: <ToolRoute section="About"><AboutPage /></ToolRoute> },
  { path: '/careers', element: <ToolRoute section="Careers"><CareersPage /></ToolRoute> },
  { path: '/blog', element: <ToolRoute section="Blog"><BlogPage /></ToolRoute> },
  { path: '/pricing', element: <ToolRoute section="Pricing"><PricingPage /></ToolRoute> },
  { path: '/contact', element: <ToolRoute section="Contact"><ContactPage /></ToolRoute> },
  { path: '/docs', element: <ToolRoute section="API Docs"><ApiDocsPage /></ToolRoute> },
  { path: '/api-docs', element: <Navigate to="/docs" replace /> },
  { path: '/developer', element: <Navigate to="/docs" replace /> },
  { path: '/help', element: <ToolRoute section="Knowledge Base"><KnowledgeBasePage /></ToolRoute> },
  { path: '/knowledge-base', element: <Navigate to="/help" replace /> },
  { path: '/kb', element: <Navigate to="/help" replace /> },

  // Legal Pages
  { path: '/legal', element: <Navigate to="/privacy" replace /> },
  { path: '/privacy', element: <ToolRoute section="Privacy Policy"><PrivacyPage /></ToolRoute> },
  { path: '/terms', element: <ToolRoute section="Terms of Service"><TermsPage /></ToolRoute> },
  { path: '/cancellation', element: <ToolRoute section="Cancellation Policy"><CancellationPage /></ToolRoute> },
  { path: '/cancellation-policy', element: <Navigate to="/cancellation" replace /> },
  { path: '/refund', element: <ToolRoute section="Refund Policy"><RefundPage /></ToolRoute> },
  { path: '/cookies', element: <ToolRoute section="Cookie Policy"><CookiePage /></ToolRoute> },
  { path: '/accessibility', element: <ToolRoute section="Accessibility"><AccessibilityPage /></ToolRoute> },

  // Social Media Tools
  {
    path: '/tools/social',
    element: <ToolRoute section="Social Media Downloader"><SocialMediaToolPage presetPlatform="instagram" presetToolName="Social Media Downloader" /></ToolRoute>,
  },

  // Protected User Dashboard (Nested Routes)
  {
    path: '/dashboard',
    element: (
      <ToolRoute section="User Dashboard">
        <RequireAuth>
          <DashboardLayout />
        </RequireAuth>
      </ToolRoute>
    ),
    children: [
      { index: true, element: <ToolRoute section="Dashboard Overview"><DashboardOverview /></ToolRoute> },
      { path: 'files', element: <ToolRoute section="My Files"><MyFilesPage /></ToolRoute> },
      { path: 'history', element: <Navigate to="/dashboard/files" replace /> },
      { path: 'favorites', element: <ToolRoute section="Favorites"><DashboardFavoritesPage /></ToolRoute> },
      { path: 'usage', element: <ToolRoute section="Usage Analytics"><DashboardUsagePage /></ToolRoute> },
      { path: 'settings', element: <ToolRoute section="Account Settings"><DashboardSettingsPage /></ToolRoute> },
      { path: 'subscription', element: <ToolRoute section="Subscription"><SubscriptionPage /></ToolRoute> },
      { path: 'workspace', element: <ToolRoute section="Workspace"><WorkspacePage /></ToolRoute> },
      { path: 'team', element: <Navigate to="/dashboard/workspace" replace /> },
      { path: '*', element: <Navigate to="/dashboard" replace /> },
    ],
  },

  // Consolidated Mobile Routes -> Canonical Responsive Design
  { path: '/m', element: <Navigate to="/" replace /> },
  { path: '/m/splash', element: <Navigate to="/" replace /> },
  { path: '/m/welcome', element: <Navigate to="/" replace /> },
  { path: '/m/files', element: <Navigate to="/dashboard/files" replace /> },
  { path: '/m/ai-chat', element: <Navigate to="/tools/ai/ask" replace /> },
  { path: '/m/profile', element: <Navigate to="/dashboard/settings" replace /> },
  { path: '/m/subscription', element: <Navigate to="/pricing" replace /> },
  { path: '/m/audio', element: <Navigate to="/tools/audio/merge" replace /> },
  { path: '/m/convert', element: <Navigate to="/tools" replace /> },
  { path: '/m/tools', element: <Navigate to="/tools" replace /> },
  { path: '/m/processing', element: <Navigate to="/dashboard" replace /> },
  { path: '/m/success', element: <Navigate to="/dashboard/files" replace /> },
  { path: '/m/error', element: <Navigate to="/dashboard" replace /> },
  { path: '/mobile', element: <Navigate to="/" replace /> },

  // Wildcard Catch-all Route
  { path: '*', element: <ToolRoute section="Page Not Found"><NotFoundPage /></ToolRoute> },
];
