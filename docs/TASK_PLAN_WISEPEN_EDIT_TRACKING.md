# WisePen 编辑轨迹与溯源系统 - 任务规划文档

**文档状态**：开发中  
**最后更新**：2026-3-9  
**关联需求**：[T-0] 笔记编辑功能  
**前端负责人**：@赵敬彦  

---

## 一、现状与差距分析

### 1.1 已有实现

| 模块 | 文件 | 现状 | 与设计差距 |
|------|------|------|------------|
| Delta 计算 | `dirtyTracking.ts` | ✅ Block 级 diff（added/removed/modified） | 需补充 client_timestamp、seq_id |
| 同步队列 | `syncQueue.ts` | ✅ 单队列 + 定时 flush | 需改为**双缓冲区**（Pending + Sending） |
| 编辑器集成 | `App.tsx` | ✅ useEditorChange + 500ms 防抖 + 结构性立即 flush | 缺 LocalStorage 落盘、API 调用、状态灯 |
| Paste 溯源 | - | ❌ 无 | 需新增 |
| API 对接 | - | ❌ 无 | 需对接 `/sync`、`/recovery`、Source Log 接口 |

### 1.2 Config 参数对照

| 设计参数 | 建议值 | 当前实现 | 待调整 |
|----------|--------|----------|--------|
| Cache 倒计时（编辑防抖） | 300-500ms | 500ms | 可调为 300-400ms |
| Sync 计时（无操作静默保存） | 3-5s | 3s | 已接近 |
| Sync 重试次数 | 3 | - | 需实现 |
| Recovery 重试次数 | 3 | - | 需实现 |

---

## 二、任务分级与排期建议

### T-0（阻断性核心功能）

| 任务 ID | 任务描述 | 依赖 | 预估 | 负责人 |
|---------|----------|------|------|--------|
| T0-1 | **双缓冲区 SyncQueue 重构**：Pending Queue + Sending Queue，避免发送时用户继续输入导致竞态 | 无 | 1d | 前端 |
| T0-2 | **增量同步接口对接**：POST `/api/v1/doc/{docId}/sync`，携带 client_id、base_version、seq_id、ops | T0-1 | 1d | 前端+后端 |
| T0-3 | **LocalStorage 双重保障**：API 请求前先写入 LocalStorage，成功返回后清理；失败保留供重试 | T0-1 | 0.5d | 前端 |
| T0-4 | **状态灯 UI**：右上角「保存中 / 已保存 / 离线」三态展示 | 无 | 0.5d | 前端 |

### T-1（重要业务功能）

| 任务 ID | 任务描述 | 依赖 | 预估 | 负责人 |
|---------|----------|------|------|--------|
| T1-1 | **Change Log 原子化存储**：将 DocumentDelta 序列化为 delta_json，随 sync 请求一并提交；后端写入 change_logs 表 | T0-2 | 后端主导 | 后端 |
| T1-2 | **时序一致性**：所有日志携带 client_timestamp（ISO 高精度）；前端维护 last_synced_v，后端返回 new_version 做基准对齐 | T0-2 | 0.5d | 前端+后端 |
| T1-3 | **Source Log：Paste 监听**：拦截 onPaste，提取 clipboardData，构造 source_payload 发送独立接口 | 无 | 1d | 前端 |
| T1-4 | **Source Log：来源识别**：解析 URL、应用名；支持 text/wisepen-source 内部组件溯源 | T1-3 | 0.5d | 前端 |
| T1-5 | **多级触发完善**：Delete 操作触发 Debounce 后直接推送（紧迫模式）；队列满或长超时强制推送（强制模式） | T0-1 | 0.5d | 前端 |
| T1-6 | **异常自愈：网络重试**：HTTP Timeout 后自动重试 3 次 | T0-2 | 0.5d | 前端 |
| T1-7 | **异常自愈：Recovery 接口**：收到 VERSION_MISMATCH 时，改发 PUT `/recovery` 全量快照 | T0-2 | 1d | 前端+后端 |

### T-2（体验优化 / 非紧急）

| 任务 ID | 任务描述 | 依赖 | 预估 | 负责人 |
|---------|----------|------|------|--------|
| T2-1 | **IndexedDB 终极离线**：全量保存失败时，数据写入 IndexedDB，网络恢复后自动恢复 | T1-7 | 1d | 前端 |
| T2-2 | **内部组件复制注入**：在「参考资料卡片」「AI 生成结果」等复制时 setData('text/wisepen-source', sourceID) | T1-4 | 0.5d | 前端 |
| T2-3 | **埋点与统计**：sync 接口耗时、失败率、Paste 触发次数等 | - | 0.5d | 前端 |
| T2-4 | **用户感知优化**：弱网下状态灯文案（如「正在同步…」「网络恢复后自动同步」） | T0-4 | 0.5d | 前端 |

