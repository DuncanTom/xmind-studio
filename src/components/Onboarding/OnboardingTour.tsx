import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import type { ViewMode } from '../../types/mindmap';

export interface TourStep {
  id: string;
  selector: string;
  fallbackSelector?: string;
  title: string;
  body: string;
  tip?: string;
  prepare?: () => void;
  quickAction?: { label: string; onClick: () => void };
}

interface OnboardingTourProps {
  onComplete: () => void;
  onSkip: () => void;
  onEnsureMapView: () => void;
  onOpenInspectorMap: () => void;
  onTryGantt: () => void;
}

export const OnboardingTour: React.FC<OnboardingTourProps> = ({
  onComplete,
  onSkip,
  onEnsureMapView,
  onOpenInspectorMap,
  onTryGantt,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);

  const steps: TourStep[] = [
    {
      id: 'canvas',
      selector: '[data-topic-id="root-launch"]',
      fallbackSelector: '.canvas-viewport',
      title: 'Canvas & Core Shortcuts',
      body: 'Click any topic to select it, double-click (or press F2) to edit, drag to reparent, and right-click anywhere for the full studio menu.',
      tip: 'Tab adds a subtopic · Enter adds a sibling · Shift+Enter wraps with a parent.',
      prepare: onEnsureMapView,
    },
    {
      id: 'structures',
      selector: '.inspector-panel',
      title: '8 Structures & Custom Themes',
      body: 'Switch instantly between Mind Map, Logic, Org Chart, Tree, Timeline, Fishbone, and Matrix. Customize colors, rainbow branches, line styles, and hierarchical numbering.',
      tip: 'You can even override structure per individual branch inside the Style tab!',
      prepare: () => {
        onEnsureMapView();
        onOpenInspectorMap();
      },
    },
    {
      id: 'toolbox',
      selector: '#tb-insert-group',
      title: 'Pro Visual Toolbox',
      body: 'Group ideas with Boundaries, bracket them with Summaries, link them with curved Relationship arrows, or open Insert ▾ for Callouts, Tasks, LaTeX Equations, Audio Notes, Attachments & Images.',
      tip: 'Double-click any Callout bubble directly on the canvas to edit its text inline.',
      prepare: onEnsureMapView,
    },
    {
      id: 'views',
      selector: '#view-switcher',
      title: 'Live-Synced Views',
      body: 'Your map, Outliner document, and interactive Gantt Chart stay 100% synced in real time. Drag Gantt bars to shift dates and edges to resize duration.',
      prepare: onEnsureMapView,
      quickAction: { label: 'Preview Gantt Chart', onClick: onTryGantt },
    },
    {
      id: 'pitch-zen',
      selector: '#view-tab-pitch',
      fallbackSelector: '#view-switcher',
      title: 'Unlimited Pitch Mode & ZEN Focus',
      body: 'Turn any sheet into an unlimited-slide presentation with 5 themes, transitions, and Presenter View. Switch to ZEN for distraction-free focus with a built-in Pomodoro timer.',
    },
    {
      id: 'sheets',
      selector: '.sheet-bar',
      title: 'Multi-Sheet Workbooks & Guide',
      body: 'Create unlimited sheets per workbook, link topics across sheets, check live topic & task counts on the right, and click Guide anytime to review tips or replay this tour.',
    },
    {
      id: 'export',
      selector: '#btn-export-hub',
      title: 'Watermark-Free Exports & Encryption',
      body: 'Export crisp PNG (1x–3x), vector SVG, PDF, Markdown, OPML, Word (.docx), Excel (.xlsx), CSV, Calendar (.ics), native .xmind — or lock backups with AES-256-GCM encryption.',
      tip: 'Drag and drop any .xmind, .md, .opml, or .xmindlock file right onto the canvas to import.',
    },
  ];

  const current = steps[stepIdx];

  const measureTarget = useCallback(() => {
    const el =
      document.querySelector(current.selector) ??
      (current.fallbackSelector ? document.querySelector(current.fallbackSelector) : null);
    if (el) {
      setTargetRect(el.getBoundingClientRect());
    } else {
      setTargetRect(null);
    }
  }, [current.selector, current.fallbackSelector]);

  useEffect(() => {
    current.prepare?.();
    const raf = requestAnimationFrame(() => {
      setTimeout(measureTarget, 80);
    });
    window.addEventListener('resize', measureTarget);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', measureTarget);
    };
  }, [current, measureTarget]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onSkip();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (stepIdx < steps.length - 1) setStepIdx((i) => i + 1);
        else onComplete();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (stepIdx > 0) setStepIdx((i) => i - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stepIdx, steps.length, onComplete, onSkip]);

  // Compute safe viewport-clamped card position
  const cardW = Math.min(360, window.innerWidth - 24);
  const cardEstH = 225;
  const pad = 8;
  const hl = targetRect
    ? {
        top: Math.max(0, targetRect.top - pad),
        left: Math.max(0, targetRect.left - pad),
        width: Math.min(window.innerWidth, targetRect.width + pad * 2),
        height: Math.min(window.innerHeight, targetRect.height + pad * 2),
      }
    : null;

  let cardLeft = (window.innerWidth - cardW) / 2;
  let cardTop = (window.innerHeight - cardEstH) / 2;

  if (hl) {
    const spaceBelow = window.innerHeight - (hl.top + hl.height);
    const spaceAbove = hl.top;
    const spaceLeft = hl.left;
    const spaceRight = window.innerWidth - (hl.left + hl.width);

    if (spaceBelow >= cardEstH + 20) {
      cardTop = hl.top + hl.height + 14;
      cardLeft = hl.left + hl.width / 2 - cardW / 2;
    } else if (spaceAbove >= cardEstH + 20) {
      cardTop = hl.top - cardEstH - 14;
      cardLeft = hl.left + hl.width / 2 - cardW / 2;
    } else if (spaceLeft >= cardW + 24) {
      cardLeft = hl.left - cardW - 16;
      cardTop = Math.max(64, hl.top + 24);
    } else if (spaceRight >= cardW + 24) {
      cardLeft = hl.left + hl.width + 16;
      cardTop = Math.max(64, hl.top + 24);
    }
    cardLeft = Math.max(12, Math.min(window.innerWidth - cardW - 12, cardLeft));
    cardTop = Math.max(12, Math.min(window.innerHeight - cardEstH - 12, cardTop));
  }

  return (
    <div className="tour-overlay" role="dialog" aria-modal="true" aria-label={`Guided tour step ${stepIdx + 1} of ${steps.length}`}>
      {/* SVG Spotlight Mask */}
      <svg className="tour-backdrop-svg" width={window.innerWidth} height={window.innerHeight}>
        <defs>
          <mask id="tour-cutout-mask">
            <rect width="100%" height="100%" fill="white" />
            {hl && (
              <rect
                x={hl.left}
                y={hl.top}
                width={hl.width}
                height={hl.height}
                rx="10"
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          width="100%"
          height="100%"
          fill="rgba(15, 23, 42, 0.56)"
          mask="url(#tour-cutout-mask)"
        />
      </svg>

      {/* Crisp spotlight ring */}
      {hl && (
        <div
          className="tour-ring"
          style={{ top: hl.top, left: hl.left, width: hl.width, height: hl.height }}
        />
      )}

      {/* Floating Tour Card */}
      <div className="tour-card" style={{ width: cardW, left: cardLeft, top: cardTop }}>
        <div className="tour-card-head">
          <span className="tour-step-badge">Step {stepIdx + 1} of {steps.length}</span>
          <button className="sheet-action" title="Skip tour" onClick={onSkip}>
            <X size={15} />
          </button>
        </div>
        <h3 className="tour-card-title">{current.title}</h3>
        <p className="tour-card-body">{current.body}</p>
        {current.tip && <div className="tour-card-tip">{current.tip}</div>}
        {current.quickAction && (
          <button
            className="btn"
            style={{ height: 28, fontSize: 12, alignSelf: 'flex-start', marginBottom: 8 }}
            onClick={() => {
              current.quickAction!.onClick();
              onComplete();
            }}
          >
            {current.quickAction.label}
          </button>
        )}
        <div className="tour-card-foot">
          <div className="tour-dots" aria-hidden="true">
            {steps.map((s, idx) => (
              <button
                key={s.id}
                className={`tour-dot ${idx === stepIdx ? 'active' : idx < stepIdx ? 'done' : ''}`}
                onClick={() => setStepIdx(idx)}
                title={`Jump to step ${idx + 1}`}
              />
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {stepIdx > 0 ? (
              <button className="btn" style={{ height: 30, padding: '0 10px' }} onClick={() => setStepIdx((i) => i - 1)}>
                <ArrowLeft size={13} /> Back
              </button>
            ) : (
              <button className="btn" style={{ height: 30, padding: '0 10px' }} onClick={onSkip}>
                Skip
              </button>
            )}
            {stepIdx < steps.length - 1 ? (
              <button id="btn-tour-next" className="btn primary" style={{ height: 30, padding: '0 12px' }} onClick={() => setStepIdx((i) => i + 1)}>
                Next <ArrowRight size={13} />
              </button>
            ) : (
              <button id="btn-tour-finish" className="btn primary" style={{ height: 30, padding: '0 12px' }} onClick={onComplete}>
                <Check size={13} /> Finish
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
