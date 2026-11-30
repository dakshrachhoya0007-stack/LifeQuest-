import React from 'react';
import type { ConstellationBranchId, ConstellationGlyphId } from '../../types/game';

interface GlyphProps {
  glyph: ConstellationGlyphId;
  className?: string;
}

/**
 * 32 distinct, hand-crafted dark-fantasy SVG glyphs — zero repeated generic placeholders.
 */
export const ConstellationGlyphIcon: React.FC<GlyphProps> = ({ glyph, className = 'w-6 h-6' }) => {
  const base = {
    viewBox: '0 0 32 32',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    'aria-hidden': true as const,
  };

  switch (glyph) {
    // --- STRENGTH ---
    case 'anvil_heart':
      return (
        <svg {...base}>
          <path d="M5 13h22l-3 5H9l-4-5Z" />
          <path d="M11 18v5h10v-5" />
          <path d="M7 26h18" />
          <path d="M16 5l2.5 3.5L16 11l-2.5-2.5L16 5Z" fill="currentColor" fillOpacity="0.28" />
        </svg>
      );
    case 'crimson_surge':
      return (
        <svg {...base}>
          <path d="M16 4v24" />
          <path d="M8 12l8-8 8 8" />
          <path d="M6 21l10-6 10 6" />
          <circle cx="16" cy="14" r="2.2" fill="currentColor" />
        </svg>
      );
    case 'iron_grip':
      return (
        <svg {...base}>
          <rect x="8" y="10" width="16" height="12" rx="3" />
          <path d="M12 10V7a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v3" />
          <path d="M12 15v2M16 14v4M20 15v2" />
          <path d="M9 26h14" />
        </svg>
      );
    case 'forged_blade':
      return (
        <svg {...base}>
          <path d="M23 5L11 17l4 4L27 9V5h-4Z" fill="currentColor" fillOpacity="0.18" />
          <path d="M9 15l8 8" />
          <path d="M6 26l5-5" />
          <circle cx="5.5" cy="26.5" r="1.5" fill="currentColor" />
        </svg>
      );
    case 'momentum_cleave':
      return (
        <svg {...base}>
          <path d="M6 23C10 11 18 6 26 6c-2 8-7 15-16 18" />
          <path d="M14 14l8-8" />
          <path d="M7 25l5-5" />
        </svg>
      );
    case 'titan_shield':
      return (
        <svg {...base}>
          <path d="M16 4l10 4v7c0 6.5-4.3 11.2-10 13-5.7-1.8-10-6.5-10-13V8l10-4Z" fill="currentColor" fillOpacity="0.16" />
          <path d="M16 9v13M11 14h10" />
        </svg>
      );
    case 'colossus_core':
      return (
        <svg {...base}>
          <polygon points="16,4 26,10 26,22 16,28 6,22 6,10" />
          <polygon points="16,9 21,12 21,20 16,23 11,20 11,12" fill="currentColor" fillOpacity="0.22" />
          <circle cx="16" cy="16" r="2" fill="currentColor" />
        </svg>
      );
    case 'unbreakable_crown':
      return (
        <svg {...base}>
          <path d="M5 22L8 10l5 5 3-9 3 9 5-5 3 12H5Z" fill="currentColor" fillOpacity="0.24" />
          <path d="M6 26h20" />
          <circle cx="16" cy="6" r="1.4" fill="currentColor" />
        </svg>
      );

    // --- AGILITY ---
    case 'swift_wing':
      return (
        <svg {...base}>
          <path d="M5 22c6-1 13-5 21-15-2 7-5 12-10 15" />
          <path d="M9 17c4-1 8-4 13-9" />
          <path d="M6 25h11" />
        </svg>
      );
    case 'reflex_eye':
      return (
        <svg {...base}>
          <path d="M3 16s5-7 13-7 13 7 13 7-5 7-13 7-13-7-13-7Z" />
          <circle cx="16" cy="16" r="4" fill="currentColor" fillOpacity="0.2" />
          <path d="M16 13l1.5 3-1.5 3-1.5-3 1.5-3Z" fill="currentColor" />
        </svg>
      );
    case 'wind_step':
      return (
        <svg {...base}>
          <path d="M4 12h16a3 3 0 1 0-3-3" />
          <path d="M6 18h18a3 3 0 1 1-3 3" />
          <path d="M10 24h9" />
        </svg>
      );
    case 'flow_ribbon':
      return (
        <svg {...base}>
          <path d="M5 20c4-8 8-8 11 0s7 8 11 0" />
          <path d="M5 13c4-6 8-6 11 0s7 6 11 0" opacity="0.65" />
          <circle cx="16" cy="16" r="2" fill="currentColor" />
        </svg>
      );
    case 'kinetic_orb':
      return (
        <svg {...base}>
          <circle cx="16" cy="16" r="4.5" fill="currentColor" fillOpacity="0.22" />
          <ellipse cx="16" cy="16" rx="12" ry="5" transform="rotate(-30 16 16)" />
          <ellipse cx="16" cy="16" rx="12" ry="5" transform="rotate(30 16 16)" />
        </svg>
      );
    case 'lightning_bolt':
      return (
        <svg {...base}>
          <path d="M18 4L8 17h7l-2 11 11-14h-7l1-10Z" fill="currentColor" fillOpacity="0.24" />
        </svg>
      );
    case 'tempest_crest':
      return (
        <svg {...base}>
          <circle cx="16" cy="16" r="10" strokeDasharray="4 3" />
          <path d="M16 5v22M5 16h22" />
          <polygon points="16,9 19,16 16,23 13,16" fill="currentColor" fillOpacity="0.28" />
        </svg>
      );
    case 'phantom_veil':
      return (
        <svg {...base}>
          <path d="M16 4l9 7-3 15-6-3-6 3-3-15 9-7Z" fill="currentColor" fillOpacity="0.2" />
          <path d="M12 14l4 3 4-3" />
          <circle cx="16" cy="10" r="1.5" fill="currentColor" />
        </svg>
      );

    // --- VITALITY ---
    case 'living_seed':
      return (
        <svg {...base}>
          <path d="M16 26V13" />
          <path d="M16 15c0-5 5-8 9-8 0 5-3 8-9 8Z" fill="currentColor" fillOpacity="0.24" />
          <path d="M16 19c0-4-4-7-8-7 0 4 3 7 8 7Z" fill="currentColor" fillOpacity="0.16" />
          <path d="M10 26h12" />
        </svg>
      );
    case 'endurance_pulse':
      return (
        <svg {...base}>
          <path d="M4 16h5l3-7 4 14 3-7h9" />
          <circle cx="24" cy="16" r="1.8" fill="currentColor" />
        </svg>
      );
    case 'spring_droplet':
      return (
        <svg {...base}>
          <path d="M16 5c5 6.5 8 10.2 8 14.2A8 8 0 1 1 8 19.2C8 15.2 11 11.5 16 5Z" fill="currentColor" fillOpacity="0.2" />
          <path d="M12.5 20.5a4 4 0 0 0 4 3.2" />
        </svg>
      );
    case 'resilient_oak':
      return (
        <svg {...base}>
          <circle cx="16" cy="12" r="6.5" fill="currentColor" fillOpacity="0.18" />
          <path d="M16 13v13M16 22l-5 4M16 22l5 4" />
          <path d="M12 10l4 3 4-3" />
        </svg>
      );
    case 'breath_spiral':
      return (
        <svg {...base}>
          <path d="M16 16a2 2 0 1 1 2-2 4 4 0 0 1-4 4 6 6 0 0 1-6-6 8 8 0 0 1 8-8 10 10 0 0 1 10 10c0 6-5 11-11 11" />
        </svg>
      );
    case 'recovery_chalice':
      return (
        <svg {...base}>
          <path d="M9 7h14v5a7 7 0 0 1-14 0V7Z" fill="currentColor" fillOpacity="0.22" />
          <path d="M16 19v7M11 26h10" />
          <path d="M16 4v2M12 5l1 2M20 5l-1 2" />
        </svg>
      );
    case 'phoenix_flame':
      return (
        <svg {...base}>
          <path d="M16 4c2 4 6 6.5 6 11.5A6 6 0 1 1 10 15.5c0-2.7 1.3-4.6 3-6.5 0 2.5 1.5 3.5 2.5 3.5 0-3 .5-6 0.5-8.5Z" fill="currentColor" fillOpacity="0.24" />
          <path d="M8 26c3-2 13-2 16 0" />
        </svg>
      );
    case 'eternal_tree':
      return (
        <svg {...base}>
          <circle cx="16" cy="11" r="7" fill="currentColor" fillOpacity="0.18" />
          <path d="M16 7v17M16 13l-4-3M16 15l4-3" />
          <path d="M9 26c2.5-2 11.5-2 14 0" />
          <circle cx="16" cy="4" r="1.2" fill="currentColor" />
        </svg>
      );

    // --- DISCIPLINE ---
    case 'oath_seal':
      return (
        <svg {...base}>
          <circle cx="16" cy="14" r="8" fill="currentColor" fillOpacity="0.18" />
          <path d="M12.5 14l2.3 2.5 4.7-5" />
          <path d="M12 21l-1 7 5-2 5 2-1-7" />
        </svg>
      );
    case 'unbroken_chain':
      return (
        <svg {...base}>
          <rect x="6" y="12" width="10" height="8" rx="4" transform="rotate(-35 11 16)" />
          <rect x="16" y="12" width="10" height="8" rx="4" transform="rotate(-35 21 16)" />
        </svg>
      );
    case 'focus_prism':
      return (
        <svg {...base}>
          <polygon points="16,4 27,24 5,24" fill="currentColor" fillOpacity="0.18" />
          <polygon points="16,11 21,21 11,21" />
          <circle cx="16" cy="17.5" r="1.5" fill="currentColor" />
        </svg>
      );
    case 'citadel_key':
      return (
        <svg {...base}>
          <circle cx="11" cy="12" r="5" fill="currentColor" fillOpacity="0.2" />
          <path d="M15 15l10 10M21 21l3-3M24 24l3-3" />
        </svg>
      );
    case 'scholar_tome':
      return (
        <svg {...base}>
          <path d="M6 7h8a2 2 0 0 1 2 2v16a2 2 0 0 0-2-2H6V7Z" fill="currentColor" fillOpacity="0.18" />
          <path d="M26 7h-8a2 2 0 0 0-2 2v16a2 2 0 0 1 2-2h8V7Z" fill="currentColor" fillOpacity="0.12" />
        </svg>
      );
    case 'relentless_hourglass':
      return (
        <svg {...base}>
          <path d="M9 5h14M9 27h14" />
          <path d="M11 5c0 6 5 7.5 5 11s-5 5-5 11h10c0-6-5-7.5-5-11s5-5 5-11H11Z" fill="currentColor" fillOpacity="0.2" />
        </svg>
      );
    case 'cosmic_compass':
      return (
        <svg {...base}>
          <circle cx="16" cy="16" r="10.5" />
          <polygon points="16,7 19,16 16,25 13,16" fill="currentColor" fillOpacity="0.24" />
          <polygon points="7,16 16,13 25,16 16,19" />
        </svg>
      );
    case 'ascended_halo':
      return (
        <svg {...base}>
          <ellipse cx="16" cy="9" rx="9" ry="3.2" />
          <path d="M16 13l3 6 6 1-4.5 4 1 5.5-5.5-3-5.5 3 1-5.5L7 20l6-1 3-6Z" fill="currentColor" fillOpacity="0.24" />
        </svg>
      );
    default:
      return (
        <svg {...base}>
          <circle cx="16" cy="16" r="6" />
        </svg>
      );
  }
};

export const BRANCH_EMBLEM_IMAGE_PATHS: Record<ConstellationBranchId, string> = {
  strength: '/src/assets/images/branch_strength_emblem_1796058056285.jpg',
  agility: '/src/assets/images/branch_agility_emblem_1796058056126.jpg',
  vitality: '/src/assets/images/branch_vitality_emblem_1796058056553.jpg',
  discipline: '/src/assets/images/branch_discipline_emblem_1796058056832.jpg',
};

export const CELESTIAL_BACKDROP_IMAGE_PATH =
  '/src/assets/images/skilltree_celestial_backdrop_1796058055382.jpg';
