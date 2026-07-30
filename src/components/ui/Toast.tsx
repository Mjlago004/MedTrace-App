import { createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode, } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { cn } from '../../lib/utils';

export type ToastTone = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
  id: string;
  tone: ToastTone;
  title: string;
  description?: string;
  /** ms; `0` keeps the toast until dismissed. Errors default to sticky. */
  duration?: number;
}

interface ToastContextValue {
  toast: (toast: Omit<Toast, 'id'>) => string;
  success: (title: string, description?: string) => string;
  error: (title: string, description?: string) => string;
  warning: (title: string, description?: string) => string;
  info: (title: string, description?: string) => string;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TONE_STYLES: Record<ToastTone, { wrap: string; icon: ReactNode }> = {
  success: {
    wrap: 'border-ok-200 bg-ok-50 text-ok-700',
    icon: <CheckCircle2 className="size-4" aria-hidden />,
  },
  error: {
    wrap: 'border-danger-200 bg-danger-50 text-danger-700',
    icon: <XCircle className="size-4" aria-hidden />,
  },
  warning: {
    wrap: 'border-warn-200 bg-warn-50 text-warn-700',
    icon: <AlertTriangle className="size-4" aria-hidden />,
  },
  info: {
    wrap: 'border-info-100 bg-info-50 text-info-700',
    icon: <Info className="size-4" aria-hidden />,
  },
};

const DEFAULT_DURATION: Record<ToastTone, number> = {
  success: 4000,
  info: 4500,
  warning: 6500,
  // Errors stay until acknowledged — a blocking `alert()` was the old approach,
  // but silently vanishing failures are just as bad in the other direction.
  error: 0,
};

let counter = 0;

/**
 * Replaces the importer's `alert()` calls, which blocked the main thread and
 * could not convey more than a single line of plain text.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (input: Omit<Toast, 'id'>) => {
      counter += 1;
      const id = `toast-${counter}`;
      const duration = input.duration ?? DEFAULT_DURATION[input.tone];
      setToasts((prev) => {
        // Evicting the oldest toast must also clear its pending timer,
        // otherwise it fires later against an id that no longer exists.
        const overflow = prev.slice(0, Math.max(0, prev.length - 4));
        for (const stale of overflow) {
          const timer = timers.current.get(stale.id);
          if (timer) {
            clearTimeout(timer);
            timers.current.delete(stale.id);
          }
        }
        return [...prev.slice(-4), { ...input, id }];
      });
      if (duration > 0) {
        timers.current.set(
          id,
          setTimeout(() => dismiss(id), duration),
        );
      }
      return id;
    },
    [dismiss],
  );

  // Any timer still pending at unmount would fire into a dead component.
  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach(clearTimeout);
      pending.clear();
    };
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({
      toast,
      dismiss,
      success: (title, description) => toast({ tone: 'success', title, description }),
      error: (title, description) => toast({ tone: 'error', title, description }),
      warning: (title, description) => toast({ tone: 'warning', title, description }),
      info: (title, description) => toast({ tone: 'info', title, description }),
    }),
    [dismiss, toast],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {typeof document !== 'undefined' &&
        createPortal(
          <div
            className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-4 sm:inset-x-auto sm:right-0 sm:items-end"
            role="region"
            aria-label="Notifications"
          >
            {toasts.map((t) => (
              <div
                key={t.id}
                role={t.tone === 'error' ? 'alert' : 'status'}
                aria-live={t.tone === 'error' ? 'assertive' : 'polite'}
                className={cn(
                  'pointer-events-auto flex w-full max-w-sm animate-slide-up items-start gap-3',
                  'rounded-card border px-4 py-3 shadow-overlay',
                  TONE_STYLES[t.tone].wrap,
                )}
              >
                <span className="mt-0.5 shrink-0">{TONE_STYLES[t.tone].icon}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{t.title}</p>
                  {t.description && <p className="mt-0.5 text-xs opacity-90">{t.description}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(t.id)}
                  className="-m-1 shrink-0 rounded p-1 opacity-60 transition-opacity hover:opacity-100"
                  aria-label="Dismiss notification"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within <ToastProvider>.');
  return ctx;
}
