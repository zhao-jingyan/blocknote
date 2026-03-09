/**
 * ReceivedList - 模拟后端收到的数据
 * 接口返回成功后，OnFlight 的数据移入此处
 */

import type { JsonDelta } from "./DirtyList";

export type ReceivedBatch = {
  sendTimestamp: number;
  receivedAt: number;
  deltas: JsonDelta[];
};

export class ReceivedList {
  private list: ReceivedBatch[] = [];

  add(batch: ReceivedBatch): void {
    this.list.push(batch);
  }

  getAll(): ReceivedBatch[] {
    return [...this.list];
  }

  clear(): void {
    this.list = [];
  }

  size(): number {
    return this.list.length;
  }
}
