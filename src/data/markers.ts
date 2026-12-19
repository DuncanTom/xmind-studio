export interface MarkerDef {
  id: string;
  category: 'Priority' | 'Progress' | 'Flag' | 'Star' | 'Symbol' | 'People';
  label: string;
  color: string;
  bg?: string;
  text?: string;
  progress?: number;
}

export const MARKERS: MarkerDef[] = [
  // Priorities 1-7
  { id: 'priority-1', category: 'Priority', label: 'P1', color: '#FFFFFF', bg: '#E53935', text: '1' },
  { id: 'priority-2', category: 'Priority', label: 'P2', color: '#FFFFFF', bg: '#FB8C00', text: '2' },
  { id: 'priority-3', category: 'Priority', label: 'P3', color: '#FFFFFF', bg: '#2F6FED', text: '3' },
  { id: 'priority-4', category: 'Priority', label: 'P4', color: '#FFFFFF', bg: '#0D9488', text: '4' },
  { id: 'priority-5', category: 'Priority', label: 'P5', color: '#FFFFFF', bg: '#16A34A', text: '5' },
  { id: 'priority-6', category: 'Priority', label: 'P6', color: '#FFFFFF', bg: '#64748B', text: '6' },
  { id: 'priority-7', category: 'Priority', label: 'P7', color: '#FFFFFF', bg: '#475569', text: '7' },

  // Progress pies
  { id: 'task-0', category: 'Progress', label: '0%', color: '#94A3B8', progress: 0 },
  { id: 'task-25', category: 'Progress', label: '25%', color: '#F59E0B', progress: 25 },
  { id: 'task-50', category: 'Progress', label: '50%', color: '#3B82F6', progress: 50 },
  { id: 'task-75', category: 'Progress', label: '75%', color: '#0D9488', progress: 75 },
  { id: 'task-100', category: 'Progress', label: '100%', color: '#16A34A', progress: 100 },

  // Flags
  { id: 'flag-red', category: 'Flag', label: 'Red Flag', color: '#E53935', text: '⚑' },
  { id: 'flag-orange', category: 'Flag', label: 'Orange Flag', color: '#F59E0B', text: '⚑' },
  { id: 'flag-green', category: 'Flag', label: 'Green Flag', color: '#16A34A', text: '⚑' },
  { id: 'flag-blue', category: 'Flag', label: 'Blue Flag', color: '#2563EB', text: '⚑' },

  // Stars
  { id: 'star-gold', category: 'Star', label: 'Gold Star', color: '#EAB308', text: '★' },
  { id: 'star-red', category: 'Star', label: 'Red Star', color: '#EF4444', text: '★' },
  { id: 'star-blue', category: 'Star', label: 'Blue Star', color: '#3B82F6', text: '★' },
  { id: 'star-green', category: 'Star', label: 'Green Star', color: '#10B981', text: '★' },

  // Symbols
  { id: 'sym-check', category: 'Symbol', label: 'Done', color: '#16A34A', text: '✓' },
  { id: 'sym-warn', category: 'Symbol', label: 'Risk', color: '#D97706', text: '!' },
  { id: 'sym-question', category: 'Symbol', label: 'Question', color: '#2563EB', text: '?' },
  { id: 'sym-bolt', category: 'Symbol', label: 'Key', color: '#EA580C', text: '⚡' },
  { id: 'sym-lock', category: 'Symbol', label: 'Blocked', color: '#DC2626', text: '✕' },
  { id: 'sym-arrow', category: 'Symbol', label: 'Next', color: '#0284C7', text: '→' },

  // People
  { id: 'ppl-red', category: 'People', label: 'Lead', color: '#FFFFFF', bg: '#E11D48', text: 'L' },
  { id: 'ppl-blue', category: 'People', label: 'Eng', color: '#FFFFFF', bg: '#2563EB', text: 'E' },
  { id: 'ppl-green', category: 'People', label: 'PM', color: '#FFFFFF', bg: '#0D9488', text: 'P' },
  { id: 'ppl-amber', category: 'People', label: 'Des', color: '#FFFFFF', bg: '#D97706', text: 'D' },
];

export const MARKER_MAP = new Map(MARKERS.map((m) => [m.id, m]));

export interface StickerDef {
  id: string;
  label: string;
  color: string;
  svgInner: string;
}

