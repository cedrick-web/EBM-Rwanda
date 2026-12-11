import React from 'react';
import { ShieldAlert } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected application error occurred.',
    };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  override render() {
    if (this.state.hasError) {
      let friendlyDetail = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as {
          error?: string;
          operationType?: string;
          path?: string;
        };
        if (parsed.error) {
          friendlyDetail = `Cloud Firestore (${parsed.operationType ?? 'write'} on ${parsed.path ?? 'resource'}): ${parsed.error}`;
        }
      } catch {
        // Plain text message
      }

      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-red-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-red-700">
              <ShieldAlert className="w-6 h-6 shrink-0" />
              <h1 className="font-display text-lg font-bold text-slate-900">
                Umutekano cyangwa Ikibazo cya Sisitemu / Cloud Error
              </h1>
            </div>
            <p className="text-xs text-slate-700 font-mono bg-red-50 border border-red-100 rounded-lg p-3 break-words">
              {friendlyDetail}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium rounded-lg"
            >
              Ongera Ugerageze / Reload
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
