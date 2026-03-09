import { useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/mantine";
import { useRef, useState, useCallback, useEffect } from "react";
import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import { DirtyList, type JsonDelta } from "./DirtyList";
import { PendingQueue } from "./PendingQueue";
import { OnFlightList } from "./OnFlightList";
import { ReceivedList, type ReceivedBatch } from "./ReceivedList";
import { createSender, createMockSyncApi } from "./Sender";
import { useConfig, ConfigPanel } from "./config";

const dirtyList = new DirtyList();
const pendingQueue = new PendingQueue();
const onFlightList = new OnFlightList();
const receivedList = new ReceivedList();

function App() {
  const { debounceMs, pendingThreshold, idleTimeoutMs, mockDelayMs } = useConfig();
  const [pendingItems, setPendingItems] = useState<JsonDelta[]>([]);
  const [onFlightItems, setOnFlightItems] = useState<JsonDelta[]>([]);
  const [receivedBatches, setReceivedBatches] = useState<ReceivedBatch[]>([]);
  const senderRef = useRef<ReturnType<typeof createSender> | null>(null);

  useEffect(() => {
    const updateUi = () => {
      setPendingItems(pendingQueue.getAll());
      setOnFlightItems(onFlightList.getAll());
      setReceivedBatches(receivedList.getAll());
    };
    const syncApi = createMockSyncApi(receivedList, () => mockDelayMs);
    const s = createSender(
      pendingQueue,
      onFlightList,
      () => ({ pendingThreshold, idleTimeoutMs, mockDelayMs, onStateChange: updateUi }),
      syncApi
    );
    senderRef.current = s;
    if (!pendingQueue.isEmpty()) s.onPendingEnqueued();
    return () => {
      s.dispose();
      senderRef.current = null;
    };
  }, [pendingThreshold, idleTimeoutMs, mockDelayMs]);
  const editor = useCreateBlockNote({ trailingBlock: false });
  const editorContainerRef = useRef<HTMLDivElement>(null);
  const [dirtyItems, setDirtyItems] = useState<JsonDelta[]>([]);
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flushToPendingQueue = useCallback(() => {
    const sorted = dirtyList.flushSortedBySeqId();
    if (sorted.length > 0) {
      pendingQueue.enqueue(sorted);
      setPendingItems(pendingQueue.getAll());
      senderRef.current?.onPendingEnqueued();
    }
    setDirtyItems([]);
  }, []);

  const scheduleFlush = useCallback(() => {
    if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
    flushTimerRef.current = setTimeout(() => {
      flushTimerRef.current = null;
      flushToPendingQueue();
    }, debounceMs);
  }, [flushToPendingQueue, debounceMs]);

  useEffect(() => () => {
    if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
  }, []);

  const handleChange = (_editor: unknown, ctx: { getChanges: () => { type: string; block: { id: string } }[] }) => {
    const changes = ctx.getChanges();
    for (const c of changes) {
      const op = c.type === "insert" ? "insert" : c.type === "delete" ? "delete" : "update";
      if (op === "delete" && dirtyList.get(c.block.id)?.firstOp === "insert") {
        dirtyList.remove(c.block.id);
      } else {
        dirtyList.set(c.block.id, op, c.type !== "delete" ? (c as { block: object }).block : undefined);
      }
    }
    setDirtyItems(dirtyList.getAll());
    scheduleFlush();
  };

  return (
    <div style={{ display: "flex", height: "100vh" }}>
      <div style={{ flex: 1, padding: 16, overflow: "auto" }}>
        <div ref={editorContainerRef}>
          <BlockNoteView editor={editor} onChange={handleChange} theme="light" />
        </div>
      </div>
      <aside
        style={{
          width: 280,
          padding: 16,
          borderLeft: "1px solid #eee",
          overflow: "auto",
          background: "#fafafa",
        }}
      >
        <ConfigPanel />
        <section style={{ marginBottom: 24 }}>
          <h3 style={{ margin: "0 0 12px", fontSize: 14, color: "#666" }}>Dirty List</h3>
          {dirtyItems.length === 0 ? (
            <div style={{ color: "#999", fontSize: 13 }}>无</div>
          ) : (
            <ul style={{ margin: 0, paddingLeft: 20, fontSize: 13 }}>
              {dirtyItems
                .sort((a, b) => a.seqId - b.seqId)
                .map((item) => (
                  <li key={item.blockId} style={{ marginBottom: 6 }}>
                    <span style={{ color: "#999", marginRight: 6 }}>#{item.seqId}</span>
                    <code style={{ fontSize: 12 }}>{item.blockId}</code>
                    <span style={{ marginLeft: 8, color: "#1890ff" }}>{item.op}</span>
                  </li>
                ))}
            </ul>
          )}
        </section>
        <section style={{ marginBottom: 24 }}>
          <h3 style={{ margin: "0 0 12px", fontSize: 14, color: "#666" }}>Pending Queue</h3>
          {pendingItems.length === 0 ? (
            <div style={{ color: "#999", fontSize: 13 }}>空</div>
          ) : (
            <ul style={{ margin: 0, paddingLeft: 20, fontSize: 13 }}>
              {pendingItems.map((item, i) => (
                <li key={`pending-${i}`} style={{ marginBottom: 6 }}>
                  <span style={{ color: "#999", marginRight: 6 }}>#{item.seqId}</span>
                  <code style={{ fontSize: 12 }}>{item.blockId}</code>
                  <span style={{ marginLeft: 8, color: "#52c41a" }}>{item.op}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section style={{ marginBottom: 24 }}>
          <h3 style={{ margin: "0 0 12px", fontSize: 14, color: "#666" }}>OnFlight</h3>
          {onFlightItems.length === 0 ? (
            <div style={{ color: "#999", fontSize: 13 }}>空</div>
          ) : (
            <ul style={{ margin: 0, paddingLeft: 20, fontSize: 13 }}>
              {onFlightItems.map((item, i) => (
                <li key={`onflight-${i}`} style={{ marginBottom: 6 }}>
                  <span style={{ color: "#999", marginRight: 6 }}>#{item.seqId}</span>
                  <code style={{ fontSize: 12 }}>{item.blockId}</code>
                  <span style={{ marginLeft: 8, color: "#fa8c16" }}>{item.op}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h3 style={{ margin: "0 0 12px", fontSize: 14, color: "#666" }}>Received (mock 后端)</h3>
          {receivedBatches.length === 0 ? (
            <div style={{ color: "#999", fontSize: 13 }}>空</div>
          ) : (
            <div style={{ fontSize: 12 }}>
              {receivedBatches.map((batch, bi) => (
                <div key={`recv-${bi}`} style={{ marginBottom: 12, padding: 8, background: "#f5f5f5", borderRadius: 4 }}>
                  <div style={{ color: "#666", marginBottom: 4 }}>
                    sent {new Date(batch.sendTimestamp).toLocaleTimeString()} → recv{" "}
                    {new Date(batch.receivedAt).toLocaleTimeString()}
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 16 }}>
                    {batch.deltas.map((item, i) => (
                      <li key={i} style={{ marginBottom: 4 }}>
                        #{item.seqId} <code>{item.blockId}</code> {item.op}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      </aside>
    </div>
  );
}

export default App;
