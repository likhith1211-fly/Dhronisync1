import React, { Component, ErrorInfo, ReactNode } from 'react';
import { ShieldAlert, RotateCcw } from 'lucide-react';
import { FirestoreErrorInfo } from '../firebase';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
  firestoreInfo: FirestoreErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
    firestoreInfo: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    let parsed: FirestoreErrorInfo | null = null;
    try {
      const candidate = JSON.parse(error.message) as FirestoreErrorInfo;
      if (candidate && typeof candidate === 'object' && 'operationType' in candidate) {
        parsed = candidate;
      }
    } catch {
      parsed = null;
    }

    return {
      hasError: true,
      message: parsed?.error || error.message || 'An unexpected application error occurred.',
      firestoreInfo: parsed,
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Dhronisync4 ErrorBoundary caught error:', error, errorInfo);
  }

  private handleRecover = () => {
    this.setState({ hasError: false, message: '', firestoreInfo: null });
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-[28px] p-6 sm:p-8 shadow-sm space-y-4">
            <div className="flex items-center space-x-3 text-rose-700">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-slate-900">Something interrupted your session</h1>
                <p className="text-xs text-slate-500">Your local study data remains safely preserved.</p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1.5">
              <p className="font-semibold text-slate-900">Details</p>
              <p className="font-mono text-[11px] break-words text-rose-700">{this.state.message}</p>
              {this.state.firestoreInfo && (
                <p className="text-[11px] text-slate-500 pt-1">
                  Operation: <strong className="text-slate-700">{this.state.firestoreInfo.operationType}</strong>
                  {this.state.firestoreInfo.path ? ` · Path: ${this.state.firestoreInfo.path}` : ''}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end space-x-2.5 pt-2">
              <button
                type="button"
                onClick={this.handleRecover}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Try Returning to App
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reload Dhronisync4</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
