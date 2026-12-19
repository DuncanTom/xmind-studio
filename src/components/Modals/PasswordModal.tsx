import React, { useState } from 'react';
import { Lock, Unlock, X } from 'lucide-react';
import type { EncryptedEnvelope, Workbook } from '../../types/mindmap';
import { decryptWorkbook, encryptWorkbook } from '../../utils/crypto';
import { downloadText, safeFilename } from '../../io/download';

interface PasswordModalProps {
  mode: 'encrypt' | 'decrypt';
  workbook?: Workbook;
  envelope?: EncryptedEnvelope;
  onSaveHint?: (hint?: string) => void;
  onDecrypted?: (wb: Workbook) => void;
  onToast: (msg: string) => void;
  onClose: () => void;
}

export const PasswordModal: React.FC<PasswordModalProps> = ({
  mode,
  workbook,
  envelope,
  onSaveHint,
  onDecrypted,
  onToast,
  onClose,
}) => {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [hint, setHint] = useState(workbook?.passwordHint ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!password) {
      setError('Please enter a password.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'encrypt' && workbook) {
        if (password !== confirm) {
          setError('Passwords do not match.');
          setBusy(false);
          return;
        }
        const env = await encryptWorkbook(workbook, password, hint);
        onSaveHint?.(hint || undefined);
        downloadText(JSON.stringify(env, null, 2), `${safeFilename(workbook.title)}.xmindlock`, 'application/json');
        onToast('Encrypted .xmindlock file downloaded (AES-256-GCM)!');
        onClose();
      } else if (mode === 'decrypt' && envelope) {
        const wb = await decryptWorkbook(envelope, password);
        onDecrypted?.(wb);
        onToast(`Unlocked "${wb.title}"`);
        onClose();
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal-card" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <div className="modal-head">
          <h2>
            {mode === 'encrypt' ? <Lock size={17} /> : <Unlock size={17} />}
            {mode === 'encrypt' ? 'Password Protection (AES-256-GCM)' : 'Unlock Encrypted Map'}
          </h2>
          <button type="button" className="tb-btn icon-only" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="modal-body">
          <div style={{ fontSize: 12.5, color: 'var(--chrome-muted)', lineHeight: 1.5 }}>
            {mode === 'encrypt'
              ? 'Encrypts your entire workbook client-side using Web Crypto PBKDF2 (100,000 SHA-256 iterations) and AES-256-GCM, then downloads a .xmindlock archive.'
              : `Enter the password to decrypt this .xmindlock file.${envelope?.hint ? ` Hint: "${envelope.hint}"` : ''}`}
          </div>
          <div>
            <div className="insp-title" style={{ marginBottom: 4 }}>Password</div>
            <input
              type="password"
              className="insp-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
            />
          </div>
          {mode === 'encrypt' && (
            <>
              <div>
                <div className="insp-title" style={{ marginBottom: 4 }}>Confirm Password</div>
                <input
                  type="password"
                  className="insp-input"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </div>
              <div>
                <div className="insp-title" style={{ marginBottom: 4 }}>Hint (Optional)</div>
                <input
                  className="insp-input"
                  value={hint}
                  onChange={(e) => setHint(e.target.value)}
                  placeholder="Optional reminder..."
                />
              </div>
            </>
          )}
          {error && (
            <div style={{ fontSize: 12, color: '#DC2626', background: 'rgba(220,38,38,0.08)', padding: 9, borderRadius: 7 }}>
              {error}
            </div>
          )}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? 'Processing...' : mode === 'encrypt' ? 'Encrypt & Download' : 'Unlock Workbook'}
          </button>
        </div>
      </form>
    </div>
  );
};
