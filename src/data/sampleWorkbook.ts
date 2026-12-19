import type { Sheet, Topic, Workbook } from '../types/mindmap';
import { addCalendarDays, todayIso } from '../utils/dates';
import { DEFAULT_RAINBOW_PALETTE } from './markers';

function t(id: string, title: string, partial: Partial<Topic> = {}): Topic {
  return {
    id,
    title,
    markers: partial.markers ?? [],
    labels: partial.labels ?? [],
    attachments: partial.attachments ?? [],
    audioNotes: partial.audioNotes ?? [],
    children: partial.children ?? [],
    ...partial,
  };
}

export function createStarterWorkbook(): Workbook {
  const base = todayIso();
  const d = (offset: number) => addCalendarDays(base, offset);

  const sheet2Root = t('rca-root', 'Checkout Latency Spike', {
    sticker: 'clock',
    notes: 'Root cause analysis linked from the Product Launch Roadmap sheet.',
    children: [
      t('rca-db', 'Database', {
        children: [
          t('rca-db-1', 'Missing composite index on orders', { markers: ['priority-1'] }),
          t('rca-db-2', 'Connection pool saturation'),
        ],
      }),
      t('rca-net', 'Network', {
        children: [
          t('rca-net-1', 'Regional DNS failover lag'),
          t('rca-net-2', 'TLS handshake overhead'),
        ],
      }),
      t('rca-app', 'Application', {
        children: [
          t('rca-app-1', 'N+1 coupon lookup query', { markers: ['sym-warn'] }),
          t('rca-app-2', 'Blocking PDF receipt call'),
        ],
      }),
      t('rca-ops', 'Operations', {
        children: [
          t('rca-ops-1', 'Autoscaler cooldown too high'),
          t('rca-ops-2', 'No synthetic checkout alert'),
        ],
      }),
    ],
  });

  const sheet1Root = t('root-launch', 'Product Launch Roadmap', {
    sticker: 'rocket',
    notes: 'Executive roadmap demonstrating Xmind Pro & Premium features: Gantt tasks, dependencies, boundaries, summaries, relationships, callouts, LaTeX equations, internal sheet links, Pitch Mode slides, and ZEN focus mode.',
    children: [
      t('b-research', 'Research & Strategy', {
        side: 'right',
        markers: ['priority-1'],
        labels: ['Q1', 'Core'],
        notes: 'Validate user demand and sharpen positioning before locking scope.',
        children: [
          t('r-1', 'Customer Discovery Interviews', {
            markers: ['task-100', 'ppl-green'],
            task: {
              enabled: true,
              done: true,
              startDate: d(-6),
              endDate: d(-1),
              durationDays: 5,
              progress: 100,
              priority: 'high',
              assignee: 'Clara',
              dependencies: [],
            },
          }),
          t('r-2', 'Competitive Feature Matrix', {
            markers: ['task-75', 'ppl-green'],
            labels: ['Pricing'],
            task: {
              enabled: true,
              done: false,
              startDate: d(-3),
              endDate: d(2),
              durationDays: 5,
              progress: 75,
              priority: 'medium',
              assignee: 'Clara',
              dependencies: ['r-1'],
            },
          }),
          t('r-3', 'Growth Forecast Model', {
            equation: 'G = \\frac{V_t - V_0}{V_0} \\times 100\\%',
            notes: 'Target 38% MoM activation lift across Pro tier conversions.',
            markers: ['star-gold'],
            labels: ['Metrics'],
          }),
        ],
        boundaries: [
          {
            id: 'bnd-research',
            rangeTopicIds: ['r-1', 'r-2'],
            title: 'Validated Inputs',
            shape: 'rounded',
            fill: 'rgba(232, 67, 53, 0.07)',
            stroke: '#E84335',
            strokeStyle: 'dashed',
          },
        ],
      }),
      t('b-design', 'Product Design', {
        side: 'right',
        markers: ['priority-2'],
        labels: ['UX'],
        children: [
          t('d-1', 'Design System & Tokens', {
            markers: ['task-100', 'ppl-amber'],
            task: {
              enabled: true,
              done: true,
              startDate: d(-4),
              endDate: d(1),
              durationDays: 5,
              progress: 100,
              priority: 'high',
              assignee: 'Marc',
              dependencies: ['r-1'],
            },
          }),
          t('d-2', 'Interactive Prototype', {
            markers: ['task-50', 'ppl-amber'],
            callout: {
              id: 'co-proto',
              text: 'Ship usability test with 8 power users',
              fill: '#FFF7E8',
              textColor: '#78350F',
            },
            task: {
              enabled: true,
              done: false,
              startDate: d(1),
              endDate: d(6),
              durationDays: 5,
              progress: 50,
              priority: 'high',
              assignee: 'Marc',
              dependencies: ['d-1'],
            },
          }),
          t('d-3', 'Pitch Deck Visuals', {
            markers: ['flag-blue'],
            task: {
              enabled: true,
              done: false,
              startDate: d(5),
              endDate: d(9),
              durationDays: 4,
              progress: 25,
              priority: 'medium',
              assignee: 'Sofia',
              dependencies: ['d-2'],
            },
          }),
        ],
        summaries: [
          {
            id: 'sum-design',
            rangeTopicIds: ['d-1', 'd-2'],
            braceStyle: 'curly',
            summaryTopic: t('sum-design-topic', 'Design Sign-off Gate', {
              labels: ['Milestone'],
              markers: ['sym-check'],
            }),
          },
        ],
      }),
      t('b-eng', 'Engineering Delivery', {
        side: 'left',
        markers: ['priority-1'],
        labels: ['Build'],
        children: [
          t('e-1', 'Core Engine & Data Layer', {
            markers: ['task-75', 'ppl-blue'],
            task: {
              enabled: true,
              done: false,
              startDate: d(0),
              endDate: d(8),
              durationDays: 8,
              progress: 75,
              priority: 'urgent',
              assignee: 'Dev',
              dependencies: ['d-1'],
            },
          }),
          t('e-2', 'Export & Encryption Pipeline', {
            markers: ['task-50', 'ppl-blue'],
            href: 'https://xmind.com',
            notes: 'Watermark-free SVG, PNG, PDF, Word, Excel, OPML, ICS, and AES-256-GCM lock.',
            task: {
              enabled: true,
              done: false,
              startDate: d(4),
              endDate: d(11),
              durationDays: 7,
              progress: 50,
              priority: 'high',
              assignee: 'Dev',
              dependencies: ['e-1'],
            },
          }),
          t('e-3', 'Checkout Latency Audit', {
            markers: ['sym-warn'],
            labels: ['Risk'],
            topicLinkId: { sheetId: 'sheet-rca', topicId: 'rca-root' },
            notes: 'Click the internal topic link badge to jump to the Fishbone RCA sheet.',
          }),
        ],
      }),
      t('b-gtm', 'Go-To-Market', {
        side: 'left',
        markers: ['priority-2'],
        labels: ['Launch'],
        children: [
          t('g-1', 'Beta Waitlist Outreach', {
            markers: ['task-25', 'ppl-red'],
            task: {
              enabled: true,
              done: false,
              startDate: d(7),
              endDate: d(12),
              durationDays: 5,
              progress: 25,
              priority: 'medium',
              assignee: 'Sofia',
              dependencies: ['d-3'],
            },
          }),
          t('g-2', 'Public Launch Day', {
            markers: ['flag-red', 'star-red'],
            task: {
              enabled: true,
              done: false,
              startDate: d(14),
              endDate: d(14),
              durationDays: 1,
              progress: 0,
              priority: 'urgent',
              assignee: 'Clara',
              milestone: true,
              dependencies: ['e-2', 'g-1'],
            },
          }),
        ],
      }),
    ],
  });

  const sheet1: Sheet = {
    id: 'sheet-roadmap',
    title: 'Product Launch Roadmap',
    structure: 'mindmap',
    themeId: 'default-crisp',
    rootTopic: sheet1Root,
    floatingTopics: [
      t('flt-1', 'Tip: Switch to Gantt, Pitch, or ZEN above', {
        notes: 'Double-click any topic to edit. Press Tab for child, Enter for sibling, or double-click canvas for a floating note.',
        labels: ['Quick Tip'],
      }),
    ],
    relationships: [
      {
        id: 'rel-1',
        sourceId: 'r-3',
        targetId: 'g-1',
        label: 'informs pricing',
        color: '#2F6FED',
        lineStyle: 'dashed',
        startArrow: 'dot',
        endArrow: 'arrow',
      },
    ],
    freePositioning: false,
    multiBranchColors: true,
    rainbowPalette: [...DEFAULT_RAINBOW_PALETTE],
    lineStyle: 'tapered',
    numbering: 'none',
    skipNonWorkingDays: true,
  };

  const sheet2: Sheet = {
    id: 'sheet-rca',
    title: 'Root Cause Analysis',
    structure: 'fishbone',
    themeId: 'nordic-blue',
    rootTopic: sheet2Root,
    floatingTopics: [],
    relationships: [],
    freePositioning: false,
    multiBranchColors: true,
    rainbowPalette: ['#2E5A88', '#0D9488', '#D97706', '#DC2626', '#475569', '#0284C7'],
    lineStyle: 'straight',
    numbering: 'none',
    skipNonWorkingDays: true,
  };

  return {
    id: 'wb-starter',
    title: 'Xmind Studio Workspace',
    sheets: [sheet1, sheet2],
    activeSheetId: sheet1.id,
    customThemes: [],
    updatedAt: new Date().toISOString(),
  };
}

