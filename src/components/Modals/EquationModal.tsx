import React, { useState } from 'react';
import { Sigma, X } from 'lucide-react';
import { EQUATION_SNIPPETS, renderLatex } from '../../utils/katexRender';

interface EquationModalProps {
  initialLatex: string;
  onSave: (latex?: string) => void;
  onClose: () => void;
}

export const EquationModal: React.FC<EquationModalProps> = ({ initialLatex, onSave, onClose }) => {
  const [latex, setLatex] = useState(initialLatex || 'E = mc^2');

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2><Sigma size={17} /> LaTeX Equation Editor</h2>
          <button className="tb-btn icon-only" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="modal-body">
          <div
            style={{
              minHeight: 84,
              borderRadius: 10,
              border: '1px solid var(--chrome-border)',
              background: 'var(--chrome-surface)',
              display: 'grid',
              placeItems: 'center',
              padding: 16,
              fontSize: 22,
              overflowX: 'auto',
            }}
            dangerouslySetInnerHTML={{ __html: renderLatex(latex || '\\text{Preview}', true) }}
          />
          <div>
            <div className="insp-title" style={{ marginBottom: 6 }}>LaTeX Source</div>
            <textarea
              className="insp-textarea"
              style={{ fontFamily: 'var(--font-mono)', minHeight: 70 }}
              value={latex}
              onChange={(e) => setLatex(e.target.value)}
              placeholder="e.g. \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}"
              autoFocus
            />
          </div>
          <div>
            <div className="insp-title" style={{ marginBottom: 6 }}>Quick Insert Snippets</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {EQUATION_SNIPPETS.map((sn) => (
                <button key={sn.label} className="pill-btn" onClick={() => setLatex(sn.latex)}>
                  {sn.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="modal-foot">
          {initialLatex && (
            <button className="btn danger" style={{ marginRight: 'auto' }} onClick={() => { onSave(undefined); onClose(); }}>
              Remove Equation
            </button>
          )}
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" onClick={() => { onSave(latex.trim() || undefined); onClose(); }}>
            Insert Equation
          </button>
        </div>
      </div>
    </div>
  );
};
