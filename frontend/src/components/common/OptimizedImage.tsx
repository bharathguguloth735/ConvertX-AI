import React, { useState } from 'react';

export interface OptimizedImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src: string;
  alt: string;
  width?: number | string;
  height?: number | string;
  aspectRatio?: string;
  webpSrc?: string;
  avifSrc?: string;
  fallbackSrc?: string;
  className?: string;
  pictureClassName?: string;
  priority?: boolean;
}

/**
 * ConvertXAI — OptimizedImage Component
 * Zero-CLS, multi-format (AVIF > WebP > Fallback) picture component
 * with native lazy-loading and asynchronous decoding.
 */
export const OptimizedImage: React.FC<OptimizedImageProps> = ({
  src,
  alt,
  width,
  height,
  aspectRatio,
  webpSrc,
  avifSrc,
  fallbackSrc = '/favicon-192.png',
  className = '',
  pictureClassName = '',
  priority = false,
  ...rest
}) => {
  const [hasError, setHasError] = useState(false);

  // Auto-derive WebP and AVIF candidates if not explicitly passed and source is a local asset
  const baseName = src.replace(/\.(png|jpe?g|bmp)$/i, '');
  const derivedWebp = webpSrc || (src.match(/\.(png|jpe?g|bmp)$/i) ? `${baseName}.webp` : undefined);
  const derivedAvif = avifSrc || (src.match(/\.(png|jpe?g|bmp)$/i) ? `${baseName}.avif` : undefined);

  const containerStyle: React.CSSProperties = aspectRatio
    ? { aspectRatio, position: 'relative', overflow: 'hidden' }
    : {};

  return (
    <picture className={`inline-block ${pictureClassName}`} style={containerStyle}>
      {!hasError && derivedAvif && (
        <source type="image/avif" srcSet={derivedAvif} />
      )}
      {!hasError && derivedWebp && (
        <source type="image/webp" srcSet={derivedWebp} />
      )}
      <img
        src={hasError ? fallbackSrc : src}
        alt={alt}
        width={width}
        height={height}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        onError={() => setHasError(true)}
        className={`transition-opacity duration-300 ${className}`}
        {...rest}
      />
    </picture>
  );
};

export default OptimizedImage;