export interface TemplateDef {
  id: string;
  name: string;
  description: string;
  structure: Sheet['structure'];
  themeId: string;
}

export const TEMPLATES: TemplateDef[] = [
  { id: 'classic-mindmap', name: 'Classic Mind Map', description: 'Balanced brainstorming canvas', structure: 'mindmap', themeId: 'default-crisp' },
  { id: 'project-gantt', name: 'Project Gantt Plan', description: 'Pre-scheduled tasks & milestones', structure: 'logic-right', themeId: 'snowbrush' },
  { id: 'org-chart', name: 'Org Chart', description: 'Top-down team hierarchy', structure: 'org-down', themeId: 'nordic-blue' },
  { id: 'fishbone', name: 'Fishbone Analysis', description: 'Ishikawa root cause diagram', structure: 'fishbone', themeId: 'terracotta-ink' },
  { id: 'timeline', name: 'Product Timeline', description: 'Alternating chronological spine', structure: 'timeline', themeId: 'slate-studio' },
  { id: 'swot-matrix', name: 'SWOT Matrix', description: 'Structured 4-quadrant table', structure: 'matrix', themeId: 'botanical-sage' },
  { id: 'study-notes', name: 'Study Notes (LaTeX)', description: 'Structured course notes with equations', structure: 'tree-right', themeId: 'warm-paper' },
];

