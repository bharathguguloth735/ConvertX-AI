import React from 'react';

/**
 * DocuFlow AI — Pristine Ambient Canvas Background
 * A world-class, spotless backdrop inspired by Apple, Stripe, and Linear design systems.
 *
 * Characteristics:
 * - Ultra-clean porcelain slate canvas (#F8FAFC)
 * - Gentle, uniform top ambient illumination (soft indigo/sky wash)
 * - Subtle, delicate micro-dot matrix texture
 * - Zero colored edge bleeding, vignetting, or muddy tints
 */
export const FileFlowBackground: React.FC = () => {
  return (
    <div
      className="fixed inset-0 pointer-events-none overflow-hidden -z-10 select-none bg-[#F8FAFC]"
      aria-hidden="true"
    >
      {/* Soft, centered top ambient wash (gentle, uniform, no side halos) */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[1400px] h-[550px] bg-[radial-gradient(ellipse_at_top,rgba(224,231,255,0.45)_0%,rgba(238,242,255,0.25)_35%,rgba(248,250,252,0)_75%)] pointer-events-none" />

      {/* Precision Micro-Dot Matrix Texture */}
      <div
        className="absolute inset-0 bg-[radial-gradient(rgba(148,163,184,0.18)_1px,transparent_1px)] [background-size:24px_24px]"
        style={{
          maskImage: 'linear-gradient(to bottom, black 25%, rgba(0,0,0,0.3) 65%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, black 25%, rgba(0,0,0,0.3) 65%, transparent 100%)',
        }}
      />
    </div>
  );
};

export default FileFlowBackground;

