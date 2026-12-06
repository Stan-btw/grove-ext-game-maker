import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/** Keeps a rendering error inside the current renderer window and offers recovery. */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[grove] Uncaught React error:', error, info.componentStack);
  }

  private retry = () => {
    this.setState({ error: null });
  };

  private reload = () => {
    window.location.reload();
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <main
        role="alert"
        style={{
          minHeight: '100vh',
           width: '100%',
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr)',
          placeItems: 'center',
          padding: 'clamp(12px, 4vw, 24px)',
          boxSizing: 'border-box',
          overflowX: 'hidden',
          background: 'var(--background, #f4f4f0)',
          color: 'var(--foreground, #202820)',
          fontFamily: 'var(--font-sans, system-ui, sans-serif)',
        }}
      >
        <section
          style={{
            width: 'min(100%, 480px)',
            maxWidth: '100%',
            minWidth: 0,
            padding: 'clamp(16px, 4vw, 24px)',
            boxSizing: 'border-box',
            border: '1px solid var(--border, #d9ddd6)',
            borderRadius: 12,
            background: 'var(--card, #fff)',
            boxShadow: '0 12px 36px rgba(0, 0, 0, 0.12)',
          }}
        >
          <p style={{ margin: '0 0 8px', color: 'var(--danger-strong, #a84640)', fontSize: 12, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            Grove
          </p>
          <h1 style={{ margin: '0 0 8px', fontSize: 20, lineHeight: 1.3, overflowWrap: 'anywhere' }}>This window encountered a problem</h1>
          <p style={{ margin: '0 0 20px', color: 'var(--muted-foreground, #606b5f)', fontSize: 14, lineHeight: 1.6, overflowWrap: 'anywhere' }}>
            The rest of Grove can keep running. Try rendering this view again, or reload this window.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button type="button" onClick={this.retry} style={buttonStyle}>
              Try again
            </button>
            <button type="button" onClick={this.reload} style={{ ...buttonStyle, background: 'var(--primary, #2d4a34)', color: 'var(--primary-foreground, #fff)' }}>
              Reload window
            </button>
          </div>
          {import.meta.env.DEV && (
            <details style={{ marginTop: 20, fontSize: 12, maxWidth: '100%', minWidth: 0 }}>
              <summary style={{ cursor: 'pointer' }}>Technical details</summary>
              <pre
                style={{
                  margin: '8px 0 0',
                  maxHeight: '40vh',
                  maxWidth: '100%',
                  boxSizing: 'border-box',
                  overflow: 'auto',
                  whiteSpace: 'pre-wrap',
                  overflowWrap: 'anywhere',
                  wordBreak: 'break-word',
                  color: 'var(--muted-foreground, #606b5f)',
                }}
              >
                {error.message}{'\n'}{error.stack}
              </pre>
            </details>
          )}
        </section>
      </main>
    );
  }
}

const buttonStyle: React.CSSProperties = {
  minHeight: 36,
  padding: '0 12px',
  border: '1px solid var(--border, #d9ddd6)',
  borderRadius: 7,
  background: 'var(--card, #fff)',
  color: 'var(--foreground, #202820)',
  font: 'inherit',
  fontSize: 13,
  fontWeight: 500,
  cursor: 'pointer',
};
