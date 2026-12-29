import { Component, type ErrorInfo, type ReactNode } from 'react';
import { exportBackupExternally } from '../services/backup';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('BimaSaathi render error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100dvh',
            display: 'grid',
            placeItems: 'center',
            padding: 20,
            background: '#0d1713',
            color: '#f0f4ef',
            fontFamily: 'Inter, Noto Sans Devanagari, system-ui, sans-serif',
          }}
        >
          <div
            style={{
              maxWidth: 420,
              width: '100%',
              background: '#17251e',
              border: '1px solid #2a3b32',
              borderRadius: 16,
              padding: 24,
              boxShadow: '0 16px 40px rgba(0,0,0,0.52)',
            }}
          >
            <h1 style={{ margin: '0 0 8px', fontSize: '1.25rem', color: '#f0f4ef' }}>
              Something went wrong
            </h1>
            <p style={{ margin: '0 0 12px', fontSize: '0.88rem', color: '#a6b5aa' }}>
              Your local data is still safe. You can reload the app or export a backup right now.
            </p>
            <pre
              style={{
                background: 'rgba(228, 119, 120, 0.14)',
                border: '1px solid rgba(228, 119, 120, 0.3)',
                color: '#e47778',
                padding: 10,
                borderRadius: 8,
                fontSize: '0.78rem',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                margin: '0 0 16px',
              }}
            >
              {this.state.message}
            </pre>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => window.location.reload()}
                style={{
                  background: '#45c99a',
                  color: '#071912',
                  border: 0,
                  borderRadius: 8,
                  padding: '10px 16px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Reload App
              </button>
              <button
                type="button"
                onClick={() => void exportBackupExternally()}
                style={{
                  background: '#1d2d25',
                  color: '#f0f4ef',
                  border: '1px solid #2a3b32',
                  borderRadius: 8,
                  padding: '10px 16px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Export Backup JSON
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
