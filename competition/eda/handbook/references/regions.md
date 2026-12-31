## 怎么取消“禁止铺铜区域”

搜索别名包括禁止铺铜、禁止覆铜、禁铜区、禁铺区、挖空、Keepout、Region、NO_POURS。先分清图元，不能只凭画布上有一块空白就删除。

| 看到的对象 | 要查的接口或规则 | 正确处理 |
| --- | --- | --- |
| 单独的禁止覆铜区域 | `PCB_PrimitiveRegion`，规则只有 `[7]` | 明确要取消该区域时，按唯一 ID 删除这一个 Region |
| 同时禁止走线与覆铜 | `ruleType = [5,7]` | 只解除禁铜时留下 `[5]`。保留原区域、轮廓、层、名称和其余规则 |
| 禁填充、禁元件、禁走线或禁内电层 | `6`、`2`、`5`、`8` | 分别处理，不能当成 `7`。`9` 是约束区域 |
| 真正的覆铜边框 | `PCB_PrimitivePour` | 只在调整铜区边界时处理。取消禁铜不能删除地铜边框 |
| 覆铜生成的结果、填充或挖空 | `PCB_PrimitivePoured`、`PCB_PrimitiveFill`，以及原覆铜多边形的孔洞 | 查原始轮廓、净距、网络、优先级和孤岛。没有含 7 的 Region 就停止此删除流程 |
| 天线净空、锁定区域、锁定层 | `AIRF38_`、天线或射频标记、图元和层的锁定状态 | 保留，单独核对设计限制。名称无法识别的也要看图层、实际位置和用途 |

官方依据见[禁止区域与约束区域](https://prodocs.lceda.cn/cn/api/reference/pro-api.pcb_primitiveregion.html)、[区域规则枚举](https://prodocs.lceda.cn/cn/api/reference/pro-api.epcb_primitiveregionruletype.html)、[修改区域](https://prodocs.lceda.cn/cn/api/reference/pro-api.pcb_primitiveregion.modify.html)和[删除区域](https://prodocs.lceda.cn/cn/api/reference/pro-api.pcb_primitiveregion.delete.html)。这些接口标为 Beta，使用前应按目标版本核实。

### AI 布线助手里的操作

0.75.41 的 `eda_api_list` 虽能列到 `pcb_PrimitiveRegion.delete`，连接器会拦截直接改删区域。0.88.1 的 `eda_handbook` 增加 `regions` 和 `cli` 章节。传 `{"chapter":"api","q":"PCB_PrimitiveRegion"}` 可查接口，传 `{"chapter":"api","q":"禁止覆铜"}` 可按中文查找。工具名与参数对象分开填写。

1. **只读定位。** 使用 `eda_design` 列出当前 PCB 的区域。核对工程、文档 UUID、图元 ID、层、名称、轮廓和全部规则。若同名同层有多个候选，按实际位置区分，不按列表顺序处理。

```json
{"action":"region","details":{"op":"list"}}
```

2. **只读预览。** 要解除禁铺铜时优先用 `removeNoPour`。如果只剩规则 7，预览的 `kind` 是 `delete`。还有其它禁令时为 `modify`，查看 `afterRules`。显式的 `deleteRegion` 只接受规则恰为 `[7]` 的区域。只查图可以直接预览。若用户已明确授权修改旧板，先在目标 PCB 建立或恢复相应任务，再预览。新建局部返工任务可用 `{"action":"rework","details":{"scope":"仅解除用户指定区域的禁止覆铜，其他规则保持原样"}}`。已有任务时不要重复创建。

```json
{"action":"region","details":{"doc":"目标PCB的UUID","id":"目标区域ID","op":"removeNoPour"}}
```

3. **有明确修改授权才提交。** 已有工程使用与该工程绑定的修改任务，核对保护范围、备份和写锁。续画保护模式禁止改删。单纯查阅文档、询问能否删除或要求改进助手都不构成修改 PCB 的授权。下例是参数模板，操作前替换占位符，不能照抄提交。

```json
{"action":"region","details":{"doc":"目标PCB的UUID","id":"目标区域ID","op":"removeNoPour","apply":true,"previewId":"本次预览返回的值","reason":"填写授权依据和要解除的范围"}}
```

4. **复核。** 预览限同一任务、同一文档、同一操作、同一区域，五分钟内有效，仅最近一次预览可提交。成功后看 `verified` 和 `afterRules`。回读结果不明确时先查真实图纸并重新列出区域，不要重复写入。修改区域不会自动重建铜面。按 `edit_scan` 回读的覆铜 ID、名称、网络和层逐区调用 `refill`，再检查 `routing`、`pcbAudit` 和 `drc`。只有在确认原铜面恢复、网络和净距合格后才能认为该问题已解决。未铺铜处仍可能受其他规则影响。

### 扩展 API 对照

在独立扩展开发中，可用以下只读脚本枚举目标。它需要 EDA 的 `eda` 上下文。不要在普通 Node.js 或 PowerShell 里直接执行 JavaScript。

```javascript
const doc = await eda.dmt_SelectControl.getCurrentDocumentInfo()
if (doc?.documentType !== 3) throw Error("请先核实当前 PCB")
const areas = await eda.pcb_PrimitiveRegion.getAll()
return {
  doc: doc.uuid,
  areas: areas.map(r => ({
    id: r.getState_PrimitiveId(), name: r.getState_RegionName(),
    layer: r.getState_Layer(), rules: r.getState_RuleType(),
    locked: r.getState_PrimitiveLock(),
    contour: r.getState_ComplexPolygon().getSource()
  })).filter(r => r.rules.includes(7))
}
```

| 环节 | 官方调用形式 | 回读要求 |
| --- | --- | --- |
| 取图层和单个区域 | `eda.pcb_Layer.getAllLayers()`、`eda.pcb_PrimitiveRegion.get(id)` | 先核对层锁、图元锁和图纸 ID，确认规则和目标范围 |
| 混合规则仅去 7 | `eda.pcb_PrimitiveRegion.modify(id, {ruleType: originalRules.filter(v => v !== 7)})` | 原规则还含其他项才使用。检查剩余规则、原轮廓和其他区域均未变化 |
| 单独的 7 区域 | `eda.pcb_PrimitiveRegion.delete(id)` | 检查布尔回执，并用 `getAllPrimitiveId()` 和 `getAll()` 双重确认目标消失。不要传全板 ID 数组 |
| 重建受影响覆铜 | `eda.pcb_PrimitivePour.rebuildCopperRegions([pourId])` | 参数是覆铜边框 ID，不能填区域 ID。回读填充与连通情况 |
| 取 DRC 明细 | `eda.pcb_Drc.check(true, false, true)` | 逐项查看违规对象。区分清空禁令、重建覆铜、通过检查三个结果 |

表中的写方法用于核对接口语义。助手内按受控动作执行，不通过 `invoke` 绕过连接器。
