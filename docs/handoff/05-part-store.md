# 任务 05：器件库与管理员池

## 目标

让器件数据沉淀下来，第二次用到同一颗料时不用重新搜、重新猜。

## 现状

### 器件库

`index.html:2259–2370`，存 `localStorage['eda-ai-router.parts.v1']`。

```javascript
{
  version: 1,
  updatedAt: 1710000000,
  parts: {
    "C8734": {
      code: "C8734",
      name: "STM32F103C8T6",
      pkg: "LQFP-48",
      price: 12.5,
      stock: 1000,
      tags: ["MCU", "LQFP48", "ARM"],
      pins: [{ number: "1", name: "VBAT" }],
      vendor: "LCSC",
      checkedAt: 1710000000,
      source: "online"
    }
  },
  tags: { "mcu": ["C8734"], "lqfp48": ["C8734"] }
}
```

| 函数 | 作用 |
|---|---|
| `storePut` | 写入，引脚只增不覆盖 |
| `storeGet` | 按编号取 |
| `storeSearch` | 按词匹配，返回精简行 |
| `storeDigest` | 只返回标签和数量，给模型看 |
| `rebuildTags` | 标签索引由器件反推 |

### 入库流程

`index.html:2467–2588`

```
searchBestDevice → probePins（临时放置读引脚再删）→ classifyPart（小模型打标签）→ storePut
```

### 管理员池

`index.html:2374–2460`

```javascript
{ agents: [{ id, projects: [uuid], memory: [], learned: 0 }] }
```

规则：每实例最多 5 个工程，第 6 个自动新建；绑定不可撤销。

## 四个待办

**一、引脚探测没在真机验证过。**

```javascript
sch_PrimitiveComponent.create(
  { libraryUuid, uuid }, 585, 412, null, 0,
  false,   // rotation
  false,   // addIntoBom
  false    // addIntoPcb
)
```

最后两个 `false` 会不会被接受不确定。如果被拒绝，入库会降级成「只存价格封装、引脚留空」。

验证：开一张原理图页，跑

```bash
node tools/eda-cli.mjs call --path eda.sch_PrimitiveComponent.create --args '[{"libraryUuid":"...","uuid":"..."},585,412,null,0,false,false,false]'
```

看返回。

**二、库里没有这颗料时，连线会连错。**

`drawNets` 需要引脚坐标。如果库里有 `pins`，可以用它校验模型给的引脚号；如果没探过，只能靠模型猜。

改进：连线前检查，库里没有就先 `learnPart`。

**三、管理员池的 5 个工程上限，没有回收机制。**

工程删了名额也不放。这是设计意图（避免上下文互串），但会导致用久了池子越来越大。

当前没有清理入口。可以考虑在设置页加一个「重置管理员池」按钮，清空 `localStorage['eda-ai-router.pool.v1']`。

**四、库的持久化只在 localStorage。**

换机器、清缓存就没了。`storePut` 里可以顺手导出一份到中枢，或者加一个「导出 JSON」按钮。

用户明确说过要「本地 JSON 文件」，而 localStorage 不是文件。加导出功能能部分满足。

## 验收标准

- [ ] 引脚探测在真机跑通，`pins` 数组非空
- [ ] 入库 10 颗料，`storeDigest` 的标签索引合理
- [ ] 第二次搜同一颗料，走库命中而不是在线搜（日志能看出来）
- [ ] 库导出成 JSON 文件，能被外部读取
- [ ] 管理员池第 6 个工程自动开新实例，行为可观察

## 相关代码

| 位置 | 内容 |
|---|---|
| `index.html:2108` | `looksGarbled`，乱码判定 |
| `index.html:2117` | `pickDevice`，搜索打分 |
| `index.html:2160` | `searchBestDevice`，库优先 + 在线复核 |
| `index.html:2467` | `probePins` |
| `index.html:2497` | `classifyPart` |
| `index.html:2564` | `refreshPart`，价格库存复核 |
| `index.html:4475` | `paintSettings`，显示库统计 |

## 注意

**库里的价格是快照。** `searchBestDevice` 命中库之后会调 `getByLcscIds` 复核一次价格库存，这个复核不能省——报价用的是实时价，库里的是上次的。

**`storePut` 的引脚只增不覆盖。** 探测一次代价不小（要放置、读、删），别让空的覆盖掉已有的。
