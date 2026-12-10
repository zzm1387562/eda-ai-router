# 任务 04：工作台成为主入口

## 目标

把虚拟工作台从「只能看」变成「能下指令、能确认、能微调」的操盘台。用户的最终意图是只留这一个窗口。

## 现状

`extension/iframe/workbench.html`，1100 行。

已有的：

| 功能 | 实现 |
|---|---|
| 读画布 | `refresh()` → `rpc('scene')` |
| 渲染 | `render()`，SVG 手绘，器件框 + 引脚点 + 连线 |
| 拖动 | `mousedown/mousemove/mouseup` + `pending` 暂存 |
| 应用移动 | `applyMoves` → `componentOp('move')` |
| 规则校验 | `check()`，重叠、越界、悬空端点 |
| PCB 支持 | `buildMapper` 处理 mil 单位换算 |
| 计划预览 | 虚线框（**已废弃**，见下） |

## 第一个问题：计划机制已经废了

0.45 版做过「AI 只写计划、工作台确认后落笔」。0.50 改成原理图直接画之后，这条链断了：

```javascript
// index.html:2590 readPlanItems
// index.html:2601 writePlan
// index.html:2613 mergePlan
```

**这三个函数只剩定义，零调用点。** 工作台永远读不到计划，顶部那条「执行计划」横条永远不出现。

处理方式二选一：

1. **删掉**这条死链，工作台定位为「查看 + 手调」
2. **复活**它，但改用途：原理图直接画，PCB 用计划确认（这更符合用户要的「先摆大件位置」）

推荐第二种。PCB 布局本来就该先看再落。

## 第二个问题：没有指令入口

工作台不能发消息给主 AI。要发，需要一条通道。

三种做法：

**A. 工作台 → 主线程 → 助手面板**

主线程要能拿到另一个 IFrame 的 window 引用。查 `sys_IFrame` 类有没有类似 `getIFrame(panelId)` 的方法：

```bash
node tools/eda-cli.mjs methods sys_IFrame
```

有的话，主线程转发 `postMessage` 即可。这是最干净的。

**B. 走本地存储**

工作台写 `localStorage['pending-command']`，助手面板轮询读取。能用，但轮询有延迟、有竞态。

**C. 工作台自己调 AI**

工作台直接 `fetch` 大模型接口，不走助手面板。配置要复制一份过去，代码重复但独立。

先做 A 的调研，不行再用 C。

## 第三个问题：PCB 大件布局没有专门的交互

用户的核心诉求是「画 PCB 时，先摆主控、连接器、传感器的大致位置」。

现状：工作台能显示 PCB 器件、能拖、能写回。但没有：

1. 大件/小件的视觉区分（全部一样画）
2. 「只摆大件」的模式（拖小件时也在改，容易误操作）
3. 大件摆放的规则提示（哪个该靠边、哪个该居中）

改进：

```
按位号首字母分两级：
U / J / P / Q → 大件，实心框 + 加粗位号
R / C / D / Y → 小件，半透明细框

加一个开关「只动大件」，开启时小件不可拖
```

## 验收标准

- [ ] 工作台能发一条指令给 AI，AI 收到并执行（先做最简单的：「按当前布局检查一下」）
- [ ] PCB 模式下，大件和小件视觉可区分
- [ ] 「只动大件」开关有效
- [ ] 拖完点应用，EDA 里器件真的动了（PCB 和原理图都要验）
- [ ] 死代码 `readPlanItems/writePlan/mergePlan` 要么删除，要么复活，不留悬空

## 相关代码

| 位置 | 内容 |
|---|---|
| `workbench.html` `buildMapper` | PCB 单位换算，新代码不能绕过 |
| `workbench.html` `boxOf` | 器件框计算，PCB 走 `guessPcbSize` |
| `workbench.html` `check` | 校验规则，PCB 跳过安全区判断 |
| `workbench.html` `renderPlanBar` | 计划横条，当前永不显示 |
| `src/index.ts:35` | `openWorkbenchPanel`，尺寸 900×640 |

## 注意

工作台和助手面板是两个独立 IFrame，**它们之间没有共享内存**。任何状态同步都要走消息或存储。

`mapper` 是全局变量，每次 `render()` 重建。新加的任何坐标计算都必须用 `mapper.toView/toModel`，直接混用会导致 PCB 上拖动漂移。
