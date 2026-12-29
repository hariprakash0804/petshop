import { Component, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  override componentDidCatch(error: Error): void {
    if (import.meta.env.DEV) {
      console.error('Unhandled UI error:', error.message);
    }
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div role="alert" className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
          <h1 className="text-2xl font-bold text-primary">Something went wrong</h1>
          <p className="text-sm text-charcoal/70">
            An unexpected error occurred. Please refresh the page to continue.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white"
          >
            Reload Page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
