import React from 'react';
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error instanceof Error ? error.message : String(error),
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('Xmind Studio runtime error:', error, info.componentStack);
  }

  private handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  private handleReset = () => {
    try {
      localStorage.removeItem('xmind-studio-workbook-v1');
    } catch {
      // Ignore storage errors
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'grid',
          placeItems: 'center',
          background: '#F4F5F7',
          color: '#181C24',
          padding: 24,
          fontFamily: "'Inter', system-ui, sans-serif",
        }}
      >
        <div
          style={{
            maxWidth: 460,
            width: '100%',
            background: '#FFFFFF',
            border: '1px solid #E2E5EB',
            borderRadius: 16,
            padding: 28,
            boxShadow: '0 20px 50px rgba(15, 23, 42, 0.12)',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#E84335' }}>
            <AlertTriangle size={22} />
            <h1 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#181C24' }}>
              Something went wrong
            </h1>
          </div>
          <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55, color: '#646D7E' }}>
            Xmind Studio encountered an unexpected error while rendering your workspace. Your
            browser data has not been erased.
          </p>
          {this.state.errorMessage && (
            <pre
              style={{
                margin: 0,
                padding: 10,
                borderRadius: 8,
                background: '#F4F5F7',
                border: '1px solid #E2E5EB',
                fontSize: 11.5,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                maxHeight: 120,
                overflowY: 'auto',
              }}
            >
              {this.state.errorMessage}
            </pre>
          )}
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 4 }}>
            <button
              onClick={this.handleReset}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                height: 36,
                padding: '0 14px',
                borderRadius: 8,
                border: '1px solid #E2E5EB',
                background: '#FFFFFF',
                color: '#DC2626',
                fontWeight: 600,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              <RotateCcw size={14} /> Reset to Starter Workbook
            </button>
            <button
              onClick={this.handleReload}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                height: 36,
                padding: '0 14px',
                borderRadius: 8,
                border: 'none',
                background: '#E84335',
                color: '#FFFFFF',
                fontWeight: 600,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              <RefreshCw size={14} /> Try Reloading View
            </button>
          </div>
        </div>
      </div>
    );
  }
}
