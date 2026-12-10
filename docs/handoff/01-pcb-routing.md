# 任务 01：PCB 布线接入

难度最高的一包。这一包做完，「替代官方」才有实质内容。

## 目标

让 AI 能在 PCB 上真的画出走线，而不只是摆器件。

具体：给一组网络（哪些焊盘连在一起），算出每条线的路径，落到 `pcb_PrimitiveLine`。

## 现状

### 已经有的

`router/` 里有完整的离线调度器，407 行，12 个测试通过：

```python
# router/scheduler.py
class Scheduler:
    def __init__(self, grid: Grid, max_rounds: int = 5)
    def route(self, nets: Iterable[Net]) -> dict

# router/model.py
class Net:        pins, weight, routed
class NetClass:   # IntEnum，按电气等级分级
class Pin:        x, y

# router/cost.py
def wire_length(path) -> int
def total_cost(nets, grid) -> dict   # 总长+过孔+拥塞平方+硬约束罚分

# router/priority.py
def sort_nets(nets) -> list[Net]
def validate_hard_claim(net) -> bool
```

输入是栅格化板面 + 网络表，输出是路径计划 + 代价数字。

### 缺的

**它从没接进画布。** 搜 `pcb_PrimitiveLine` 在 `extension/` 下结果是 0。`extension` 里也没有任何一行引用 `router`。

所以这一包的第一件事是**把两边的数据打通**，而不是重写算法。

## 契约

### 输入：从 EDA 拿什么

PCB 场景已经在主线程读好了，见 `extension/src/index.ts:287 buildPcbScene`：

```javascript
{
  ok: true,
  mode: 'pcb',
  board: { minX, minY, maxX, maxY },   // 单位 mil
  parts: [
    { id, ref, name, footprint, x, y, layer, rotation, pins: [] }
  ],
  wires: []
}
```

**注意 `pins` 是空数组**。PCB 器件没有引脚坐标，焊盘几何在封装里，当前接口没读。这是这一包要补的第一块。

焊盘位置有两个来源，选一个：

1. `pcb_PrimitiveComponentPad` 类，查 `getAllPrimitiveId` 看看有没有按器件取焊盘的方法
2. `pcb_PrimitiveComponent.get_1` 或器件的 `pads` 字段，需要真机验证

**验证方式**：打开一个已有器件的 PCB，`node tools/eda-cli.mjs call --path eda.pcb_PrimitiveComponentPad.getAllPrimitiveId --args '[]'`，看返回。

### 输出：写到哪

PCB 走线只有一条路：

```javascript
eda.pcb_PrimitiveLine.create(
  layer,           // 层，TPCB_Layers 枚举，顶层信号用 1
  points,          // [[x,y], [x,y], ...]，单位 mil
  width,           // 线宽，mil
  net              // 网络名
)
```

**这个签名没有在真机上验证过。** 先查白名单：

```bash
node tools/eda-cli.mjs methods pcb_PrimitiveLine
```

再拿一条测试线试：在 EDA 里手动画一根线，读它回来对照参数。

## 怎么做

### 第一步：把焊盘读出来（半天）

改 `buildPcbScene`，让每个 part 带上 pads：

```javascript
{ id, ref, ..., pads: [{ number, x, y }] }
```

验收：`node tools/eda-cli.mjs scene` 输出里能看见焊盘坐标，和 EDA 里目测位置一致。

### 第二步：Python 侧接真数据（半天）

现在 `router/demo.py` 是硬编码的 40×30 测试板。改成能接受外部 JSON：

```bash
python -m router.route --input board.json --output plan.json
```

`board.json` 结构建议：

```json
{
  "grid": { "cols": 200, "rows": 150, "pitch": 10 },
  "nets": [
    { "name": "VCC", "class": "POWER", "pins": [[1200,800],[1350,800]] }
  ]
}
```

`plan.json`：

```json
{
  "cost": { "length": 4200, "vias": 2, "congestion": 0 },
  "routes": [
    { "net": "VCC", "path": [[1200,800],[1280,800],[1350,800]] }
  ]
}
```

验收：同样的输入跑两次，输出完全一致（确定性是这套设计的底线）。

### 第三步：把计划落成线（一天）

面板加一个动作：

```
__route -> [{"nets":[{"name":"VCC","pins":["U1.1","C1.1"]}]}]
```

流程：

```
读 PCB 场景 → 取焊盘坐标 → 转成 router 输入
→ 调 Python（子进程或本地 HTTP）
→ 拿回路径 → 批量 pcb_PrimitiveLine.create
```

**Python 怎么调**：面板有 `fetch`，不能起进程；主线程能起进程但没有 HTTP。
两种办法：
1. 中枢（`tools/dev-server.mjs`）里加一个 `/route` 端点，面板 fetch 它，它 `child_process` 调 Python
2. 或者把 router 的逻辑用 JS 重写，放主线程

推荐第一种。中枢已经有 HTTP 服务，加一个路由即可。

验收：说「把 VCC 和 GND 连起来」，画布上真的出现两根线，网络名正确。

### 第四步：处理失败（关键）

布线必然有布不通的情况。不能静默。

`Scheduler.route()` 返回的 dict 里应该有未布通的网络。面板必须：

1. 告诉用户哪几条没布通
2. 说明原因（通道被占 / 焊盘在禁区 / 层数不够）
3. 不要假装成功

## 验收标准

全部满足才算完成：

- [ ] `scene` 返回的 PCB 器件带焊盘坐标，与 EDA 目测一致
- [ ] `python -m router.route` 能接受 JSON 输入、输出 JSON，无硬编码
- [ ] 同样输入两次运行结果完全一致
- [ ] 面板有 `__route` 动作，能真的画出线
- [ ] 布不通的网络会明确报告，不静默
- [ ] 代价数字（总长、过孔、拥塞）能在对话里显示

## 必须遵守的约束

**一、布线逻辑不能用 AI。** 这是原设计的核心判断，理由写在 `docs/adr/0001`：

> 每轮一次 API 调用，二十轮的钱和时间烧在重复推演同一件事上；每次输出不完全一致，引入随机震荡，收敛判据失效；无法复现。

确定性代码几毫秒跑完，模型做不到。AI 只负责把需求翻译成网络表。

**二、栅格化会损失几何精度，接受这个损失。** 理由见 `docs/ARCHITECTURE.md`：

> 拥塞的本质是容量有限，不是几何连续，栅格足以回答「谁让谁」。

**三、板框不要靠接口猜。** `getCurrentPcbInfo` 返回的字段名在不同版本不稳，用器件包围盒外扩推算，现有的 `buildPcbScene` 已经是这么做的，照抄。

**四、单位统一用 mil。** 原理图那套 0.01inch 不要混进来。

## 一个已知的算法缺陷，别当成 bug

`docs/adr/0003` 记着：当前是顺序布线，按权重降序布，高优先级永远先占通道，**竞价与撕线机制无法自启动**。

这不是实现错误，是排序策略的必然结果。要修就得改成迭代式协商（多轮 rip-up & reroute）。这一包**不要求修复**，但要知道它存在，别在验收时把它当成新引入的 bug。

## 参考

- `router/scheduler.py:127` `route()` 的返回值结构
- `router/cost.py:18` `total_cost()` 的指标定义
- `docs/adr/0001-deterministic-scheduler-first.md`
- `docs/adr/0003-negotiation-needs-iteration.md`
- `extension/src/api-catalog.ts` 查 `pcb_PrimitiveLine` 有哪些方法