export function createSheetFromTemplate(templateId: string, sheetId = `sheet_${Date.now().toString(36)}`): Sheet {
  const base = todayIso();
  const d = (offset: number) => addCalendarDays(base, offset);

  const mkSheet = (partial: Omit<Sheet, 'id' | 'floatingTopics' | 'relationships' | 'freePositioning' | 'multiBranchColors' | 'rainbowPalette' | 'skipNonWorkingDays'> & Partial<Sheet>): Sheet => ({
    id: sheetId,
    floatingTopics: [],
    relationships: [],
    freePositioning: false,
    multiBranchColors: true,
    rainbowPalette: [...DEFAULT_RAINBOW_PALETTE],
    skipNonWorkingDays: true,
    ...partial,
  });

  switch (templateId) {
    case 'project-gantt':
      return mkSheet({
        title: 'Project Gantt Plan',
        structure: 'logic-right',
        themeId: 'snowbrush',
        lineStyle: 'curved',
        numbering: 'decimal',
        rootTopic: t(`${sheetId}-r`, 'Website Redesign', {
          sticker: 'calendar',
          children: [
            t(`${sheetId}-p1`, 'Phase 1: Discovery', {
              children: [
                t(`${sheetId}-t1`, 'Stakeholder Interviews', {
                  task: { enabled: true, done: true, startDate: d(0), endDate: d(3), durationDays: 3, progress: 100, priority: 'high', assignee: 'Alice' },
                }),
                t(`${sheetId}-t2`, 'UX Audit & Metrics', {
                  task: { enabled: true, done: false, startDate: d(2), endDate: d(6), durationDays: 4, progress: 60, priority: 'medium', assignee: 'Alice', dependencies: [`${sheetId}-t1`] },
                }),
              ],
            }),
            t(`${sheetId}-p2`, 'Phase 2: Execution', {
              children: [
                t(`${sheetId}-t3`, 'Visual Design', {
                  task: { enabled: true, done: false, startDate: d(6), endDate: d(12), durationDays: 6, progress: 30, priority: 'high', assignee: 'Ben', dependencies: [`${sheetId}-t2`] },
                }),
                t(`${sheetId}-t4`, 'Frontend Build', {
                  task: { enabled: true, done: false, startDate: d(10), endDate: d(18), durationDays: 8, progress: 0, priority: 'urgent', assignee: 'Cara', dependencies: [`${sheetId}-t3`] },
                }),
                t(`${sheetId}-t5`, 'Go-Live Milestone', {
                  task: { enabled: true, done: false, startDate: d(20), endDate: d(20), durationDays: 1, progress: 0, priority: 'urgent', assignee: 'Alice', milestone: true, dependencies: [`${sheetId}-t4`] },
                }),
              ],
            }),
          ],
        }),
      });
    case 'org-chart':
      return mkSheet({
        title: 'Org Chart',
        structure: 'org-down',
        themeId: 'nordic-blue',
        lineStyle: 'elbow',
        numbering: 'none',
        rootTopic: t(`${sheetId}-r`, 'CEO / Founder', {
          children: [
            t(`${sheetId}-eng`, 'VP Engineering', {
              children: [
                t(`${sheetId}-fe`, 'Frontend Team'),
                t(`${sheetId}-be`, 'Platform & Infra'),
              ],
            }),
            t(`${sheetId}-prod`, 'VP Product', {
              children: [
                t(`${sheetId}-des`, 'Design Studio'),
                t(`${sheetId}-pm`, 'Product Managers'),
              ],
            }),
            t(`${sheetId}-gtm`, 'VP Growth', {
              children: [
                t(`${sheetId}-mkt`, 'Marketing'),
                t(`${sheetId}-sal`, 'Enterprise Sales'),
              ],
            }),
          ],
        }),
      });
    case 'fishbone':
      return mkSheet({
        title: 'Fishbone Analysis',
        structure: 'fishbone',
        themeId: 'terracotta-ink',
        lineStyle: 'straight',
        numbering: 'none',
        rootTopic: t(`${sheetId}-r`, 'Problem Statement', {
          children: [
            t(`${sheetId}-c1`, 'People', { children: [t(`${sheetId}-c1a`, 'Onboarding gaps'), t(`${sheetId}-c1b`, 'Unclear ownership')] }),
            t(`${sheetId}-c2`, 'Process', { children: [t(`${sheetId}-c2a`, 'Manual handoffs'), t(`${sheetId}-c2b`, 'Late QA checks')] }),
            t(`${sheetId}-c3`, 'Technology', { children: [t(`${sheetId}-c3a`, 'Legacy API limits'), t(`${sheetId}-c3b`, 'Missing telemetry')] }),
            t(`${sheetId}-c4`, 'Environment', { children: [t(`${sheetId}-c4a`, 'Peak traffic bursts'), t(`${sheetId}-c4b`, 'Timezone lag')] }),
          ],
        }),
      });
    case 'timeline':
      return mkSheet({
        title: 'Product Timeline',
        structure: 'timeline',
        themeId: 'slate-studio',
        lineStyle: 'elbow',
        numbering: 'none',
        rootTopic: t(`${sheetId}-r`, '2026–2027 Milestones', {
          children: [
            t(`${sheetId}-q1`, 'Q1 · Alpha Release', { children: [t(`${sheetId}-q1a`, 'Core canvas'), t(`${sheetId}-q1b`, '20 design partners')] }),
            t(`${sheetId}-q2`, 'Q2 · Public Beta', { children: [t(`${sheetId}-q2a`, 'Gantt & Outliner'), t(`${sheetId}-q2b`, 'Encryption & export')] }),
            t(`${sheetId}-q3`, 'Q3 · Pro Launch', { children: [t(`${sheetId}-q3a`, 'Pitch Mode 2.0'), t(`${sheetId}-q3b`, 'Custom themes')] }),
            t(`${sheetId}-q4`, 'Q4 · Scale', { children: [t(`${sheetId}-q4a`, 'Mobile polish'), t(`${sheetId}-q4b`, 'Enterprise security')] }),
          ],
        }),
      });
    case 'swot-matrix':
      return mkSheet({
        title: 'SWOT Matrix',
        structure: 'matrix',
        themeId: 'botanical-sage',
        lineStyle: 'straight',
        numbering: 'none',
        rootTopic: t(`${sheetId}-r`, 'SWOT Analysis', {
          children: [
            t(`${sheetId}-s`, 'Strengths', { children: [t(`${sheetId}-s1`, 'Fast offline-first engine'), t(`${sheetId}-s2`, 'Zero paywalls or watermarks')] }),
            t(`${sheetId}-w`, 'Weaknesses', { children: [t(`${sheetId}-w1`, 'Local storage limits'), t(`${sheetId}-w2`, 'Single-user sync')] }),
            t(`${sheetId}-o`, 'Opportunities', { children: [t(`${sheetId}-o1`, 'Export interoperability'), t(`${sheetId}-o2`, 'Educator & student adoption')] }),
            t(`${sheetId}-t`, 'Threats', { children: [t(`${sheetId}-t1`, 'Bundled office suites'), t(`${sheetId}-t2`, 'Native OS apps')] }),
          ],
        }),
      });
    case 'study-notes':
      return mkSheet({
        title: 'Study Notes',
        structure: 'tree-right',
        themeId: 'warm-paper',
        lineStyle: 'curved',
        numbering: 'roman',
        rootTopic: t(`${sheetId}-r`, 'Probability & Calculus', {
          sticker: 'idea',
          children: [
            t(`${sheetId}-n1`, 'Bayes Theorem', {
              equation: 'P(A|B) = \\frac{P(B|A)P(A)}{P(B)}',
              children: [t(`${sheetId}-n1a`, 'Prior belief P(A)'), t(`${sheetId}-n1b`, 'Likelihood P(B|A)')],
            }),
            t(`${sheetId}-n2`, 'Gaussian Distribution', {
              equation: 'f(x) = \\frac{1}{\\sigma\\sqrt{2\\pi}} e^{-\\frac{(x-\\mu)^2}{2\\sigma^2}}',
              children: [t(`${sheetId}-n2a`, 'Mean μ & variance σ²')],
            }),
            t(`${sheetId}-n3`, 'Fundamental Integral', {
              equation: '\\int_{0}^{\\infty} e^{-x}\\,dx = 1',
            }),
          ],
        }),
      });
    case 'classic-mindmap':
    default:
      return mkSheet({
        title: 'New Mind Map',
        structure: 'mindmap',
        themeId: 'default-crisp',
        lineStyle: 'tapered',
        numbering: 'none',
        rootTopic: t(`${sheetId}-r`, 'Central Topic', {
          children: [
            t(`${sheetId}-m1`, 'Main Topic 1'),
            t(`${sheetId}-m2`, 'Main Topic 2'),
            t(`${sheetId}-m3`, 'Main Topic 3'),
            t(`${sheetId}-m4`, 'Main Topic 4'),
          ],
        }),
      });
  }
}
