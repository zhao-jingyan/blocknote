import { useConfig, DEBOUNCE_MIN, DEBOUNCE_MAX, MOCK_DELAY_MIN, MOCK_DELAY_MAX } from "./ConfigContext";

export function ConfigPanel() {
  const {
    debounceMs,
    setDebounceMs,
    pendingThreshold,
    setPendingThreshold,
    idleTimeoutMs,
    setIdleTimeoutMs,
    mockDelayMs,
    setMockDelayMs,
  } = useConfig();

  return (
    <section style={{ marginBottom: 24, padding: 12, background: "#fff", borderRadius: 8, border: "1px solid #eee" }}>
      <h3 style={{ margin: "0 0 12px", fontSize: 14, color: "#666" }}>Config</h3>
      <div style={{ fontSize: 13 }}>
        <label style={{ display: "block", marginBottom: 12 }}>
          <span style={{ display: "block", marginBottom: 4 }}>Flush 防抖: {debounceMs}ms</span>
          <input
            type="range"
            min={DEBOUNCE_MIN}
            max={DEBOUNCE_MAX}
            step={50}
            value={debounceMs}
            onChange={(e) => setDebounceMs(Number(e.target.value))}
            style={{ width: "100%", cursor: "pointer" }}
          />
        </label>
        <label style={{ display: "block", marginBottom: 12 }}>
          <span style={{ display: "block", marginBottom: 4 }}>发送阈值: {pendingThreshold} 条</span>
          <input
            type="range"
            min={10}
            max={200}
            step={10}
            value={pendingThreshold}
            onChange={(e) => setPendingThreshold(Number(e.target.value))}
            style={{ width: "100%", cursor: "pointer" }}
          />
        </label>
        <label style={{ display: "block", marginBottom: 12 }}>
          <span style={{ display: "block", marginBottom: 4 }}>静默发送: {idleTimeoutMs / 1000}s</span>
          <input
            type="range"
            min={3}
            max={60}
            step={1}
            value={idleTimeoutMs / 1000}
            onChange={(e) => setIdleTimeoutMs(Number(e.target.value) * 1000)}
            style={{ width: "100%", cursor: "pointer" }}
          />
        </label>
        <label style={{ display: "block", marginBottom: 8 }}>
          <span style={{ display: "block", marginBottom: 4 }}>Mock 延迟: {mockDelayMs}ms</span>
          <input
            type="range"
            min={MOCK_DELAY_MIN}
            max={MOCK_DELAY_MAX}
            step={100}
            value={mockDelayMs}
            onChange={(e) => setMockDelayMs(Number(e.target.value))}
            style={{ width: "100%", cursor: "pointer" }}
          />
        </label>
      </div>
    </section>
  );
}