export const STICKERS: StickerDef[] = [
  {
    id: 'idea',
    label: 'Idea',
    color: '#F59E0B',
    svgInner: '<circle cx="16" cy="13" r="7" fill="#FEF3C7" stroke="#D97706" stroke-width="2"/><rect x="13" y="21" width="6" height="4" rx="1" fill="#D97706"/><path d="M16 2v3M6 13H3M29 13h-3" stroke="#F59E0B" stroke-width="2" stroke-linecap="round"/>',
  },
  {
    id: 'rocket',
    label: 'Launch',
    color: '#E84335',
    svgInner: '<path d="M16 4c5 4 7 11 7 17l-7-3-7 3c0-6 2-13 7-17z" fill="#FEE2E2" stroke="#E84335" stroke-width="2"/><circle cx="16" cy="13" r="2.5" fill="#E84335"/><path d="M13 24l3 5 3-5" fill="#F59E0B"/>',
  },
  {
    id: 'target',
    label: 'Goal',
    color: '#2F6FED',
    svgInner: '<circle cx="16" cy="16" r="11" fill="#EFF6FF" stroke="#2F6FED" stroke-width="2"/><circle cx="16" cy="16" r="6" fill="#FFFFFF" stroke="#2F6FED" stroke-width="2"/><circle cx="16" cy="16" r="2.5" fill="#E84335"/>',
  },
  {
    id: 'chart',
    label: 'Growth',
    color: '#139A72',
    svgInner: '<rect x="5" y="18" width="5" height="9" rx="1" fill="#A7F3D0" stroke="#059669" stroke-width="1.6"/><rect x="13" y="12" width="5" height="15" rx="1" fill="#6EE7B7" stroke="#059669" stroke-width="1.6"/><rect x="21" y="6" width="5" height="21" rx="1" fill="#10B981" stroke="#047857" stroke-width="1.6"/>',
  },
  {
    id: 'calendar',
    label: 'Schedule',
    color: '#0284C7',
    svgInner: '<rect x="4" y="7" width="24" height="20" rx="3" fill="#E0F2FE" stroke="#0284C7" stroke-width="2"/><path d="M4 13h24M10 4v5M22 4v5" stroke="#0284C7" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="19" r="2" fill="#0284C7"/><circle cx="20" cy="19" r="2" fill="#0284C7"/>',
  },
  {
    id: 'shield',
    label: 'Security',
    color: '#0F766E',
    svgInner: '<path d="M16 4l10 4v7c0 6.5-4.3 11.4-10 13-5.7-1.6-10-6.5-10-13V8l10-4z" fill="#CCFBF1" stroke="#0F766E" stroke-width="2"/><path d="M12 16l3 3 5-6" stroke="#0F766E" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  {
    id: 'trophy',
    label: 'Win',
    color: '#CA8A04',
    svgInner: '<path d="M10 6h12v7a6 6 0 01-12 0V6z" fill="#FEF08A" stroke="#CA8A04" stroke-width="2"/><path d="M16 19v5M11 25h10M10 8H6v3a4 4 0 004 4M22 8h4v3a4 4 0 01-4 4" stroke="#CA8A04" stroke-width="2" fill="none" stroke-linecap="round"/>',
  },
  {
    id: 'compass',
    label: 'Strategy',
    color: '#1D4ED8',
    svgInner: '<circle cx="16" cy="16" r="11" fill="#DBEAFE" stroke="#1D4ED8" stroke-width="2"/><polygon points="16,9 19,16 16,23 13,16" fill="#E84335"/>',
  },
  {
    id: 'clock',
    label: 'Deadline',
    color: '#DC2626',
    svgInner: '<circle cx="16" cy="16" r="11" fill="#FEE2E2" stroke="#DC2626" stroke-width="2"/><path d="M16 9v7l5 3" stroke="#991B1B" stroke-width="2.2" stroke-linecap="round" fill="none"/>',
  },
  {
    id: 'layers',
    label: 'Stack',
    color: '#334155',
    svgInner: '<polygon points="16,5 28,11 16,17 4,11" fill="#CBD5E1" stroke="#334155" stroke-width="1.8"/><polyline points="4,16 16,22 28,16" fill="none" stroke="#334155" stroke-width="1.8"/><polyline points="4,21 16,27 28,21" fill="none" stroke="#475569" stroke-width="1.8"/>',
  },
  {
    id: 'heart',
    label: 'Love',
    color: '#E11D48',
    svgInner: '<path d="M16 26S6 19.6 6 12.2A5.2 5.2 0 0116 9.5a5.2 5.2 0 0110 2.7C26 19.6 16 26 16 26z" fill="#FFE4E6" stroke="#E11D48" stroke-width="2"/>',
  },
  {
    id: 'flame',
    label: 'Hot',
    color: '#EA580C',
    svgInner: '<path d="M17 4c1 5 7 7 7 13a8 8 0 11-16 0c0-3 2-6 4-8 0 3 2 4 2 4s3-4 3-9z" fill="#FFEDD5" stroke="#EA580C" stroke-width="2"/>',
  },
];

export const STICKER_MAP = new Map(STICKERS.map((s) => [s.id, s]));

export const DEFAULT_RAINBOW_PALETTE = [
  '#E84335',
  '#2F6FED',
  '#139A72',
  '#E58E26',
  '#D63F7A',
  '#1F9BB3',
];
