# 任务 03：放置与连线强化

## 目标

放置的可靠性，和连线的正确性。

## 现状

主循环在 `index.html:2953 runAgent`，`__placeAll` 的处理分散在同一个函数里，顺序：

```
解析 items → runAudit 审核（fail 就拒绝）
→ 并发 searchBestDevice
→ autoLayout 排位
→ 逐个 create + verifyPlaced + setDesignator
→ refineOverlaps 避让
→ drawNets 连线
```

## 四个问题

**一、引脚号是模型编的。**

`drawNets` 按 `"U1.1"` 这种字符串找引脚，找不到就跳过并计数。但模型给的引脚号没有校验依据——STM32 的 VDD 在哪一脚，它是从记忆里猜的。

后果：线连到错的脚上，或者连不上。日志会显示「N 个引脚没找到」，但**它不区分「引脚号不存在」和「这个器件没有引脚数据」**。

改进方向：

1. 连线前先查本地库里的 `pins` 表。库里有这颗料的引脚定义，用它校验模型给的引脚号
2. 校验失败时不静默跳过，明确说「U1 没有 25 号引脚，这颗料只有 48 脚」
3. 库没有这颗料的引脚时，先 `__learn` 入库探引脚，再连

**二、L 形折线会穿过器件。**

`drawNets` 的走法：

```javascript
const midX = Math.round((a.x + b.x) / 2 / 10) * 10;
const line = [[a.x, a.y], [midX, a.y], [midX, b.y], [b.x, b.y]];
```

从中点折一次。如果两个引脚之间横着一个器件，线就压过去了。

改进方向：折点避让已有的器件框。简单做法是折点尽量往空白处偏，复杂做法是复用 `router/` 的通道逻辑（但那要栅格化，见任务 01）。

**三、没有引脚方向的考虑。**

引脚有朝向（左出、右出、上出、下出），理想走线是从引脚背向器件的一侧出来。当前完全忽略。

**四、放置失败的回滚不完整。**

`create` 成功但 `verifyPlaced` 失败时，代码会删掉那个器件并报错。但如果 `setDesignator` 失败，器件留着、位号是 `U?`，没人管。

## 验收标准

- [ ] 模型给的引脚号先经库校验，错的明确报错，不静默跳过
- [ ] 折线不穿过已知器件框（可用简单检测验证）
- [ ] `setDesignator` 失败时，器件被删除或明确标注，不留 `U?`
- [ ] 放 10 个器件、连 8 条网络，画布上没有重叠、没有穿器件的线

## 相关代码

| 位置 | 内容 |
|---|---|
| `index.html:2160` | `searchBestDevice`，器件搜索与库优先 |
| `index.html:2236` | `verifyPlaced`，放完读回校验 |
| `index.html:987` | `refineOverlaps` |
| `index.html:1043` | `drawNets` |
| `index.html:1111` | `resolveRefs`，位号转 id |
| `src/index.ts:709` | `applyDesignators` |
| `src/index.ts:736` | `resolveOwner`，位号不在 eda 命名空间 |

## 注意

`sch_PrimitiveWire.create(line, net)` 的坐标会吸附到最近的引脚。这意味着坐标差几个单位也能连上，但**吸附到哪个引脚是不确定的**——如果附近有两个引脚，可能连错。

所以坐标必须给准，不能靠吸附兜底。
