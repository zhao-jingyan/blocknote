/**
 * OnFlightList - 发送中的 delta 列表
 * 从 Pending 取出后、等待接口返回前暂存
 */

import type { JsonDelta } from "./DirtyList";

export class OnFlightList {
  private list: JsonDelta[] = [];

  add(deltas: JsonDelta[]): void {
    this.list.push(...deltas);
  }

  removeAll(): void {
    this.list = [];
  }

  getAll(): JsonDelta[] {
    return [...this.list];
  }

  size(): number {
    return this.list.length;
  }

  isEmpty(): boolean {
    return this.list.length === 0;
  }
}
