import React from 'react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-white flex items-center justify-center p-6">
          <div className="max-w-md w-full border border-zinc-200 rounded-xl p-8 text-center">
            <h1 className="font-display text-2xl font-semibold text-zinc-950 mb-2">
              Something went wrong
            </h1>
            <p className="text-sm text-zinc-600 mb-6">
              {this.state.errorMessage.startsWith('{')
                ? 'We could not complete that database action. Please verify your sign-in permissions and try again.'
                : this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#B5122A] text-white text-sm font-medium rounded-lg hover:bg-[#790F24] transition-colors"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
