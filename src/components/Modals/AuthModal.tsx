import React, { useState } from 'react';
import { Cloud, Loader2, Lock, Mail, User, X } from 'lucide-react';
import { cloudClient, CloudApiError, type AuthProviders, type SessionResponse } from '../../api/cloudClient';

interface AuthModalProps {
  cloudAvailable: boolean;
  providers: AuthProviders;
  initialError?: string | null;
  onAuthenticated: (session: SessionResponse, isNewUser: boolean) => void;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  cloudAvailable,
  providers,
  initialError,
  onAuthenticated,
  onClose,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudAvailable) return;
    setError(null);
    setBusy(true);
    try {
      const session =
        mode === 'register'
          ? await cloudClient.register(email.trim(), password, name.trim())
          : await cloudClient.login(email.trim(), password);
      onAuthenticated(session, mode === 'register');
      onClose();
    } catch (err) {
      if (err instanceof CloudApiError) {
        setError(err.message);
      } else {
        setError('Unable to reach Cloudflare backend.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleOAuth = (provider: 'github' | 'google') => {
    if (!cloudAvailable || !providers[provider]) return;
    window.location.assign(cloudClient.getOAuthUrl(provider));
  };

  const missingOAuthHints: string[] = [];
  if (cloudAvailable && !providers.github) {
    missingOAuthHints.push('GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET');
  }
  if (cloudAvailable && !providers.google) {
    missingOAuthHints.push('GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET');
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card auth-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2><Cloud size={17} color="#E84335" /> Cloud Account &amp; Sync</h2>
          <button className="tb-btn icon-only" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ gap: 14 }}>
          {!cloudAvailable ? (
            <div className="auth-alert info">
              <strong>Local-only mode active.</strong> This static GitHub Pages build stores maps
              in your browser&apos;s <code>localStorage</code> with zero backend errors. Deploy to{' '}
              <strong>Cloudflare Workers + D1</strong> (<code>wrangler.jsonc</code> included) to
              enable Email/Password, GitHub/Google OAuth, multi-workbook sync, and cloud version history.
            </div>
          ) : (
            <>
              <div className="auth-tabs" role="tablist">
                <button
                  type="button"
                  id="auth-tab-login"
                  role="tab"
                  aria-selected={mode === 'login'}
                  className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
                  onClick={() => { setMode('login'); setError(null); }}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  id="auth-tab-register"
                  role="tab"
                  aria-selected={mode === 'register'}
                  className={`auth-tab ${mode === 'register' ? 'active' : ''}`}
                  onClick={() => { setMode('register'); setError(null); }}
                >
                  Create Account
                </button>
              </div>

              {error && (
                <div className="auth-alert error" role="alert">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                {mode === 'register' && (
                  <div className="auth-field">
                    <label htmlFor="auth-name">Display Name</label>
                    <input
                      id="auth-name"
                      className="insp-input"
                      type="text"
                      placeholder="Alex Mercer"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      autoComplete="name"
                    />
                  </div>
                )}

                <div className="auth-field">
                  <label htmlFor="auth-email"><Mail size={11} style={{ marginRight: 4, verticalAlign: -1 }} />Email</label>
                  <input
                    id="auth-email"
                    className="insp-input"
                    type="email"
                    required
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                  />
                </div>

                <div className="auth-field">
                  <label htmlFor="auth-password"><Lock size={11} style={{ marginRight: 4, verticalAlign: -1 }} />Password</label>
                  <input
                    id="auth-password"
                    className="insp-input"
                    type="password"
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    placeholder={mode === 'register' ? 'At least 8 characters' : 'Your password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  />
                </div>

                <button
                  id="btn-auth-submit"
                  type="submit"
                  className="btn primary"
                  disabled={busy}
                  style={{ height: 36, justifyContent: 'center', marginTop: 2 }}
                >
                  {busy ? (
                    <>
                      <Loader2 size={14} className="spin-icon" />
                      {mode === 'register' ? 'Creating account…' : 'Signing in…'}
                    </>
                  ) : (
                    <>
                      <User size={14} />
                      {mode === 'register' ? 'Create Account & Sync' : 'Sign In to Cloud'}
                    </>
                  )}
                </button>
              </form>

              <div className="auth-divider">or continue with</div>

              <div className="oauth-grid">
                <button
                  id="btn-oauth-github"
                  type="button"
                  className="oauth-btn"
                  disabled={!providers.github || busy}
                  title={
                    providers.github
                      ? 'Continue with GitHub OAuth'
                      : 'Configure GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in Wrangler secrets to enable'
                  }
                  onClick={() => handleOAuth('github')}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
                  </svg>
                  GitHub
                </button>
                <button
                  id="btn-oauth-google"
                  type="button"
                  className="oauth-btn"
                  disabled={!providers.google || busy}
                  title={
                    providers.google
                      ? 'Continue with Google OAuth'
                      : 'Configure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Wrangler secrets to enable'
                  }
                  onClick={() => handleOAuth('google')}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                  </svg>
                  Google
                </button>
              </div>

              {missingOAuthHints.length > 0 && (
                <div className="auth-hint">
                  To enable unconfigured OAuth button(s), set Cloudflare Worker secrets:{' '}
                  <code>{missingOAuthHints.join(' and ')}</code>.
                </div>
              )}

              <div className="auth-hint">
                Your local guest workspace stays safe in this browser. When you sign in, Xmind
                Studio automatically syncs your workbooks, version snapshots, and preferences to
                Cloudflare D1.
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
