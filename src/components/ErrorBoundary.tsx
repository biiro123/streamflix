import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(err: Error): State {
    return {
      hasError: true,
      message: err?.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#0D0D0D] text-white p-6">
          <div className="max-w-md w-full rounded-2xl border border-white/15 bg-[#1A1A1A] p-6 space-y-4 text-center">
            <h1 className="font-display text-xl font-bold text-[#E50914]">Something went wrong</h1>
            <p className="text-xs text-[#B3B3B3] break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg bg-[#E50914] hover:bg-[#f41824] px-5 py-2.5 text-sm font-semibold text-white"
            >
              Reload StreamFlix
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
