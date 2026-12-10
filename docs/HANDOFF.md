# 交接说明

给接手开发的 AI 看。这份文档自包含，你不需要读之前的对话。

## 这个项目要做什么

替代嘉立创 EDA 官方的 `easyeda-api` skill，把「AI 画板」这条路走通：自然语言进，器件和走线真的出现在 EDA 画布上。

官方那个是说明书加调试桥，只解决「接口怎么调」。这里要做的是「先放什么、放哪、连哪根、画错了谁兜底」。

## 运行架构

三层，能力完全不同，不要混：

```
┌─ 扩展主线程 src/index.ts ── 有 eda.* 全部 API；无 HTTP，禁 eval
│     ↕ postMessage（rpc / rpc-result）
├─ 助手面板 iframe/index.html ── 有 DOM、fetch、canvas；拿不到 eda 对象
│
├─ 虚拟工作台 iframe/workbench.html ── 同上，独立窗口
│
└─ 本地中枢 tools/dev-server.mjs ── WebSocket :49631，给命令行和外部 MCP 用
```

面板调 EDA 的唯一路径：`postMessage` → 主线程 → 反射层 → `eda.*`。这是平台限制。

## 文件地图

| 文件 | 行数 | 职责 |
|---|---|---|
| `extension/src/index.ts` | 891 | 主线程：反射层、命令表、画布读写、位号、移动删除 |
| `extension/iframe/index.html` | 4738 | 助手面板：UI、AI 编排、器件库、布局、放置、审核 |
| `extension/iframe/workbench.html` | 1198 | 虚拟工作台：渲染、拖动、审核意见展示 |
| `extension/src/api-catalog.ts` | 126 | 接口白名单，由脚本生成，勿手改 |
| `router/` | 521 | Python 布线调度器，**目前没接进画布** |
| `tools/eda-cli.mjs` | — | 命令行调 EDA，调试用 |
| `tools/eda-mcp.mjs` | — | MCP 服务，给外部平台挂载 |
| `tools/gen-api-catalog.mjs` | — | 扫官方文档生成白名单 |

### index.ts 关键函数

| 行号 | 函数 | 作用 |
|---|---|---|
| 35 | `openWorkbenchPanel` | 拉起虚拟工作台，900×640 |
| 61 | `openPanel` | 拉起助手面板 |
| 189 | `handleComponentOp` | 移动/删除的分发入口 |
| 287 | `buildPcbScene` | **PCB 场景**，读 pcb_PrimitiveComponent |
| 341 | `buildScene` | 原理图场景，按 documentType 分流 |
| 545 | `COMMANDS` | 中枢命令表（scene / api-list / open-workbench 等） |
| 647 | `applyMoves` | 移动实现，PCB 走 `modify`，原理图走 `setState_X` |
| 756 | `invokePath` | 反射层，调前查白名单 |
| 834 | `onSocketMessage` | 中枢消息入口 |

### index.html 关键区块

| 行号 | 区块 | 内容 |
|---|---|---|
| 743–889 | 基础 | 配置读写、`rpc`、`captureView` |
| 918–1090 | **布局** | `guessSize` / `autoLayout` / `refineOverlaps` / `drawNets` |
| 1092–1124 | 器件操作 | `componentOp` / `resolveRefs` |
| 1138–1251 | 会话 | 对话、消息、标题、绑定工程 |
| 1201–1227 | **工程归属** | `bindConversationToProject` / `projectSource` |
| 1769–1889 | AI 调用 | `resolveAgent` / `callModel` / `parseModelJson` |
| 1933–2108 | 环境 | `ensureSchematicOpen` / `snapshotEnv` / `envBlock` |
| 2108–2236 | **器件搜索** | `looksGarbled` / `pickDevice` / `searchBestDevice` |
| 2259–2370 | **器件库** | `storePut` / `storeSearch` / `storeDigest` |
| 2374–2460 | **管理员池** | `assignPartAgent` / `askPartAgent` |
| 2467–2588 | 入库 | `probePins` / `learnPart` / `refreshPart` |
| 2644–2757 | 视觉 | `renderSceneToDataUrl` / `describeScene` |
| 2864–2900 | **审核** | `runAudit` |
| 2953–4100 | **主循环** | `runAgent`，动作分发全在这一个函数里 |
| 4111–4183 | 交互卡 | 提问卡、开工卡 |
| 4390–4470 | 自主运行 | `runAutonomous` |

## 通用约定，改代码前必须知道

1. **单位两套**：原理图 0.01inch，PCB 1mil，差 10 倍。工作台用 `mapper.toView/toModel` 转换，任何新代码都不能绕过这一层。
2. **位号不在 eda 命名空间**：`setDesignator` 走 `designator` 消息，不走 `invokePath`。
3. **删除不可逆**：删除类动作必须过 `DELETE_ACTIONS` 那道闸，见 `runAgent`。
4. **位号为空会出 U?**：不要直接调 `sch_PrimitiveComponent.create`，用 `__place` / `__placeAll`。
5. **器件名可能乱码**：`looksGarbled` + 放完 `verifyPlaced` 读回校验，两道。
6. **白名单是硬约束**：`api-catalog.ts` 里没有的方法调不通，新增接口要重跑生成脚本。

## 六个任务包

按依赖顺序，前三包可以并行，04 依赖 03，05 独立。

| 编号 | 任务 | 难度 | 建议交给 |
|---|---|---|---|
| 01 | PCB 布线接入 | 高 | GPT |
| 02 | 布局引擎升级 | 中 | 任一 |
| 03 | 放置与连线强化 | 中 | 任一 |
| 04 | 工作台成为主入口 | 中 | 任一 |
| 05 | 器件库与管理员池 | 低 | 任一 |
| 06 | 工程归属与删除保护 | 低 | 任一 |

每包的详细契约见 `docs/handoff/` 下对应文件。接手前先读本文件。

## 已知的雷，别踩

**一、没有「从原理图更新到 PCB」的接口。** `DMT_Pcb` 全部方法只有 createPcb / deletePcb / getAllPcbsInfo / getCurrentPcbInfo / getPcbInfo / modifyPcbName。PCB 上要有器件，必须用户在 EDA 里手动点一次「更新到 PCB」。任何声称能自动同步的方案都是错的。

**二、库数据里没有引脚。** `ILIB_DeviceItem` 和 `ILIB_SymbolItem` 都没有 pins 字段，`LIB_Symbol` 也没有 getPins。引脚只能临时放置后读 `getAllPinsByPrimitiveId`，读完删掉。

**三、PCB 移动不能用 setState_X。** PCB 器件只有 `modify(id, {x, y})`。

**四、`search` 只返回 10 条。** `itemsOfPage` 参数传进去会让内部崩（`Cannot read properties of undefined (reading 'lists')`）。关键词必须精确。

**五、面板 rpc 必须带 `eda.` 前缀。** 剥掉前缀会让反射层直接拒绝。

**六、`getAllProjectsUuid()` 在没打开工程时返回 `[]`**，不是错误，是没上下文。

## 怎么验证改动

```bash
cd extension
npx tsc --noEmit -p tsconfig.json    # 类型
npm run build                         # 打包出 .eext
cd ..
node tools/eda-cli.mjs ping           # 确认扩展连着
node tools/eda-cli.mjs call --path eda.dmt_SelectControl.getCurrentDocumentInfo --args '[]'
```

真机验证需要 EDA 客户端开着、扩展已导入并点过「测试本地连接」。
