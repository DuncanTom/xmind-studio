import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Columns2,
  Pause,
  Play,
  X,
} from 'lucide-react';
import type { MapTheme, PitchLayout, Sheet, SheetLayout, Topic } from '../../types/mindmap';
import { renderLatex } from '../../utils/katexRender';
import { buildStandaloneSvg } from '../../io/exportImages';

interface PitchSlide {
  id: string;
  topic: Topic;
  kicker: string;
  layout: PitchLayout;
  isCover?: boolean;
}

interface PitchModeProps {
  sheet: Sheet;
  sheetLayout: SheetLayout;
  theme: MapTheme;
  onExit: () => void;
}

type PitchTheme = 'light' | 'obsidian' | 'editorial' | 'ocean' | 'forest';
type Transition = 'fade' | 'zoom' | 'slide' | 'none';
type Ratio = '16-9' | '4-3' | 'fill';

export const PitchMode: React.FC<PitchModeProps> = ({ sheet, sheetLayout, theme, onExit }) => {
  const [pitchTheme, setPitchTheme] = useState<PitchTheme>(theme.uiTone === 'dark' ? 'obsidian' : 'light');
  const [transition, setTransition] = useState<Transition>('slide');
  const [ratio, setRatio] = useState<Ratio>('16-9');
  const [presenterView, setPresenterView] = useState(false);
  const [autoPlay, setAutoPlay] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [index, setIndex] = useState(0);

  const slides: PitchSlide[] = useMemo(() => {
    const out: PitchSlide[] = [
      { id: sheet.rootTopic.id, topic: sheet.rootTopic, kicker: sheet.title, layout: 'hero', isCover: true },
    ];
    const walk = (node: Topic, trail: string) => {
      node.children.forEach((child) => {
        if (child.children.length > 0 || child.equation || child.notes) {
          const layoutMode: PitchLayout =
            child.pitchLayout && child.pitchLayout !== 'auto'
              ? child.pitchLayout
              : child.children.length >= 3
              ? 'cards'
              : child.children.length > 0
              ? 'bullets'
              : 'hero';
          out.push({
            id: child.id,
            topic: child,
            kicker: trail,
            layout: layoutMode,
          });
        }
        if (child.children.length > 0) {
          walk(child, child.title);
        }
      });
    };
    walk(sheet.rootTopic, sheet.rootTopic.title);
    // Final map overview slide
    out.push({
      id: '__overview__',
      topic: { ...sheet.rootTopic, title: 'Full Map Overview', notes: 'Recap of the entire visual structure.' },
      kicker: 'Summary',
      layout: 'map',
    });
    return out;
  }, [sheet]);

  const current = slides[Math.min(index, slides.length - 1)];
  const nextSlide = slides[index + 1];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onExit();
      if (e.key === 'ArrowRight' || e.key === ' ') setIndex((i) => Math.min(slides.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onExit, slides.length]);

  useEffect(() => {
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!autoPlay) return;
    const t = setInterval(() => {
      setIndex((i) => (i + 1 < slides.length ? i + 1 : 0));
    }, 4500);
    return () => clearInterval(t);
  }, [autoPlay, slides.length]);

  const fmtTime = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  const animClass = transition === 'none' ? '' : `pitch-anim-${transition}`;
  const overviewSvg = useMemo(
    () => (current?.layout === 'map' ? buildStandaloneSvg(sheet, sheetLayout, theme, { transparent: false }) : ''),
    [current?.layout, sheet, sheetLayout, theme],
  );

  return (
    <div className={`pitch-overlay theme-${pitchTheme}`}>
      <div className="pitch-stage">
        <div
          key={`${current.id}_${index}`}
          className={`pitch-slide-frame ratio-${ratio} ${animClass}`}
        >
          <div className="pitch-kicker">
            {current.kicker} · {index + 1} / {slides.length}
          </div>

          <h1 className="pitch-title">{current.topic.title}</h1>

          {current.topic.equation && (
            <div
              style={{ fontSize: 22, marginBottom: 18, opacity: 0.92 }}
              dangerouslySetInnerHTML={{ __html: renderLatex(current.topic.equation, true) }}
            />
          )}

          {current.layout === 'hero' && current.topic.notes && (
            <p style={{ fontSize: 20, maxWidth: 680, opacity: 0.8, lineHeight: 1.55, margin: 0 }}>
              {current.topic.notes}
            </p>
          )}

          {current.layout === 'bullets' && current.topic.children.length > 0 && (
            <ul className="pitch-bullets">
              {current.topic.children.map((c) => (
                <li key={c.id}>
                  <span style={{ color: '#E84335', fontWeight: 700 }}>•</span>
                  <span>{c.title}</span>
                </li>
              ))}
            </ul>
          )}

          {current.layout === 'cards' && current.topic.children.length > 0 && (
            <div className="pitch-cards">
              {current.topic.children.map((c) => (
                <div key={c.id} className="pitch-card-item">
                  <div>{c.title}</div>
                  {c.children.length > 0 && (
                    <div className="pitch-card-sub">
                      {c.children.map((sc) => sc.title).join(' · ')}
                    </div>
                  )}
                  {c.notes && <div className="pitch-card-sub">{c.notes}</div>}
                </div>
              ))}
            </div>
          )}

          {current.layout === 'map' && (
            <div
              style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 12, overflow: 'hidden', background: theme.canvasBg, padding: 12 }}
              dangerouslySetInnerHTML={{
                __html: overviewSvg.replace('<svg ', '<svg style="max-width:100%;max-height:100%;width:auto;height:auto;" '),
              }}
            />
          )}
        </div>

        {presenterView && (
          <div className="pitch-presenter-side">
            <div className="pitch-presenter-box">
              <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', opacity: 0.65, marginBottom: 6 }}>
                Presentation Clock
              </div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 28, fontWeight: 700 }}>{fmtTime(elapsedSec)}</div>
            </div>
            <div className="pitch-presenter-box" style={{ flex: 1, overflowY: 'auto' }}>
              <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', opacity: 0.65, marginBottom: 6 }}>
                Speaker Notes
              </div>
              <div style={{ fontSize: 13.5, lineHeight: 1.55, opacity: current.topic.notes ? 0.92 : 0.55 }}>
                {current.topic.notes || 'No speaker notes for this slide.'}
              </div>
            </div>
            <div className="pitch-presenter-box">
              <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', opacity: 0.65, marginBottom: 6 }}>
                Up Next
              </div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>
                {nextSlide ? nextSlide.topic.title : 'End of Presentation'}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Controls Bar */}
      <div className="pitch-controls">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button className="pitch-ctrl-btn" onClick={onExit}>
            <X size={14} /> Exit Pitch
          </button>
          <span style={{ opacity: 0.7 }}>{slides.length} Unlimited Slides</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button className="pitch-ctrl-btn" disabled={index === 0} onClick={() => setIndex((i) => Math.max(0, i - 1))}>
            <ChevronLeft size={15} />
          </button>
          <span style={{ fontFamily: 'var(--font-mono)', minWidth: 58, textAlign: 'center' }}>
            {index + 1} / {slides.length}
          </span>
          <button className="pitch-ctrl-btn" disabled={index >= slides.length - 1} onClick={() => setIndex((i) => Math.min(slides.length - 1, i + 1))}>
            <ChevronRight size={15} />
          </button>
          <button className={`pitch-ctrl-btn ${autoPlay ? 'active' : ''}`} onClick={() => setAutoPlay((v) => !v)}>
            {autoPlay ? <Pause size={13} /> : <Play size={13} />} Auto
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <select
            className="pitch-ctrl-btn"
            value={pitchTheme}
            onChange={(e) => setPitchTheme(e.target.value as PitchTheme)}
          >
            <option value="light">Light</option>
            <option value="obsidian">Obsidian</option>
            <option value="editorial">Editorial</option>
            <option value="ocean">Ocean</option>
            <option value="forest">Forest</option>
          </select>
          <select
            className="pitch-ctrl-btn"
            value={transition}
            onChange={(e) => setTransition(e.target.value as Transition)}
          >
            <option value="slide">Slide</option>
            <option value="fade">Fade</option>
            <option value="zoom">Zoom</option>
            <option value="none">Instant</option>
          </select>
          <select
            className="pitch-ctrl-btn"
            value={ratio}
            onChange={(e) => setRatio(e.target.value as Ratio)}
          >
            <option value="16-9">16:9</option>
            <option value="4-3">4:3</option>
            <option value="fill">Fill</option>
          </select>
          <button
            className={`pitch-ctrl-btn ${presenterView ? 'active' : ''}`}
            onClick={() => setPresenterView((v) => !v)}
          >
            <Columns2 size={13} /> Presenter
          </button>
        </div>
      </div>
    </div>
  );
};
