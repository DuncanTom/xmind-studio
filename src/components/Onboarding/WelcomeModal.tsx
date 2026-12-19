import React from 'react';
import {
  ArrowRight,
  Compass,
  GanttChart,
  Layers,
  Lock,
  Presentation,
  Sigma,
  Sparkles,
  X,
} from 'lucide-react';

interface WelcomeModalProps {
  onStartTour: () => void;
  onChooseTemplate: (templateId: 'starter' | 'project-gantt' | 'study-notes' | 'classic-mindmap') => void;
  onExplore: () => void;
}

const QUICK_TEMPLATES: Array<{
  id: 'starter' | 'project-gantt' | 'study-notes' | 'classic-mindmap';
  title: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'starter',
    title: 'Product Launch Roadmap',
    desc: 'Full demo with Gantt tasks, summary, boundary & equation',
    icon: <Layers size={16} color="#E84335" />,
  },
  {
    id: 'project-gantt',
    title: 'Project Gantt Plan',
    desc: 'Pre-scheduled tasks, dependencies & milestone',
    icon: <GanttChart size={16} color="#2F6FED" />,
  },
  {
    id: 'study-notes',
    title: 'Study Notes (LaTeX)',
    desc: 'Structured tree with KaTeX math formulas',
    icon: <Sigma size={16} color="#139A72" />,
  },
  {
    id: 'classic-mindmap',
    title: 'Blank Mind Map',
    desc: 'Start fresh with a clean central topic',
    icon: <Sparkles size={16} color="#D97706" />,
  },
];

export const WelcomeModal: React.FC<WelcomeModalProps> = ({
  onStartTour,
  onChooseTemplate,
  onExplore,
}) => {
  return (
    <div className="modal-backdrop" onClick={onExplore}>
      <div className="modal-card wide welcome-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="welcome-title">
        <div className="welcome-hero">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <div className="tb-brand" style={{ padding: 0 }}>
              <div className="tb-logo-mark" style={{ width: 32, height: 32, borderRadius: 9 }}>
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 6c4 0 5 6 7 6s3-6 7-6" />
                  <path d="M5 18c4 0 5-6 7-6s3 6 7 6" />
                </svg>
              </div>
              <span style={{ fontSize: 16 }}>Xmind Studio</span>
              <span className="badge-pro">ALL PRO UNLOCKED</span>
            </div>
            <button className="tb-btn icon-only" aria-label="Close welcome dialog" onClick={onExplore}>
              <X size={16} />
            </button>
          </div>
          <h1 id="welcome-title" className="welcome-title">
            Think visually. Plan, pitch, and export with zero limits.
          </h1>
          <p className="welcome-subtitle">
            Every Pro &amp; Premium tool — multi-structure maps, Gantt charts, unlimited Pitch Mode slides, ZEN focus timer, LaTeX equations, audio notes, custom themes, encryption, and watermark-free exports — ready right in your browser.
          </p>
          <div className="welcome-highlights">
            <span><GanttChart size={13} /> Live Gantt</span>
            <span><Presentation size={13} /> Unlimited Pitch</span>
            <span><Sigma size={13} /> LaTeX Math</span>
            <span><Lock size={13} /> AES-256 Lock</span>
          </div>
          <div className="welcome-cta-row">
            <button id="btn-welcome-start-tour" className="btn primary welcome-primary-btn" onClick={onStartTour}>
              <Compass size={16} /> Start 60-Second Interactive Tour <ArrowRight size={15} />
            </button>
            <button id="btn-welcome-explore" className="btn" onClick={onExplore}>
              Explore on My Own
            </button>
          </div>
        </div>

        <div className="welcome-templates">
          <div className="insp-title" style={{ marginBottom: 10 }}>Or Jump Straight Into a Template</div>
          <div className="welcome-template-grid">
            {QUICK_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                className="welcome-tpl-card"
                onClick={() => onChooseTemplate(tpl.id)}
              >
                <div className="welcome-tpl-icon">{tpl.icon}</div>
                <div style={{ minWidth: 0 }}>
                  <div className="welcome-tpl-title">{tpl.title}</div>
                  <div className="welcome-tpl-desc">{tpl.desc}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
