import React from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    if (import.meta.env.DEV) {
      console.error('ErrorBoundary caught error:', error, errorInfo);
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      const isPageLevel = this.props.level === 'page';
      return (
        <div
          role="alert"
          className={
            isPageLevel
              ? 'py-12 px-4 flex items-center justify-center'
              : 'min-h-screen flex items-center justify-center bg-background p-4'
          }
        >
          <div className="max-w-md w-full bg-surface p-6 rounded-xl border border-border shadow-[var(--iq-shadow-md)] text-center space-y-4">
            <div className="mx-auto w-12 h-12 rounded-full bg-[var(--iq-destructive-bg)] flex items-center justify-center text-destructive">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="text-lg font-semibold text-foreground">
              {isPageLevel ? 'Unable to render this page' : 'Something went wrong'}
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              An unexpected rendering error occurred. You can retry loading this view or return to the dashboard.
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <Button onClick={this.handleRetry} variant="primary" className="flex-1">
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Try Again</span>
              </Button>
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => {
                  this.setState({ hasError: false, error: null });
                  window.location.assign('/dashboard');
                }}
              >
                <Home className="h-4 w-4" aria-hidden="true" />
                <span>Dashboard</span>
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
