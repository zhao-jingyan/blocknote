/**
 * Sender - 从 Pending 取出并调用同步接口
 * 触发条件：1) pending >= 50 条  2) 10s 无新入队
 * 发送时打时间戳 sendTimestamp
 */

import type { JsonDelta } from "./DirtyList";
import type { PendingQueue } from "./PendingQueue";
import type { OnFlightList } from "./OnFlightList";
import type { ReceivedList } from "./ReceivedList";

export type SendOptions = {
  pendingThreshold: number;
  idleTimeoutMs: number;
  mockDelayMs?: number;
  onStateChange?: () => void;
};

export type SendPayload = {
  sendTimestamp: number;
  deltas: JsonDelta[];
};

export type SendResult = "ok" | "fail";

/** 同步接口，可替换为真实 API 调用 */
export type SyncApi = (payload: SendPayload) => Promise<SendResult>;

export function createMockSyncApi(
  receivedList: ReceivedList,
  getDelayMs: () => number
): SyncApi {
  return async (payload) => {
    const delayMs = getDelayMs();
    await new Promise((r) => setTimeout(r, delayMs));
    receivedList.add({
      sendTimestamp: payload.sendTimestamp,
      receivedAt: Date.now(),
      deltas: payload.deltas,
    });
    return "ok";
  };
}

export function createSender(
  pendingQueue: PendingQueue,
  onFlightList: OnFlightList,
  getOptions: () => SendOptions,
  syncApi: SyncApi
) {
  let idleTimer: ReturnType<typeof setTimeout> | null = null;

  const scheduleIdleSend = () => {
    const opts = getOptions();
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      idleTimer = null;
      send();
    }, opts.idleTimeoutMs);
  };

  const send = async () => {
    const opts = getOptions();
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
    const deltas = pendingQueue.flush();
    if (deltas.length === 0) {
      opts.onStateChange?.();
      return;
    }
    const sendTimestamp = Date.now();
    onFlightList.add(deltas);
    opts.onStateChange?.();
    try {
      const result = await syncApi({ sendTimestamp, deltas });
      if (result !== "ok") {
        pendingQueue.enqueue(deltas);
      }
    } catch {
      pendingQueue.enqueue(deltas);
    }
    onFlightList.removeAll();
    opts.onStateChange?.();
  };

  const onPendingEnqueued = () => {
    const opts = getOptions();
    if (pendingQueue.size() >= opts.pendingThreshold) {
      send();
    } else {
      scheduleIdleSend();
    }
  };

  const dispose = () => {
    if (idleTimer) clearTimeout(idleTimer);
  };

  return { send, onPendingEnqueued, dispose };
}
