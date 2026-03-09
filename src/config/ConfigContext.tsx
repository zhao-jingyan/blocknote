import { createContext, useContext, useState, useCallback, type ReactNode } from "react";

export type AppConfig = {
  debounceMs: number;
  pendingThreshold: number;
  idleTimeoutMs: number;
  /** OnFlight mock 延迟 (ms) */
  mockDelayMs: number;
};

const DEBOUNCE_MIN = 50;
const DEBOUNCE_MAX = 2000;
const DEBOUNCE_DEFAULT = 500;
const PENDING_THRESHOLD_DEFAULT = 50;
const IDLE_TIMEOUT_DEFAULT = 10_000;
const MOCK_DELAY_MIN = 100;
const MOCK_DELAY_MAX = 5000;
const MOCK_DELAY_DEFAULT = 500;

const defaultConfig: AppConfig = {
  debounceMs: DEBOUNCE_DEFAULT,
  pendingThreshold: PENDING_THRESHOLD_DEFAULT,
  idleTimeoutMs: IDLE_TIMEOUT_DEFAULT,
  mockDelayMs: MOCK_DELAY_DEFAULT,
};

type ConfigContextValue = AppConfig & {
  setDebounceMs: (v: number) => void;
  setPendingThreshold: (v: number) => void;
  setIdleTimeoutMs: (v: number) => void;
  setMockDelayMs: (v: number) => void;
};

const ConfigContext = createContext<ConfigContextValue | null>(null);

export function ConfigProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<AppConfig>(defaultConfig);

  const setDebounceMs = useCallback((v: number) => {
    setConfig((prev) => ({ ...prev, debounceMs: Math.min(DEBOUNCE_MAX, Math.max(DEBOUNCE_MIN, v)) }));
  }, []);
  const setPendingThreshold = useCallback((v: number) => {
    setConfig((prev) => ({ ...prev, pendingThreshold: Math.max(1, v) }));
  }, []);
  const setIdleTimeoutMs = useCallback((v: number) => {
    setConfig((prev) => ({ ...prev, idleTimeoutMs: Math.max(1000, v) }));
  }, []);
  const setMockDelayMs = useCallback((v: number) => {
    setConfig((prev) => ({
      ...prev,
      mockDelayMs: Math.min(MOCK_DELAY_MAX, Math.max(MOCK_DELAY_MIN, v)),
    }));
  }, []);

  return (
    <ConfigContext.Provider
      value={{ ...config, setDebounceMs, setPendingThreshold, setIdleTimeoutMs, setMockDelayMs }}
    >
      {children}
    </ConfigContext.Provider>
  );
}

export function useConfig() {
  const ctx = useContext(ConfigContext);
  if (!ctx) throw new Error("useConfig must be used within ConfigProvider");
  return ctx;
}

export {
  DEBOUNCE_MIN,
  DEBOUNCE_MAX,
  DEBOUNCE_DEFAULT,
  PENDING_THRESHOLD_DEFAULT,
  IDLE_TIMEOUT_DEFAULT,
  MOCK_DELAY_MIN,
  MOCK_DELAY_MAX,
  MOCK_DELAY_DEFAULT,
};
