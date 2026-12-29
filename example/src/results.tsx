import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

/**
 * Every action in the example reports here instead of in an alert. The
 * console at the bottom of the screen shows the latest result.
 */
export type Result = {
  /** The library call, as `createKeys()`. */
  api: string;
  ok: boolean;
  title: string;
  data?: unknown;
  at: Date;
};

export type Outcome = { ok?: boolean; title: string; data?: unknown };

type Results = {
  latest: Result | null;
  /** The call that is running, or null. Only one runs at a time. */
  busy: string | null;
  /**
   * Runs one action. `action` returns what to show: a title, whether it
   * worked, and the raw data to list under it. Resolves with the result, or
   * with null when another action was still running.
   */
  run: (api: string, action: () => Promise<Outcome>) => Promise<Result | null>;
  report: (result: Omit<Result, 'at'>) => void;
  /** How tall the console is now, so a section can scroll clear of it. */
  consoleHeight: number;
  setConsoleHeight: (height: number) => void;
};

const ResultsContext = createContext<Results | null>(null);

const describeError = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** The code the library rejects with, such as USER_CANCEL. */
export const errorCode = (error: unknown) =>
  typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code: unknown }).code)
    : undefined;

export function ResultsProvider({ children }: { children: ReactNode }) {
  const [latest, setLatest] = useState<Result | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [consoleHeight, setConsoleHeight] = useState(0);
  const running = useRef(false);

  const report = useCallback((result: Omit<Result, 'at'>) => {
    const stamped = { ...result, at: new Date() };
    setLatest(stamped);
    return stamped;
  }, []);

  const run = useCallback(
    async (api: string, action: () => Promise<Outcome>) => {
      if (running.current) return null;
      running.current = true;
      setBusy(api);
      try {
        const outcome = await action();
        return report({ api, ok: outcome.ok ?? true, ...outcome });
      } catch (error) {
        // The library rejects with a code, such as KEY_NOT_FOUND.
        return report({
          api,
          ok: false,
          title: errorCode(error) ?? 'Threw an error',
          data: { code: errorCode(error), error: describeError(error) },
        });
      } finally {
        running.current = false;
        setBusy(null);
      }
    },
    [report]
  );

  const value = useMemo(
    () => ({ latest, busy, run, report, consoleHeight, setConsoleHeight }),
    [latest, busy, run, report, consoleHeight]
  );

  return (
    <ResultsContext.Provider value={value}>{children}</ResultsContext.Provider>
  );
}

export const useResults = () => {
  const context = useContext(ResultsContext);
  if (!context) throw new Error('useResults needs a ResultsProvider');
  return context;
};