---

## 三、详细实现建议

### 3.1 双缓冲区 SyncQueue 设计

```text
┌─────────────────┐     flush 触发    ┌─────────────────┐
│  Pending Queue  │ ────────────────► │  Sending Queue  │
│  (实时收集)      │   交换指针        │  (发送中锁定)     │
└─────────────────┘                   └────────┬────────┘
        ▲                                          │
        │ 用户继续输入                              │ API
        │ 入队 Pending                              ▼
        │                                   成功 → 清空 Sending
        │                                   失败 → 合并回 Pending
        └──────────────────────────────────────────┘
```

**核心逻辑**：
- `enqueue(delta)` → 只写入 Pending
- `flush()` 时：Pending 与 Sending 交换（或 Sending = Pending 浅拷贝，Pending 清空）
- API 成功：清空 Sending
- API 失败：Sending 合并回 Pending，触发重试

### 3.2 Delta 序列化格式（与后端约定）

```json
{
  "client_id": "uuid-xxx",
  "base_version": 102,
  "seq_id": 45,
  "client_timestamp": "2026-03-09T10:30:00.123Z",
  "ops": [
    {
      "type": "insert",
      "block_id": "xxx",
      "block": { /* BlockNote block */ }
    },
    {
      "type": "delete",
      "block_id": "yyy"
    },
    {
      "type": "modify",
      "block_id": "zzz",
      "before": {},
      "after": {}
    }
  ]
}
```

需与现有 `DocumentDelta`（added/removed/modified）做映射转换。

### 3.3 Source Log Payload 示例

```json
{
  "client_timestamp": "2026-03-09T10:30:01.456Z",
  "doc_id": "xxx",
  "source_type": "external",
  "origin_url": "https://example.com/page",
  "origin_app": "Chrome",
  "content_preview": "前100字...",
  "internal_source": null
}
```

`internal_source` 存在时表示来自 WisePen 内部组件。

### 3.4 文件结构建议

```text
src/
├── api/
│   ├── sync.ts          # POST /sync、PUT /recovery
│   └── sourceLog.ts     # Source Log 上报
├── hooks/
│   └── usePasteSource.ts   # Paste 监听与溯源
├── utils/
│   ├── dirtyTracking.ts    # 已有
│   ├── syncQueue.ts        # 重构为双缓冲
│   ├── localStorageCache.ts  # 双重保障
│   └── timestamp.ts        # client_timestamp 工具
├── components/
│   └── SaveStatusLight.tsx  # 状态灯
└── App.tsx
```

---

## 四、验收检查清单

| 验收项 | 对应任务 | 检查方式 |
|--------|----------|----------|
| 数据完整性 | T0-2, T1-1 | 连续 10 次 Auto-save，change_logs 应有 10 条记录 |
| 断网重传 | T0-3, T1-6 | 断网编辑 → 恢复网络 → LocalStorage 缓存自动同步 |
| 溯源捕获 | T1-3, T1-4 | 从第三方网页粘贴 → SourceLog 接口被调用，origin_url 非空 |
| 性能防御 | T0-2 | 后端 (session_id, seq_id) 去重，防重复插入 |
| 状态灯 | T0-4 | 保存中蓝、已保存绿、离线/失败红 |

---

## 五、开发顺序建议

```text
Phase 1（T-0，约 3d）
  T0-1 双缓冲 SyncQueue
  T0-3 LocalStorage 双重保障
  T0-4 状态灯
  T0-2 增量同步接口（与后端联调）

Phase 2（T-1，约 4d）
  T1-1 Change Log 持久化（后端）
  T1-2 时序一致性
  T1-3 + T1-4 Source Log
  T1-5 多级触发
  T1-6 网络重试
  T1-7 Recovery 接口

Phase 3（T-2，按需）
  T2-1 IndexedDB
  T2-2 内部复制注入
  T2-3 埋点
  T2-4 状态灯文案
```

---

## 六、风险与依赖

| 风险 | 缓解措施 |
|------|----------|
| 后端 sync/recovery 接口未就绪 | 前端先用 Mock 实现 FSM 与双缓冲，接口 ready 后替换 |
| BlockNote Paste 事件可能被内部处理 | 使用 editor 的 `addProseMirrorPlugins` 或 DOM 层 `addEventListener('paste')` 提前拦截 |
| LocalStorage 容量限制 | 单次 delta 过大时压缩或分批；长期考虑 IndexedDB |

---

*本文档基于 [T-X] WisePen 技术设计文档 整理，后续可根据评审意见迭代。*
