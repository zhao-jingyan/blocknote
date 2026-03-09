/**
 * DirtyList - 待同步块映射
 * 以 blockId 为 key，每个块只保留最新一条记录，避免冗余
 */

export type DeltaOp = "insert" | "update" | "delete";

export type JsonDelta = {
  op: DeltaOp;
  blockId: string;
  data?: unknown;
  timestamp: number;
  seqId: number; // batch 内单调递增，反映编辑发生顺序，flush 后重置
  /** 首次操作，用于判断块是否本地创建（insert → update → delete 时直接移除） */
  firstOp?: DeltaOp;
};

export class DirtyList {
  private map = new Map<string, JsonDelta>();
  private seqCounter = 0;

  /** 标记块为脏，同 blockId 会覆盖；seqId 按 set 调用顺序递增 */
  set(blockId: string, op: DeltaOp, data?: unknown): void {
    const prev = this.map.get(blockId);
    const firstOp = prev?.firstOp ?? op;
    this.map.set(blockId, {
      op,
      blockId,
      data,
      timestamp: Date.now(),
      seqId: ++this.seqCounter,
      firstOp,
    });
  }

  /** 按 seqId 排序后取出并清空；seqId 仅在 batch 内有效，flush 后重置 */
  flushSortedBySeqId(): JsonDelta[] {
    const items = Array.from(this.map.values()).sort((a, b) => a.seqId - b.seqId);
    this.map.clear();
    this.seqCounter = 0;
    return items;
  }

  /** 从脏列表移除（同步成功后） */
  remove(blockId: string): void {
    this.map.delete(blockId);
  }

  getAll(): JsonDelta[] {
    return Array.from(this.map.values());
  }

  get(blockId: string): JsonDelta | undefined {
    return this.map.get(blockId);
  }

  clear(): void {
    this.map.clear();
  }

  size(): number {
    return this.map.size;
  }

  hasDirty(): boolean {
    return this.map.size > 0;
  }
}
