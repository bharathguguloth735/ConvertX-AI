import React, { useEffect } from 'react';
import { ALL_TOOLS } from '@/utils/tools';

export interface SeoHeadProps {
  title?: string;
  description?: string;
  canonicalPath?: string;
  keywords?: string;
  toolId?: string;
  ogType?: 'website' | 'article' | 'product';
  schema?: Record<string, unknown>;
}

const FALLBACK_BASE_URL = 'https://convertx-ai.vercel.app';
const ENV_SITE_URL =
  typeof import.meta !== 'undefined'
    ? (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_SITE_URL
    : undefined;
const CONFIGURED_BASE_URL =
  typeof ENV_SITE_URL === 'string' && ENV_SITE_URL.trim()
    ? ENV_SITE_URL.trim().replace(/\/+$/, '')
    : FALLBACK_BASE_URL;

export function resolveSiteBaseUrl(): string {
  if (
    typeof window !== 'undefined' &&
    window.location?.origin &&
    /^https?:\/\//i.test(window.location.origin) &&
    !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(window.location.origin)
  ) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return CONFIGURED_BASE_URL;
}

export const BRAND_NAME = 'ConvertXAI';
export const BRAND_TITLE_SEPARATOR = '-';
export const BRAND_PREFIX = `${BRAND_NAME} ${BRAND_TITLE_SEPARATOR} `;
export const DEFAULT_TAGLINE = 'Convert • Edit • Cut • Compress • Understand';
export const DEFAULT_BRAND_TITLE = `${BRAND_PREFIX}${DEFAULT_TAGLINE}`;
const DEFAULT_DESCRIPTION =
  'ConvertXAI - Convert • Edit • Cut • Compress • Understand. The All-in-One AI Workspace to process PDFs, documents, images, audio, and videos in seconds.';

/**
 * Format browser tab titles so they lead cleanly with "ConvertXAI - " using a compact hyphen.
 */
export function formatBrandTitle(raw?: string): string {
  if (!raw) return DEFAULT_BRAND_TITLE;

  let clean = raw.replace(/\s*[|—–-]\s*ConvertX\s*AI.*$/i, '').trim();
  if (/^ConvertX\s*AI\s*[—–-]\s*/i.test(clean)) {
    clean = clean.replace(/^ConvertX\s*AI\s*[—–-]\s*/i, '').trim();
  }
  if (!clean) return DEFAULT_BRAND_TITLE;
  return `${BRAND_PREFIX}${clean}`;
}

export const SeoHead: React.FC<SeoHeadProps> = ({
  title,
  description,
  canonicalPath,
  keywords,
  toolId,
  ogType = 'website',
  schema,
}) => {
  useEffect(() => {
    // 1. Resolve Tool Metadata if toolId is provided
    let finalTitle = title;
    let finalDesc = description;
    let finalKeywords = keywords;

    if (toolId) {
      const tool = ALL_TOOLS.find((t) => t.id === toolId);
      if (tool) {
        if (!finalTitle) {
          finalTitle = `${BRAND_PREFIX}${tool.title}`;
        }
        if (!finalDesc) {
          finalDesc = `${tool.description}. 100% free, fast, secure, and private on-device processing.`;
        }
        if (!finalKeywords) {
          finalKeywords = `${tool.title}, convert ${tool.title}, online ${tool.title}, free ${tool.title}, ${tool.acceptedFormats.join(', ')}, ${BRAND_NAME}`;
        }
      }
    }

    finalTitle = formatBrandTitle(finalTitle);
    finalDesc = finalDesc || DEFAULT_DESCRIPTION;

    // 2. Set Document Title
    document.title = finalTitle;

    // 3. Helper to update or create meta tags cleanly without leaving duplicates
    const setMetaTag = (attributeName: 'name' | 'property', attrValue: string, content: string) => {
      const matches = Array.from(
        document.querySelectorAll(`meta[${attributeName}="${attrValue}"]`)
      ) as HTMLMetaElement[];
      let element = matches[0] || null;
      if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attributeName, attrValue);
        document.head.appendChild(element);
      }
      element.setAttribute('content', content);
      for (let i = 1; i < matches.length; i += 1) {
        matches[i].remove();
      }
    };

    const baseUrl = resolveSiteBaseUrl();
    const normalizedPath = canonicalPath
      ? canonicalPath.startsWith('/')
        ? canonicalPath
        : `/${canonicalPath}`
      : window.location?.pathname || '/';
    const url = normalizedPath === '/' ? `${baseUrl}/` : `${baseUrl}${normalizedPath}`;

    // Standard SEO Tags
    setMetaTag('name', 'description', finalDesc);
    if (finalKeywords) {
      setMetaTag('name', 'keywords', finalKeywords);
    }

    // OpenGraph Tags
    setMetaTag('property', 'og:title', finalTitle);
    setMetaTag('property', 'og:description', finalDesc);
    setMetaTag('property', 'og:type', ogType);
    setMetaTag('property', 'og:url', url);
    setMetaTag('property', 'og:site_name', BRAND_NAME);
    setMetaTag('property', 'og:image', `${baseUrl}/logo.png`);

    // Twitter Tags
    setMetaTag('name', 'twitter:card', 'summary_large_image');
    setMetaTag('name', 'twitter:title', finalTitle);
    setMetaTag('name', 'twitter:description', finalDesc);
    setMetaTag('name', 'twitter:image', `${baseUrl}/logo.png`);

    // 4. Canonical Link Tag (deduplicate if pre-rendered/static markup left extras)
    const canonicalTags = Array.from(
      document.querySelectorAll('link[rel="canonical"]')
    ) as HTMLLinkElement[];
    let canonicalTag = canonicalTags[0] || null;
    if (!canonicalTag) {
      canonicalTag = document.createElement('link');
      canonicalTag.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalTag);
    }
    canonicalTag.setAttribute('href', url);
    for (let i = 1; i < canonicalTags.length; i += 1) {
      canonicalTags[i].remove();
    }

    // 5. Schema.org JSON-LD Structured Data
    const scriptId = 'seo-structured-data-jsonld';
    let scriptTag = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!scriptTag) {
      scriptTag = document.createElement('script');
      scriptTag.id = scriptId;
      scriptTag.type = 'application/ld+json';
      document.head.appendChild(scriptTag);
    }

    let jsonLdData = schema;
    if (!jsonLdData) {
      jsonLdData = {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: finalTitle,
        description: finalDesc,
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'All',
        browserRequirements: 'Requires JavaScript. Requires HTML5.',
        url,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
        aggregateRating: {
          '@type': 'AggregateRating',
          ratingValue: '4.9',
          reviewCount: '1580',
          bestRating: '5',
          worstRating: '1',
        },
        publisher: {
          '@type': 'Organization',
          name: BRAND_NAME,
          url: baseUrl,
          logo: `${baseUrl}/logo.png`,
        },
        ...(toolId
          ? {
              toolDetails: {
                '@type': 'HowTo',
                name: `How to use ${finalTitle}`,
                description: `Quick and easy steps to use ${finalTitle} online for free.`,
                step: [
                  {
                    '@type': 'HowToStep',
                    position: 1,
                    name: 'Upload File',
                    text: 'Select or drag-and-drop your document or media file into the secure tool dropzone.',
                  },
                  {
                    '@type': 'HowToStep',
                    position: 2,
                    name: 'Select Processing Options',
                    text: 'Choose conversion format, compression level, or AI analysis options.',
                  },
                  {
                    '@type': 'HowToStep',
                    position: 3,
                    name: 'Download Result',
                    text: 'Instant on-device or cloud processing finishes in seconds. Download your converted file securely.',
                  },
                ],
              },
              breadcrumb: {
                '@type': 'BreadcrumbList',
                itemListElement: [
                  { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
                  { '@type': 'ListItem', position: 2, name: 'Tools', item: `${baseUrl}/tools` },
                  { '@type': 'ListItem', position: 3, name: finalTitle, item: url },
                ],
              },
            }
          : {}),
      };
    }

    scriptTag.textContent = JSON.stringify(jsonLdData);

    return () => {
      // Cleanup custom JSON-LD on unmount
      const existing = document.getElementById(scriptId);
      if (existing) {
        existing.remove();
      }
    };
  }, [title, description, canonicalPath, keywords, toolId, ogType, schema]);

  return null;
};

export default SeoHead;

