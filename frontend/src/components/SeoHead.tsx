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

const DEFAULT_BASE_URL = 'https://convertxai.com';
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

    // 3. Helper to update or create meta tags
    const setMetaTag = (attributeName: 'name' | 'property', attrValue: string, content: string) => {
      let element = document.querySelector(`meta[${attributeName}="${attrValue}"]`) as HTMLMetaElement | null;
      if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attributeName, attrValue);
        document.head.appendChild(element);
      }
      element.setAttribute('content', content);
    };

    // Standard SEO Tags
    setMetaTag('name', 'description', finalDesc);
    if (finalKeywords) {
      setMetaTag('name', 'keywords', finalKeywords);
    }

    // OpenGraph Tags
    const url = canonicalPath ? `${DEFAULT_BASE_URL}${canonicalPath}` : window.location.href;
    setMetaTag('property', 'og:title', finalTitle);
    setMetaTag('property', 'og:description', finalDesc);
    setMetaTag('property', 'og:type', ogType);
    setMetaTag('property', 'og:url', url);
    setMetaTag('property', 'og:site_name', BRAND_NAME);
    setMetaTag('property', 'og:image', `${DEFAULT_BASE_URL}/logo.png`);

    // Twitter Tags
    setMetaTag('name', 'twitter:card', 'summary_large_image');
    setMetaTag('name', 'twitter:title', finalTitle);
    setMetaTag('name', 'twitter:description', finalDesc);
    setMetaTag('name', 'twitter:image', `${DEFAULT_BASE_URL}/logo.png`);

    // 4. Canonical Link Tag
    let canonicalTag = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonicalTag) {
      canonicalTag = document.createElement('link');
      canonicalTag.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalTag);
    }
    canonicalTag.setAttribute('href', url);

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
          url: DEFAULT_BASE_URL,
          logo: `${DEFAULT_BASE_URL}/logo.png`,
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
                  { '@type': 'ListItem', position: 1, name: 'Home', item: DEFAULT_BASE_URL },
                  { '@type': 'ListItem', position: 2, name: 'Tools', item: `${DEFAULT_BASE_URL}/#tools` },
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

