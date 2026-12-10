# 任务 07：让外部模型平台直接接入

## 目标

在 WorkBuddy / GPT / Claude 这类平台里说「画一块 STM32 最小系统板」，那个 AI 能直接驱动这个插件完成，不需要人肉在两边中转。

## 现状诊断

`tools/eda-mcp.mjs` 已经有了，四个工具，协议层实测通过：

| 工具 | 能力 |
|---|---|
| `eda_call` | 调任意 `eda.*` 接口 |
| `eda_api_list` | 查白名单 |
| `eda_scene` | 读画布 |
| `eda_open_workbench` | 开工作台 |

**但这只是「接口级」接入，不是「任务级」。**

外部 AI 拿到 `eda_call` 之后，画一块板要自己拼二十几次调用：

```
createProject → openProject → getCurrentProjectInfo → openDocument
→ lib_Device.search × N → sch_PrimitiveComponent.create × N
→ setDesignator × N → sch_PrimitiveWire.create × M
```

每一步它都要自己推理参数、自己处理失败、自己判断下一步。这等于把面板 AI 已经做好的活让它重做一遍，而且它不知道那些踩过的坑（乱码器件、空位号、坐标单位）。

## 核心判断

**MCP 应该暴露「任务」，不是「接口」。**

对比：

| 现在 | 应该是 |
|---|---|
| `eda_call("eda.sch_PrimitiveComponent.create", [...])` | `eda_place([{ref:"U1",keyword:"STM32F103C8T6"}])` |
| 外部 AI 拼 20 次 | 一次 |
| 逻辑在各平台里重复 | 逻辑在插件里，一份 |

面板里那套逻辑（审核、搜索打分、布局、避让、位号）已经调通了，不该让每个平台重新实现。

## 技术方案

### 前提：主线程能反向调用面板

已验证可行。`src/index.ts:99 onPanelMessage` 里：

```javascript
const replyTo = event.source as Window | null;
```

`event.source` 就是面板的 window。**缓存下来，主线程就能主动发消息。**

```javascript
let panelWindow: Window | null = null;

function onPanelMessage(event: MessageEvent): void {
	const message = event.data;
	if (!message || message.source !== 'eda-ai-router') return;
	if (event.source) panelWindow = event.source as Window;   // ← 加这一行
	...
}
```

这是整条链路的关键，没有它后面都做不了。

### 第一步：加三条反向通道

主线程收到中枢命令后，转发给面板执行，等结果再回传。

**消息格式**（主线程 → 面板）：

```javascript
{
  source: 'eda-ai-router-host',
  type: 'board-task',
  payload: {
    id: 't1',                    // 任务 id，用于回传匹配
    task: 'place',               // place | wire | audit | plan
    args: { items: [...] }
  }
}
```

**回传**（面板 → 主线程，复用现有 rpc-result 通道）：

```javascript
{
  source: 'eda-ai-router',
  type: 'board-result',
  payload: { id: 't1', ok: true, data: {...} }
}
```

### 第二步：主线程加命令

在 `COMMANDS`（`src/index.ts:545`）里加：

```javascript
'board-place':  (payload) => dispatchBoardTask('place', payload),
'board-wire':   (payload) => dispatchBoardTask('wire', payload),
'board-audit':  (payload) => dispatchBoardTask('audit', payload),
'board-plan':   (payload) => dispatchBoardTask('plan', payload),
```

`dispatchBoardTask` 的实现要点：

```javascript
async function dispatchBoardTask(task, args) {
	if (!panelWindow) throw new Error('面板没打开，先让用户打开助手面板');
	if (busy) throw new Error('另一个任务正在跑，等它结束');   // 会话锁，见下
	busy = true;
	try {
		const id = `t${Date.now()}`;
		return await waitForBoardResult(id, 120000, () => {
			panelWindow.postMessage({ source: 'eda-ai-router-host', type: 'board-task', payload: { id, task, args } }, '*');
		});
	} finally {
		busy = false;
	}
}
```

`waitForBoardResult` 就是一个带超时的 Promise，匹配 `board-result` 的 id。

### 第三步：面板监听并执行

在 `iframe/index.html` 的消息处理里加：

```javascript
if (message.type === 'board-task') {
	const { id, task, args } = message.payload;
	try {
		const data = await runBoardTask(task, args);
		parent.postMessage({ source: 'eda-ai-router', type: 'board-result', payload: { id, ok: true, data } }, '*');
	} catch (error) {
		parent.postMessage({ source: 'eda-ai-router', type: 'board-result', payload: { id, ok: false, data: String(error.message) } }, '*');
	}
	return;
}
```

