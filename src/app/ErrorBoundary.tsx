import { Component, type ErrorInfo, type ReactNode } from 'react';
import { appStrings } from './strings';
import { buttonClass, messageScreenClass } from '../ui/classes';

export function ErrorFallback({ onReload }: { onReload(): void }) {
  return (
    <main className={messageScreenClass} role="alert">
      <p>{appStrings.errorBoundary.message}</p>
      <button type="button" className={buttonClass('primary')} onClick={onReload}>
        {appStrings.errorBoundary.reload}
      </button>
    </main>
  );
}

interface Props {
  children: ReactNode;
  /** Logs the failure without details (no stack traces or entry data). */
  onError?(error: unknown, info: ErrorInfo): void;
  onReload?(): void;
}

/** Top-level boundary: "Something went wrong. Your saved data is safe. [Reload]" — never renders error details. */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    this.props.onError?.(error, info);
  }

  override render() {
    if (this.state.failed) return <ErrorFallback onReload={this.props.onReload ?? (() => window.location.reload())} />;
    return this.props.children;
  }
}
