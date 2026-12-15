import React from 'react';

export type TourIllustrationSceneId =
  | 'transfer'
  | 'sync'
  | 'device-sync'
  | 'engine'
  | 'analytics'
  | 'ai-chat'
  | 'media-drop'
  | 'checklist-launch';

interface TourIllustrationProps {
  scene: TourIllustrationSceneId;
  reducedMotion?: boolean;
  className?: string;
}

/**
 * Custom animated vector scenes depicting document transfers, device sync,
 * processing gears, AI Q&A, media exports, and checklists for each Guided Tour step.
 */
export const TourIllustration: React.FC<TourIllustrationProps> = ({
  scene,
  reducedMotion = false,
  className = '',
}) => {
  const floatSlow = reducedMotion ? '' : 'animate-tour-scene-float';
  const floatAlt = reducedMotion ? '' : 'animate-tour-scene-float-alt';
  const spinSlow = reducedMotion ? '' : 'animate-tour-gear';
  const pulseSoft = reducedMotion ? '' : 'animate-tour-pulse';
  const slideArrow = reducedMotion ? '' : 'animate-tour-arrow';

  return (
    <div
      data-testid={`tour-illustration-${scene}`}
      className={`relative w-full h-24 sm:h-36 flex items-center justify-center overflow-hidden rounded-xl sm:rounded-2xl bg-white/95 dark:bg-slate-900/95 border border-white/40 dark:border-slate-700/80 shadow-inner ${className}`}
    >
      {/* Ambient backdrop glow */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(239,68,68,0.08),transparent_65%)] dark:bg-[radial-gradient(circle_at_50%_20%,rgba(248,113,113,0.14),transparent_65%)] pointer-events-none" />

      {scene === 'transfer' && (
        <svg viewBox="0 0 320 155" className="w-full h-full max-w-[300px]" aria-hidden="true">
          {/* Desktop monitor */}
          <rect x="40" y="28" width="124" height="84" rx="8" fill="#E2E8F0" className="dark:fill-slate-700" />
          <rect x="48" y="36" width="108" height="68" rx="4" fill="#F8FAFC" className="dark:fill-slate-800" />
          <rect x="88" y="112" width="28" height="10" rx="2" fill="#CBD5E1" className="dark:fill-slate-600" />
          <rect x="74" y="120" width="56" height="5" rx="2.5" fill="#CBD5E1" className="dark:fill-slate-600" />
          {/* Moving document inside/out of screen */}
          <g className={floatSlow}>
            <rect x="74" y="44" width="56" height="52" rx="5" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
            <line x1="84" y1="54" x2="120" y2="54" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
            <line x1="84" y1="63" x2="116" y2="63" stroke="#94A3B8" strokeWidth="3" strokeLinecap="round" />
            <line x1="84" y1="72" x2="120" y2="72" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
            <line x1="84" y1="81" x2="108" y2="81" stroke="#EF4444" strokeWidth="3" strokeLinecap="round" />
          </g>
          {/* Curved transfer arrow */}
          <g className={slideArrow}>
            <path d="M136 22 C164 8, 198 14, 212 34" fill="none" stroke="#94A3B8" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="5 4" />
            <polygon points="216,40 204,35 215,25" fill="#DC2626" />
          </g>
          {/* Character carrying folder */}
          <ellipse cx="235" cy="128" rx="26" ry="5" fill="#E2E8F0" className="dark:fill-slate-700" />
          <g className={floatAlt}>
            <rect x="192" y="54" width="44" height="32" rx="5" fill="#FDE68A" stroke="#F59E0B" strokeWidth="1.5" />
            <path d="M192 59 L208 59 L213 54 L192 54 Z" fill="#F59E0B" />
          </g>
          <circle cx="241" cy="40" r="7" fill="#FDBA74" />
          <path d="M235 37 C236 32, 246 31, 247 39 C244 37, 239 36, 235 37 Z" fill="#1E1B4B" />
          <path d="M231 48 C231 45, 250 45, 250 56 L248 80 L232 80 Z" fill="#EAB308" />
          <path d="M233 52 L205 64" stroke="#EAB308" strokeWidth="6" strokeLinecap="round" />
          <path d="M234 80 L232 122" stroke="#2563EB" strokeWidth="7" strokeLinecap="round" />
          <path d="M245 80 L248 122" stroke="#1E1B4B" strokeWidth="7" strokeLinecap="round" />
        </svg>
      )}

      {scene === 'sync' && (
        <svg viewBox="0 0 320 155" className="w-full h-full max-w-[300px]" aria-hidden="true">
          {/* Clock & floating file */}
          <g className={pulseSoft}>
            <circle cx="110" cy="34" r="16" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="2" />
            <line x1="110" y1="34" x2="110" y2="24" stroke="#1E293B" strokeWidth="2" strokeLinecap="round" />
            <line x1="110" y1="34" x2="118" y2="38" stroke="#DC2626" strokeWidth="2" strokeLinecap="round" />
          </g>
          <g className={floatSlow}>
            <rect x="224" y="20" width="46" height="54" rx="4" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
            <line x1="232" y1="32" x2="262" y2="32" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
            <line x1="232" y1="41" x2="260" y2="41" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
            <line x1="232" y1="50" x2="254" y2="50" stroke="#94A3B8" strokeWidth="3" strokeLinecap="round" />
          </g>
          {/* Up / Down transfer arrows */}
          <g className={slideArrow}>
            <path d="M168 30 L168 62 M161 54 L168 63 L175 54" fill="none" stroke="#EA580C" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M192 62 L192 30 M185 38 L192 29 L199 38" fill="none" stroke="#F59E0B" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          {/* Large Folder */}
          <rect x="136" y="70" width="118" height="56" rx="7" fill="#E2E8F0" className="dark:fill-slate-700" />
          <path d="M136 70 L170 70 L178 78 L254 78 L254 84 L136 84 Z" fill="#FCD34D" />
          {/* Person pushing folder */}
          <g className={floatAlt}>
            <circle cx="96" cy="70" r="7" fill="#FDBA74" />
            <path d="M89 79 L104 76 L101 100 L86 98 Z" fill="#EAB308" />
            <path d="M101 82 L134 78" stroke="#EAB308" strokeWidth="6" strokeLinecap="round" />
            <path d="M88 99 L68 124" stroke="#2563EB" strokeWidth="7" strokeLinecap="round" />
            <path d="M98 99 L106 124" stroke="#1E40AF" strokeWidth="7" strokeLinecap="round" />
          </g>
        </svg>
      )}

      {scene === 'device-sync' && (
        <svg viewBox="0 0 320 155" className="w-full h-full max-w-[300px]" aria-hidden="true">
          {/* Mobile Phone */}
          <rect x="52" y="34" width="54" height="90" rx="9" fill="#CBD5E1" className="dark:fill-slate-700" />
          <rect x="58" y="43" width="42" height="72" rx="4" fill="#FFFFFF" className="dark:fill-slate-800" />
          <line x1="65" y1="54" x2="93" y2="54" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
          <line x1="65" y1="63" x2="90" y2="63" stroke="#94A3B8" strokeWidth="3" strokeLinecap="round" />
          <line x1="65" y1="72" x2="93" y2="72" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
          <line x1="65" y1="81" x2="86" y2="81" stroke="#DC2626" strokeWidth="3" strokeLinecap="round" />
          {/* Circular Transfer Arrows */}
          <g className={slideArrow}>
            <path d="M114 28 C134 12, 168 12, 184 28" fill="none" stroke="#94A3B8" strokeWidth="3" strokeLinecap="round" />
            <polygon points="189,33 177,29 185,20" fill="#94A3B8" />
            <path d="M184 122 C164 138, 130 138, 114 122" fill="none" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />
            <polygon points="109,117 121,121 113,130" fill="#F59E0B" />
          </g>
          {/* Floating folder & Person with laptop */}
          <g className={floatSlow}>
            <rect x="202" y="34" width="56" height="40" rx="6" fill="#E2E8F0" className="dark:fill-slate-700" />
            <rect x="202" y="42" width="56" height="32" rx="5" fill="#FDE68A" />
          </g>
          <g className={floatAlt}>
            <circle cx="212" cy="54" r="7" fill="#FDBA74" />
            <rect x="200" y="63" width="24" height="34" rx="6" fill="#F59E0B" />
            <polygon points="192,84 218,84 222,97 196,97" fill="#EA580C" />
            <line x1="206" y1="97" x2="206" y2="128" stroke="#1E1B4B" strokeWidth="7" strokeLinecap="round" />
            <line x1="218" y1="97" x2="218" y2="128" stroke="#1E1B4B" strokeWidth="7" strokeLinecap="round" />
          </g>
        </svg>
      )}

      {scene === 'engine' && (
        <svg viewBox="0 0 320 155" className="w-full h-full max-w-[300px]" aria-hidden="true">
          {/* Spinning Engine Gear */}
          <g transform="translate(64 42)">
            <g className={spinSlow} style={{ transformOrigin: '0px 0px' }}>
              <circle cx="0" cy="0" r="15" fill="none" stroke="#EA580C" strokeWidth="5" strokeDasharray="6 4" />
              <circle cx="0" cy="0" r="6" fill="#FFFFFF" stroke="#EA580C" strokeWidth="3" />
            </g>
          </g>
          {/* Large Workspace Screen */}
          <rect x="74" y="34" width="128" height="84" rx="8" fill="#E2E8F0" className="dark:fill-slate-700" />
          <rect x="82" y="42" width="112" height="68" rx="4" fill="#F8FAFC" className="dark:fill-slate-800" />
          <rect x="92" y="28" width="56" height="78" rx="4" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <line x1="102" y1="42" x2="138" y2="42" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
          <line x1="102" y1="53" x2="134" y2="53" stroke="#94A3B8" strokeWidth="3" strokeLinecap="round" />
          <line x1="102" y1="64" x2="138" y2="64" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
          <line x1="102" y1="75" x2="128" y2="75" stroke="#DC2626" strokeWidth="3" strokeLinecap="round" />
          {/* Flying folder out */}
          <g className={floatSlow}>
            <rect x="180" y="54" width="52" height="38" rx="5" fill="#FDE68A" stroke="#F59E0B" strokeWidth="1.5" />
            <path d="M158 26 C182 14, 206 20, 214 40" fill="none" stroke="#94A3B8" strokeWidth="3" strokeDasharray="4 4" />
            <polygon points="218,46 207,40 217,33" fill="#DC2626" />
          </g>
          {/* Operator */}
          <g className={floatAlt}>
            <circle cx="252" cy="70" r="6.5" fill="#FDBA74" />
            <path d="M242 78 L258 78 L256 104 L244 104 Z" fill="#EAB308" />
            <path d="M244 82 L226 74" stroke="#EAB308" strokeWidth="5.5" strokeLinecap="round" />
            <path d="M246 104 L240 128" stroke="#2563EB" strokeWidth="6.5" strokeLinecap="round" />
            <path d="M254 104 L258 128" stroke="#1E40AF" strokeWidth="6.5" strokeLinecap="round" />
          </g>
        </svg>
      )}

      {scene === 'analytics' && (
        <svg viewBox="0 0 320 155" className="w-full h-full max-w-[300px]" aria-hidden="true">
          {/* Checklist Panel */}
          <rect x="44" y="28" width="58" height="74" rx="6" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
          <line x1="56" y1="44" x2="80" y2="44" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
          <line x1="56" y1="58" x2="80" y2="58" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
          <line x1="56" y1="72" x2="80" y2="72" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
          <path d="M84 41 L88 45 L95 38" fill="none" stroke="#2563EB" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M84 55 L88 59 L95 52" fill="none" stroke="#10B981" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M84 69 L88 73 L95 66" fill="none" stroke="#DC2626" strokeWidth="2.5" strokeLinecap="round" />
          {/* Animated Donut Chart */}
          <g className={floatSlow}>
            <circle cx="136" cy="70" r="22" fill="none" stroke="#E2E8F0" strokeWidth="10" />
            <circle cx="136" cy="70" r="22" fill="none" stroke="#F59E0B" strokeWidth="10" strokeDasharray="48 140" />
            <circle cx="136" cy="70" r="22" fill="none" stroke="#DC2626" strokeWidth="10" strokeDasharray="34 140" strokeDashoffset="-50" />
          </g>
          {/* Presenter & Screen */}
          <rect x="220" y="34" width="54" height="66" rx="6" fill="#E2E8F0" className="dark:fill-slate-700" />
          <rect x="227" y="42" width="40" height="44" rx="3" fill="#FFFFFF" className="dark:fill-slate-800" />
          <line x1="234" y1="54" x2="260" y2="54" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
          <line x1="234" y1="63" x2="255" y2="63" stroke="#94A3B8" strokeWidth="3" strokeLinecap="round" />
          <g className={floatAlt}>
            <circle cx="190" cy="40" r="7" fill="#FDBA74" />
            <rect x="180" y="49" width="20" height="32" rx="5" fill="#2563EB" />
            <line x1="185" y1="81" x2="183" y2="124" stroke="#EAB308" strokeWidth="7" strokeLinecap="round" />
            <line x1="196" y1="81" x2="202" y2="124" stroke="#EAB308" strokeWidth="7" strokeLinecap="round" />
          </g>
        </svg>
      )}

      {scene === 'ai-chat' && (
        <svg viewBox="0 0 320 155" className="w-full h-full max-w-[300px]" aria-hidden="true">
          {/* Glowing Document */}
          <g className={floatSlow}>
            <rect x="52" y="28" width="60" height="74" rx="6" fill="#CBD5E1" className="dark:fill-slate-700" />
            <line x1="64" y1="44" x2="100" y2="44" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
            <line x1="64" y1="56" x2="96" y2="56" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
            <line x1="64" y1="68" x2="90" y2="68" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
          </g>
          {/* Floating AI Chat Bubble */}
          <g className={pulseSoft}>
            <rect x="172" y="34" width="32" height="20" rx="6" fill="#64748B" />
            <circle cx="181" cy="44" r="2" fill="#FFFFFF" />
            <circle cx="188" cy="44" r="2" fill="#FFFFFF" />
            <circle cx="195" cy="44" r="2" fill="#FFFFFF" />
          </g>
          {/* Flying Context Folders */}
          <g className={floatAlt}>
            <rect x="218" y="24" width="38" height="26" rx="4" fill="#E2E8F0" className="dark:fill-slate-700" />
            <rect x="234" y="60" width="38" height="26" rx="4" fill="#FDE68A" />
          </g>
          {/* Desk & User */}
          <rect x="116" y="102" width="96" height="7" rx="3" fill="#E2C799" />
          <line x1="126" y1="109" x2="126" y2="132" stroke="#CBD5E1" strokeWidth="5" />
          <line x1="202" y1="109" x2="202" y2="132" stroke="#CBD5E1" strokeWidth="5" />
          <circle cx="164" cy="58" r="7" fill="#FDBA74" />
          <rect x="150" y="67" width="28" height="30" rx="6" fill="#EAB308" />
          <polygon points="140,86 168,86 172,102 144,102" fill="#DC2626" />
        </svg>
      )}

      {scene === 'media-drop' && (
        <svg viewBox="0 0 320 155" className="w-full h-full max-w-[300px]" aria-hidden="true">
          {/* Background stage */}
          <rect x="52" y="20" width="216" height="114" rx="14" fill="#F1F5F9" className="dark:fill-slate-800/80" />
          {/* Left folder & dashed image icon */}
          <g className={floatSlow}>
            <rect x="76" y="42" width="60" height="44" rx="5" fill="#E2C799" />
            <rect x="84" y="50" width="44" height="28" rx="3" fill="#CBD5E1" />
          </g>
          <rect x="60" y="102" width="24" height="24" rx="5" fill="#FFFFFF" stroke="#475569" strokeWidth="1.5" strokeDasharray="3 2" />
          {/* Right document & download badge */}
          <g className={floatAlt}>
            <rect x="202" y="26" width="46" height="54" rx="5" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
            <polygon points="236,26 248,26 248,38" fill="#1E3A8A" />
            <rect x="210" y="42" width="24" height="10" rx="2" fill="#2563EB" />
            <line x1="210" y1="60" x2="238" y2="60" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="210" y1="68" x2="232" y2="68" stroke="#CBD5E1" strokeWidth="2.5" strokeLinecap="round" />
          </g>
          <g className={slideArrow}>
            <rect x="242" y="102" width="24" height="24" rx="6" fill="#2563EB" />
            <path d="M254 108 L254 118 M249 114 L254 119 L259 114" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          {/* Cross-legged laptop person */}
          <circle cx="158" cy="70" r="7.5" fill="#FDBA74" />
          <path d="M138 110 C138 92, 178 92, 178 110 Z" fill="#2563EB" />
          <ellipse cx="158" cy="116" rx="24" ry="7" fill="#EAB308" />
          <rect x="143" y="96" width="30" height="20" rx="3" fill="#EA580C" />
        </svg>
      )}

      {scene === 'checklist-launch' && (
        <svg viewBox="0 0 320 155" className="w-full h-full max-w-[300px]" aria-hidden="true">
          {/* Desktop monitor with checklist */}
          <rect x="116" y="28" width="144" height="86" rx="8" fill="#E2E8F0" className="dark:fill-slate-700" />
          <rect x="124" y="36" width="128" height="70" rx="4" fill="#F8FAFC" className="dark:fill-slate-800" />
          <rect x="150" y="114" width="34" height="10" rx="2" fill="#CBD5E1" />
          <rect x="136" y="122" width="62" height="5" rx="2.5" fill="#CBD5E1" />
          {/* Inner checklist card */}
          <rect x="134" y="42" width="52" height="58" rx="4" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <line x1="142" y1="54" x2="164" y2="54" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
          <line x1="142" y1="65" x2="164" y2="65" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
          <line x1="142" y1="76" x2="164" y2="76" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
          <path d="M168 51 L172 55 L178 49" fill="none" stroke="#10B981" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M168 62 L172 66 L178 60" fill="none" stroke="#10B981" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M168 73 L172 77 L178 71" fill="none" stroke="#DC2626" strokeWidth="2.5" strokeLinecap="round" />
          {/* Floating folder */}
          <g className={floatSlow}>
            <rect x="198" y="54" width="44" height="32" rx="5" fill="#FDE68A" stroke="#F59E0B" strokeWidth="1.5" />
          </g>
          {/* Presenter */}
          <g className={floatAlt}>
            <circle cx="80" cy="40" r="7" fill="#FDBA74" />
            <rect x="70" y="49" width="22" height="34" rx="6" fill="#EAB308" />
            <path d="M90 54 L126 62" stroke="#EAB308" strokeWidth="5.5" strokeLinecap="round" />
            <line x1="76" y1="83" x2="73" y2="124" stroke="#2563EB" strokeWidth="7" strokeLinecap="round" />
            <line x1="87" y1="83" x2="92" y2="124" stroke="#1E40AF" strokeWidth="7" strokeLinecap="round" />
          </g>
        </svg>
      )}
    </div>
  );
};
