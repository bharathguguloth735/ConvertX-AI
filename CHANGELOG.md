# Changelog

All notable changes to the ConvertX AI project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Upcoming features and scheduled enhancements.

## [1.0.0] - 2026-11-21

### Added
- **71+ tools across 7 categories**:
  - **PDF Tools**: Merge, split, compress, rotate, protect, unlock, watermark, extract text and images, remove pages, add pages, add page numbers, repair corrupted documents, compare PDFs, crop, edit, scan, and reorder/organize pages.
  - **Document Conversion**: Bi-directional conversion for Word, Excel, PowerPoint, and HTML to/from PDF, plus Word export to TXT, MD, HTML, JPG, PNG, TIFF, SVG, RTF, ODT, and XML.
  - **Image Processing**: Convert formats, resize, crop, rotate, compress, batch converter, and exam photo & signature formatting.
  - **Audio Processing**: MP3 cutter, audio converter, audio compressor, audio merger, audio extraction from video, and automated transcription.
  - **Video Processing**: Video cutter, video converter, video compressor, video merger, video-to-MP3 audio extractor, and video-to-GIF converter.
  - **Social Media Downloader**: Multi-platform video and media downloader for YouTube, Instagram, TikTok, Facebook, Twitter/X, and Pinterest.
  - **AI Document Intelligence**: Document Analyzer, Summarizer, Ask Document RAG (Retrieval-Augmented Generation), Invoice AI parser, Resume AI parser, multilingual Translator, and Document Classifier.
- **Authentication & Authorization**: Full authentication system with JWT supporting symmetric (`HS256`) and asymmetric (`RS256`) signing, OAuth2 social login (Google, Facebook), email verification workflows, and secure password reset.
- **Subscriptions & Billing**: 5-tier subscription system (Free, Student, Pro, Business, Enterprise) with dual payment gateway integration via Stripe and Razorpay.
- **Admin Panel**: Administrative dashboard featuring user management, real-time system stats, and a global maintenance mode switch.
- **Enterprise Security**: Content Security Policy (CSP) with dynamic per-request nonces, distributed rate limiting, Cloudflare Turnstile CAPTCHA integration, ClamAV antivirus file scanning, comprehensive file validation, PII redaction, envelope encryption, and input sanitization.
- **Internationalization (i18n)**: Multi-language support for English and Hindi with 370+ localized translation keys.
- **CI/CD Pipeline**: Automated GitHub Actions pipelines covering backend test suites, frontend build, Docker image packaging, Alembic migration verification gate, secret scanning, and automated dependency CVE security audits.
- **Kubernetes Deployment**: Production Kubernetes deployment configuration featuring a custom Helm chart, Horizontal Pod Autoscaler (HPA) policies, and Nginx Ingress routing.
- **Monitoring & Observability**: Production Grafana dashboards, Prometheus alerting rules, Sentry APM error tracking, and distributed OpenTelemetry tracing.
- **Health Probes & Metrics**: System health endpoints (`/health/live`, `/health/ready`) and Prometheus metrics exposition (`/metrics`).
- **Asynchronous Task Processing**: Celery distributed task workers handling dedicated queues for AI, audio, batch processing, file cleanup, transactional emails, image processing, PDF pipelines, video processing, and webhooks.
- **Developer API**: Public REST API offering granular API key management and permission scopes.
- **GDPR Compliance**: Dedicated privacy compliance endpoints for user data export and account/data deletion.
- **Workspaces**: Workspace support for multi-project management and team asset organization.
- **Student Verification**: Verification flow enabling verified students to claim academic discounts.
- **Contact & Feedback**: Rate-limited contact submission form and user rating/feedback system.

[Unreleased]: https://github.com/bharathguguloth735/ConvertX-AI/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/bharathguguloth735/ConvertX-AI/releases/tag/v1.0.0
