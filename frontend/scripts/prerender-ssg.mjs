/**
 * ConvertXAI — Static Site Generation (SSG) Pre-render Engine
 * Generates static, SEO-optimized HTML pages with embedded OpenGraph,
 * Twitter Card, and Schema.org JSON-LD structured data for public landing routes.
 * Ensures search engine web crawlers (Googlebot, Bingbot) and social link scrapers
 * receive complete semantic HTML without relying on client-side JavaScript execution.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '../dist');
const templatePath = path.join(distDir, 'index.html');

const ROUTES = [
  {
    path: '/',
    title: 'ConvertXAI - Convert • Edit • Cut • Compress • Understand',
    description: 'ConvertXAI is the all-in-one privacy-first platform for high-performance file conversions, PDF editing, media processing, OCR, and AI document understanding.',
    keywords: 'file converter, pdf editor, video compressor, mp3 cutter, ai document analysis, ocr',
    heading: 'High-Performance File Conversion & AI Document Platform',
    subheading: '100% Free, Private & Secure. Process PDFs, videos, audio, and images in seconds with zero data retention.',
  },
  {
    path: '/tools',
    title: 'ConvertXAI - 50+ Free Online File & Media Tools',
    description: 'Explore over 50 professional-grade online tools to convert, edit, compress, and analyze PDF, DOCX, MP4, MP3, PNG, and more.',
    keywords: 'online tools, convert pdf, compress video, cut audio, free converters',
    heading: 'All-in-One Online Conversion Tools',
    subheading: 'Choose from 50+ specialized tools across PDF, media, OCR, and AI document analysis.',
  },
  {
    path: '/pricing',
    title: 'ConvertXAI - Transparent, Fair Pricing & Student Discounts',
    description: 'Affordable, flexible plans for individuals, teams, and enterprises. Enjoy unlimited conversions, larger file quotas, and priority AI processing.',
    keywords: 'pricing, plans, student discount, file conversion subscription',
    heading: 'Simple, Transparent Pricing',
    subheading: 'Get started for free or upgrade to Pro for high-speed batch processing and priority AI access.',
  },
  {
    path: '/docs',
    title: 'ConvertXAI - Developer API & OpenAPI Documentation',
    description: 'Integrate ConvertXAI into your software using our RESTful APIs. Supports PDF manipulation, media transcoding, OCR, and AI RAG endpoints.',
    keywords: 'developer api, rest api, openapi, swagger, file conversion api',
    heading: 'Developer API Documentation',
    subheading: 'Robust, enterprise-grade REST APIs for automated file processing and AI document understanding.',
  },
];

export function generatePrerenderedHtml(templateHtml, route) {
  let html = templateHtml;

  // 1. Replace Title
  html = html.replace(/<title>.*?<\/title>/i, `<title>${route.title}</title>`);

  // 2. Generate SEO Meta Tags
  const canonicalUrl = `https://convertxai.com${route.path === '/' ? '' : route.path}`;
  const seoTags = `
    <!-- Pre-rendered Static SEO & Social Meta Tags -->
    <meta name="description" content="${route.description}" />
    <meta name="keywords" content="${route.keywords}" />
    <link rel="canonical" href="${canonicalUrl}" />
    <meta property="og:title" content="${route.title}" />
    <meta property="og:description" content="${route.description}" />
    <meta property="og:url" content="${canonicalUrl}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="ConvertXAI" />
    <meta property="og:image" content="https://convertxai.com/logo.png" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${route.title}" />
    <meta name="twitter:description" content="${route.description}" />
    <meta name="twitter:image" content="https://convertxai.com/logo.png" />
    <script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      "name": "ConvertXAI",
      "url": "${canonicalUrl}",
      "description": "${route.description}",
      "applicationCategory": "BusinessApplication",
      "operatingSystem": "All"
    }
    </script>
  `;

  html = html.replace('</head>', `${seoTags}\n</head>`);

  // 3. Inject Semantic Pre-rendered Content into #root for Crawlers
  const prerenderedBody = `
    <div id="prerender-content" class="sr-only" aria-hidden="true" style="display:none;">
      <header>
        <nav aria-label="Main Navigation">
          <a href="/">Home</a>
          <a href="/tools">All Tools</a>
          <a href="/pricing">Pricing</a>
          <a href="/docs">API Docs</a>
        </nav>
      </header>
      <main>
        <h1>${route.heading}</h1>
        <p>${route.subheading}</p>
      </main>
      <footer>
        <p>© 2026 ConvertXAI. All rights reserved. 256-Bit SSL Encrypted & Private.</p>
      </footer>
    </div>
  `;

  html = html.replace('<div id="root"></div>', `<div id="root">${prerenderedBody}</div>`);
  return html;
}

export function runPrerender() {
  if (!fs.existsSync(templatePath)) {
    console.log('[SSG Prerender] dist/index.html not found (run vite build first). Skipping pre-rendering.');
    return;
  }

  const templateHtml = fs.readFileSync(templatePath, 'utf-8');
  console.log(`[SSG Prerender] Pre-rendering ${ROUTES.length} static public routes for SEO...`);

  for (const route of ROUTES) {
    const outputHtml = generatePrerenderedHtml(templateHtml, route);
    if (route.path === '/') {
      fs.writeFileSync(templatePath, outputHtml, 'utf-8');
      console.log(`[SSG Prerender] Generated static SEO page for: /`);
    } else {
      const routeDir = path.join(distDir, route.path.replace(/^\//, ''));
      fs.mkdirSync(routeDir, { recursive: true });
      fs.writeFileSync(path.join(routeDir, 'index.html'), outputHtml, 'utf-8');
      console.log(`[SSG Prerender] Generated static SEO page for: ${route.path}`);
    }
  }

  console.log('[SSG Prerender] Static Site Generation complete!');
}

// Execute when invoked directly
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runPrerender();
}
