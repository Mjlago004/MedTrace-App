import { useCallback, useEffect, useRef, useState } from 'react';

/** Debounces a rapidly changing value (search boxes filtering large lists). */
export function useDebouncedValue<T>(value: T, delay = 200): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/** True only while the component is mounted — guards async setState. */
export function useIsMounted(): () => boolean {
  // Starts true: a ref initialised to false reports "unmounted" for the whole
  // first render, silently dropping any update that resolves that early.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return useCallback(() => mounted.current, []);
}

export interface AsyncState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
}

export interface AsyncTaskResult<T, A extends unknown[]> extends AsyncState<T> {
  run: (...args: A) => Promise<T | null>;
  reset: () => void;
  cancel: () => void;
}

/**
 * Runs an abortable async task and keeps loading/error/data consistent.
 *
 * Both AI calls previously fetched with no AbortController and no unmount
 * guard: closing the dialog mid-request left the response to resolve into an
 * unmounted component, and a second click raced the first.
 */
export function useAsyncTask<T, A extends unknown[] = []>(
  task: (signal: AbortSignal, ...args: A) => Promise<T>,
): AsyncTaskResult<T, A> {
  const [state, setState] = useState<AsyncState<T>>({ data: null, error: null, loading: false });
  const controllerRef = useRef<AbortController | null>(null);
  const isMounted = useIsMounted();
  const taskRef = useRef(task);
  // Assigned in an effect, not during render: a render React discards would
  // still commit a render-phase ref write.
  useEffect(() => {
    taskRef.current = task;
  });

  useEffect(
    () => () => {
      controllerRef.current?.abort();
    },
    [],
  );

  const cancel = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    if (isMounted()) setState((prev) => ({ ...prev, loading: false }));
  }, [isMounted]);

  const reset = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    if (isMounted()) setState({ data: null, error: null, loading: false });
  }, [isMounted]);

  const run = useCallback(
    async (...args: A): Promise<T | null> => {
      // A newer request always supersedes an in-flight one.
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;

      setState({ data: null, error: null, loading: true });
      try {
        const result = await taskRef.current(controller.signal, ...args);
        if (controller.signal.aborted || !isMounted()) return null;
        setState({ data: result, error: null, loading: false });
        return result;
      } catch (error) {
        if (controller.signal.aborted || !isMounted()) return null;
        const message =
          error instanceof Error ? error.message : 'An unexpected error occurred. Please retry.';
        setState({ data: null, error: message, loading: false });
        return null;
      } finally {
        if (controllerRef.current === controller) controllerRef.current = null;
      }
    },
    [isMounted],
  );

  return { ...state, run, reset, cancel };
}

/** Closes a popover on outside click and Escape. */
export function useDismissable<T extends HTMLElement>(
  open: boolean,
  onDismiss: () => void,
): React.RefObject<T | null> {
  const ref = useRef<T>(null);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      const node = ref.current;
      if (node && !node.contains(event.target as Node)) onDismiss();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onDismiss();
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onDismiss, open]);

  return ref;
}

/** Fires a callback on a keyboard shortcut, ignoring keystrokes inside inputs. */
export function useHotkey(key: string, handler: () => void, options?: { meta?: boolean }) {
  const handlerRef = useRef(handler);
  useEffect(() => {
    handlerRef.current = handler;
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      // A modal owns the keyboard while it is open; a global shortcut that
      // moves focus would tunnel straight out of the focus trap.
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;

      const metaSatisfied = options?.meta ? event.metaKey || event.ctrlKey : !event.metaKey && !event.ctrlKey;
      if (!metaSatisfied) return;
      if (typing && !options?.meta) return;
      if (event.key.toLowerCase() !== key.toLowerCase()) return;

      event.preventDefault();
      handlerRef.current();
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [key, options?.meta]);
}
