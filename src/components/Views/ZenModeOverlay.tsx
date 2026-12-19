import React, { useEffect, useState } from 'react';
import { Eye, Pause, Play, RotateCcw, X } from 'lucide-react';

interface ZenModeOverlayProps {
  sessionTopicsCreated: number;
  focusBranch: boolean;
  onToggleFocusBranch: () => void;
  onExit: () => void;
}

export const ZenModeOverlay: React.FC<ZenModeOverlayProps> = ({
  sessionTopicsCreated,
  focusBranch,
  onToggleFocusBranch,
  onExit,
}) => {
  const [mode, setMode] = useState<'stopwatch' | 'pomodoro'>('pomodoro');
  const [running, setRunning] = useState(true);
  const [seconds, setSeconds] = useState(25 * 60);

  useEffect(() => {
    setSeconds(mode === 'pomodoro' ? 25 * 60 : 0);
  }, [mode]);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setSeconds((s) => (mode === 'pomodoro' ? Math.max(0, s - 1) : s + 1));
    }, 1000);
    return () => clearInterval(t);
  }, [running, mode]);

  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');

  return (
    <>
      <div className="zen-pill" role="region" aria-label="ZEN Mode controls">
        <span style={{ fontWeight: 700, letterSpacing: '0.06em', fontSize: 11, opacity: 0.8 }}>
          ZEN
        </span>
        <span className="zen-timer-readout">{mm}:{ss}</span>
        <button className="zen-btn" title="Start / Pause" onClick={() => setRunning((r) => !r)}>
          {running ? <Pause size={13} /> : <Play size={13} />}
        </button>
        <button
          className="zen-btn"
          title="Reset timer"
          onClick={() => setSeconds(mode === 'pomodoro' ? 25 * 60 : 0)}
        >
          <RotateCcw size={13} />
        </button>
        <button
          className="zen-btn"
          title="Toggle Pomodoro / Stopwatch"
          onClick={() => setMode((m) => (m === 'pomodoro' ? 'stopwatch' : 'pomodoro'))}
        >
          {mode === 'pomodoro' ? '25m' : 'Up'}
        </button>
        <span className="zen-stat-chip">
          Today in ZEN: +{sessionTopicsCreated} topics
        </span>
        <button
          className="zen-btn"
          style={{ background: focusBranch ? 'rgba(232,67,53,0.35)' : undefined }}
          title="Dim unrelated branches"
          onClick={onToggleFocusBranch}
        >
          <Eye size={13} /> Focus Branch
        </button>
        <button className="zen-btn exit" onClick={onExit}>
          <X size={13} /> Exit
        </button>
      </div>
      <div className="zen-hints">
        <span><kbd>Tab</kbd> Subtopic</span>
        <span><kbd>Enter</kbd> Sibling</span>
        <span><kbd>F2</kbd> Edit</span>
        <span><kbd>Del</kbd> Delete</span>
        <span><kbd>Esc</kbd> Exit ZEN</span>
      </div>
    </>
  );
};
