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
            background: '#081121',
            color: '#f3f6fc',
            fontFamily: 'Inter, Noto Sans Devanagari, system-ui, sans-serif',
          }}
        >
          <div
            style={{
              maxWidth: 420,
              width: '100%',
              background: '#0f1d36',
              border: '1px solid #1e3358',
              borderRadius: 18,
              padding: 24,
              boxShadow: '0 12px 32px rgba(0,0,0,0.45)',
            }}
          >
            <h1 style={{ margin: '0 0 8px', fontSize: '1.25rem', color: '#ffffff' }}>
              Something went wrong
            </h1>
            <p style={{ margin: '0 0 12px', fontSize: '0.88rem', color: '#c2d0e6' }}>
              Your local data is still safe. You can reload the app or export a backup right now.
            </p>
            <pre
              style={{
                background: '#fef3f2',
                border: '1px solid #fecdca',
                color: '#b42318',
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
                  background: '#002f87',
                  color: '#fff',
                  border: 0,
                  borderRadius: 10,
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
                  background: '#f4f7fc',
                  color: '#0b1930',
                  border: '1px solid #cfd9e8',
                  borderRadius: 10,
                  padding: '10px 16px',
                  fontWeight: 700,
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