`runBoardTask` 把已有的动作包一层，**不要重写逻辑**：

| task | 复用现有代码 |
|---|---|
| `place` | `__placeAll` 分支的完整链路（审核 → 搜索 → 布局 → 放置 → 避让） |
| `wire` | `drawNets` |
| `audit` | `runAudit` |
| `plan` | `runAudit` 只出意见不落笔 |

### 第四步：MCP 加任务级工具

`tools/eda-mcp.mjs` 的 `TOOLS` 里加：

```javascript
{
  name: 'eda_place',
  description: '批量放置器件。会先过审核，再搜索、布局、落笔、避让。一次给完整张表，不要一个个放。',
  inputSchema: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            ref: { type: 'string', description: '位号，如 U1' },
            keyword: { type: 'string', description: '型号或立创编号' },
          },
          required: ['ref', 'keyword'],
        },
      },
      nets: { type: 'array', description: '可选，给了就顺手连线' },
    },
    required: ['items'],
  },
},
{
  name: 'eda_audit',
  description: '只审核不落笔。返回 verdict(pass/warn/fail) 与问题清单。正式放置前先跑这个。',
  inputSchema: { type: 'object', properties: { items: { type: 'array' } } },
}
```

对应 `callTool` 里：

```javascript
case 'eda_place': {
	const data = await getHub().call('board-place', args);
	return textResult(JSON.stringify(data));
}
```

### 第五步：会话锁（关键，容易漏）

现在有两个可能同时在写画布：**面板里的 AI** 和 **外部平台**。同时跑会互相覆盖。

需要一把锁，落在主线程（唯一的共享层）：

```javascript
let busy = false;

// board-task 进来时检查
if (busy) throw new Error('别的东西正在改画布，等它结束再试');

// 同时面板自己发起的 rpc 写操作也要检查
// 在 handleRpc 里，对 sch_PrimitiveComponent.create / delete / move 这类做检查
```

锁的粒度按「一轮任务」算，不要按单次调用，否则一个放置流程里 10 次 create 会被自己卡住。

### 第六步：状态回传

外部 AI 需要知道画到哪一步了。`eda_scene` 已经有了，但要补一个更实用的：

```
eda_progress -> 返回 {阶段, 已放器件数, 网络数, 未完成项}
```

阶段从对话的 `lastStage`（ask/quote/build）读，实现简单。

## 验收标准

按顺序，全部通过才算完成：

- [ ] 主线程缓存了 `panelWindow`，面板没开时 `board-place` 给出明确错误
- [ ] 在外部平台（WorkBuddy）说「摆一颗 STM32F103C8T6 和两个 100nF」，画布上真的出现
- [ ] 外部调用和面板 AI 同时发起写操作时，第二个被拒绝并说明原因
- [ ] 任务超时（120 秒）能正确返回错误，不挂死
- [ ] 面板对话里能看到外部发起的任务记录

## 注意

**一、不要重写逻辑。** 面板里那套（审核、搜索打分、布局避让）踩过很多坑，直接包一层调用。重写一遍会把坑再踩一次。

**二、`postMessage` 的 targetOrigin 用 `'*'`。** 这不是疏忽，EDA 的 IFrame 是 `file://` 或 `app://` 协议，写死 origin 会失败。

**三、任务 id 要能匹配。** 多个任务并发时（虽然被锁挡住了），回传靠 id 对上，不要用全局变量。

**四、120 秒超时要真的生效。** 放 10 个器件大约 15-30 秒，留足余量，但不能无限等。

**五、外部平台看不到 EDA 的画面。** 它只能靠 `scene` 返回的结构化数据判断。所以 `scene` 的输出要保持紧凑——现在返回全部器件和引脚，器件一多就会爆掉上下文。考虑加一个 `detail` 参数，默认只给摘要。

## 完成之后的效果

```
你在 WorkBuddy 里说：
「画一块 STM32 最小系统，电源用 AMS1117-3.3，带 8M 晶振和复位电路，预算 50 内」

WorkBuddy 的 AI：
→ eda_api_list 确认接口
→ eda_scene 看当前状态
→ eda_place 提交器件表
→ eda_audit 查审核意见
→ 报告：放了 12 个器件，审核 warn，缺 NRST 上的电容

你切到 EDA，画布上已经摆好了。
```

这才是「平台直接接入」的完整形态。
