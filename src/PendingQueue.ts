/**
 * PendingQueue - 待发送队列
 * 接收从 DirtyList 按 seqId 排序 flush 出的 delta 批次
 *
 * ## 能否「还原文档」？
 *
 * **结论：不能单独还原，需配合 base 文档。按 seqId 排序可正确重放。**
 *
 * ### 数据结构
 * - DirtyList 存的是「每个 block 的最终 op」，不是操作序列
 * - 按 seqId 排序得到的是「编辑发生顺序」，与 getChanges 顺序一致
 *
 * ### 能还原的情况
 * - 有 base 文档（如服务端版本）时：对 base 依次应用 insert/update/delete 可得到最终文档
 * - insert/update 的 data 含完整 block（含 parent、children），单条 op 可独立应用
 * - 自上而下编辑、简单嵌套时，timestamp 序通常等于正确依赖序（父先于子）
 *
 * ### 不能完全保证的情况
 * - 父子同时创建：seqId 按 set 调用顺序，可保证父先于子
 * - 拖拽重排：仅 timestamp 无法表达 block 间的顺序变化
 * - 无 base 文档：PendingQueue 只有变更，缺少完整文档，无法单独还原
 *
 * ### 建议
 * - 用于同步：可，服务端通常用 last-write-wins 或 OT/CRDT，单条 op 自洽
 * - 用于离线恢复：需要 base + 有序 op 序列，按 seqId 排序
 */

import type { JsonDelta } from "./DirtyList";

export class PendingQueue {
  private queue: JsonDelta[] = [];

  /** 将一批 delta 入队（已按 seqId 排序） */
  enqueue(deltas: JsonDelta[]): void {
    this.queue.push(...deltas);
  }

  /** 取出所有待发送项并清空 */
  flush(): JsonDelta[] {
    const items = [...this.queue];
    this.queue = [];
    return items;
  }

  getAll(): JsonDelta[] {
    return [...this.queue];
  }

  size(): number {
    return this.queue.length;
  }

  isEmpty(): boolean {
    return this.queue.length === 0;
  }
}
