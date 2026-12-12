# PCB 图元、层与走线

这一章解决「板子已经有了，怎么改、怎么走线、怎么设层」。所有坐标、单位、签名都以当前 EDA 版本和 `eda_api_list` 为准；下面是 0.64 实测可用的做法。

## 单位、坐标与图元

- PCB 数据坐标单位是 **mil**：1 mil = 0.0254 mm，1 mm = 39.3700787 mil。连接器 `outline` 用毫米，`via`/`pour`/`line` 用 mil，两套不要混。
- 原理图坐标单位是 **10 mil**（`sch_PrimitiveComponent.create` 的 x/y 按此换算）；PCB 是 1 mil。`eda_scene` 返回的坐标按各自文档单位解释。
- 图元 ID 是字符串。创建后先读 `getState_PrimitiveId()`，再用 `get(id)` 回读；`modify` 返回后要重新 `get` 才能拿到画布最新值。
- 常用图元：`Component`（器件）、`Pad`（焊盘）、`Line`（直线走线）、`Arc`（圆弧走线）、`Via`（过孔）、`Pour`（覆铜边框）、`Poured`（实际填充）、`Polyline`（板框/折线）、`Region`（禁布/约束区）、`Fill`（实心填充）、`Dimension`（尺寸）、`Image`（图片）、`Object`（其它）。0.64 白名单里没有 `pcb_PrimitiveString`；要放丝印文字先用 `eda_api_list` 查，查不到就报告缺失，不要拿别的图元冒充。
- 器件外形/焊盘范围用 `pcb_PrimitiveComponent.getAllPinsByPrimitiveId(id)` 和 `pcb_Primitive.getPrimitivesBBox(...)` 取，不要用器件原点当外形中心。

## 层与叠层

先记住层 ID（`EPCB_LayerId`）：

| ID | 层 | 用途 |
|---|---|---|
| 1 / 2 | TOP / BOTTOM | 顶层/底层铜 |
| 3 / 4 | TOP/BOTTOM SILKSCREEN | 丝印 |
| 5 / 6 | TOP/BOTTOM SOLDER MASK | 阻焊 |
| 7 / 8 | TOP/BOTTOM PASTE MASK | 锡膏 |
| 9 / 10 | TOP/BOTTOM ASSEMBLY | 装配 |
| 11 | BOARD OUTLINE | 板框；只能用 Polyline |
| 12 | MULTI | 多层 |
| 13 | DOCUMENT | 文档注释 |
| 14 | MECHANICAL | 机械 |
| 15 / 16 | INNER_1 / INNER_2 | 内层铜 |
| 47 / 56 | HOLE / DRILL DRAWING | 孔/钻孔图 |
| 57 | RATLINE | 飞线 |
| 71–100 | CUSTOM_1…30 | 自定义层 |

读层：

```
eda.pcb_Layer.getAllLayers()        // 含停用内层；筛选 type==='SIGNAL' && layerStatus===1
eda.pcb_Layer.getCurrentLayer()
eda.pcb_Layer.getStackup()          // 物理叠层、铜厚、介质厚度、材料、介电常数
```

改层：

```
eda.pcb_Layer.setTheNumberOfCopperLayers(4)   // 新 PCB 默认 2；4 层会加 INNER_1=15、INNER_2=16
eda.pcb_Layer.modifyLayer(15, {name:'GND2', color:'#3366FF', transparency:30, type:...})
eda.pcb_Layer.lockLayer([1,2]); eda.pcb_Layer.unlockLayer([1,2])
eda.pcb_Layer.setLayerVisible(4); eda.pcb_Layer.setLayerInvisible(4)
eda.pcb_Layer.selectLayer(1)
eda.pcb_Layer.setInactiveLayerTransparency(60)
eda.pcb_Layer.setLayerColorConfiguration(2)   // 1=EASYEDA，2=ALTIUM_DESIGNER
eda.pcb_Layer.setPcbType(1)                   // 1=普通板，2=FPC 软板；FPC 会加补强层
eda.pcb_Layer.addCustomLayer(); eda.pcb_Layer.removeLayer(id)  // 自定义层 71 起
```

规则与边界：

- `modifyLayer` 只能改**内层**和**自定义层**的名称；只有内层能改类型；颜色用 `#RRGGBB`；透明度 0–100。
- 减少铜层前先确认内层没有图元；有图元时减少会失败。层数、叠层、铜厚属于制造参数，**必须让用户确认**后再改。
- 隐藏层只是视图，不等于铜被删除；锁定层会阻止编辑。不要把 `setLayerInvisible` 当成删铜。
- 阻焊/锡膏开窗由焊盘/过孔的 `solderMaskExpansion` 和规则控制，不是改层颜色；开窗大小要回到焊盘或规则里改，改完回读。
- 每层默认线宽/间距/过孔规则在规则配置里按层 ID 分组；改层名/颜色不会改规则。要改线宽/净空，走 `pcb_Drc` 的规则配置，读 `getCurrentRuleConfiguration` 后按层核对，再回读。
- 物理叠层用 `getStackup` 读；`overwriteCurrentPhysicalStackingConfiguration` 有数据丢失风险，未经用户明确要求不要调用。`setPcbType(2)` 只用于 FPC；普通板保持 1。
- **0.64 连接器的门禁**：`eda.pcb_` 写入要求 `job.layout` 已设置（即已 `preview → apply` 过布局），所以层数/层属性通常要等首次 `preview → apply` 之后才能改。改完层数/叠层后重新 `routing`、重建覆铜、跑 DRC；不要把它当纯显示设置。

## 移动、旋转、换面

### PCB 器件

0.64 里**不要**用 `eda_call` 直接调 `pcb_PrimitiveComponent.modify/delete`，连接器会拦截。走布局流程：

```
eda_design preview  details.moves=[{id,x,y,rotation}, ...]
eda_design apply
eda_scene 回读每个 id 的 x/y/rotation
```

要点：

- x/y 是器件**锚点**（封装原点），不是外形中心。先用 `getAllPinsByPrimitiveId` 取焊盘绝对坐标，再用目标焊盘反算原点；旋转/换面会改变偏移，必须重算。
- `preview` 会检查同层封装中心不重合、固定位号不移动；它**不检查**外形/ courtyard 干涉。自己要按焊盘外框、器件高度、丝印/装配边界检查。
- 成组移动：给所有要动的 ID 同一个位移，保持相对位置；固定件从 moves 里排除；分批提交，每批 apply 后回读。
- 移动后旧走线不会跟着走。对受影响网络用 `pcb_PrimitiveLine.getAll(net)` 找到旧线段，按坐标判断是否还接在旧焊盘上；只删除/修改该网络、该区域的线段，再重新走线。不要 `clearRouting('all')`。
- `apply` 只改 x/y/rotation，**不支持换面**（preview 的 moves 没有 layer 字段）；0.64 直接 `modify({layer:2})` 又被拦截。需要翻面时让用户在 EDA 里手动翻转，或让扩展新增受控换面动作；不要绕过连接器。
- 锁定件（`primitiveLock=true`）和 `begin.fixedRefs` 不能移动；要动先让用户解除固定，并重新走 begin 的确认流程。

### 原理图器件

```
eda.sch_PrimitiveComponent.modify(id, {x, y, rotation, designator?})
```

- 坐标单位 10 mil；引脚可能在半格（如 698.5），用 `getAllPinsByPrimitiveId` 的原始坐标，不要四舍五入。
- 移动器件不会移动导线。先记录该器件所有引脚网络，移动后用 `sch_PrimitiveWire.modify(id,{line:[[x1,y1,x2,y2],...]})` 把导线端点移到新引脚，或删除旧线重新 `sch_PrimitiveWire.create`。导线必须水平/垂直；T 型连接要分次 create 才能在交点形成 junction。
- 任何 `eda.sch_` 写入都会让 `job.sch` 失效并退回 schematic 阶段；移动后必须重新 `eda_design schematic` 核验网表/ERC。
- 固定位号（`fixedRefs`）和锁定件不能移动；删除只能走 `remove` + `removableRefs`。

### 走线/焊盘/过孔单独移动

- 走线：`pcb_PrimitiveLine.modify(id,{startX,startY,endX,endY,layer,lineWidth,net,primitiveLock})`；只改有依据的线段，改完回读并跑 DRC。
- 焊盘：器件焊盘随器件走，不要单独改；游离焊盘用 `pcb_PrimitivePad.modify`，并确认网络不变。
- 过孔：`pcb_PrimitiveVia.modify(id,{x,y,holeDiameter,diameter,...})`；移动后两层线段必须仍与孔中心同网相接，否则会留飞线。

## 复制、对齐、丝印与测试点

- **复制器件**：PCB 用 `pcb_PrimitiveComponent.create(库项, 1|2, x, y, rotation, lock)`，原理图用 `sch_PrimitiveComponent.create(库项,x,y,子件,rotation,mirror,addIntoBom,addIntoPcb)`。没有「选中复制」的批量 API；复制后必须重新设位号、确认加入 BOM/转 PCB，并检查网络是否被复制成同一网。整块板复制用 `dmt_Board.copyBoard`/`dmt_Pcb.copyPcb`，复制后改名并重新核对板框/层/网络，不要直接当新板交付。
- **对齐/等距**：没有专用对齐 API。用 `getAll`/`getAllPinsByPrimitiveId` 取坐标，按目标间距算好每个 ID 的 x/y，一次 `preview` 提交；等距阵列不要靠肉眼，写入后回读每个坐标并算差值。
- **丝印**：0.64 白名单没有 `pcb_PrimitiveString`；器件位号/极性主要由封装自带，板名/版本/警告语需要扩展命令或用户在 EDA 手动加。不要用铜层文字冒充丝印，也不要把丝印压到焊盘/开窗上。
- **测试点/ fiducial**：游离焊盘用 `pcb_PrimitivePad.create`（签名先用 `eda_api_list` 查），测试点要挂对应网络、按探针间距放置，阻焊开窗按工艺；fiducial 按贴片机要求做铜/开窗/周围禁布区。不要把测试点直接挂在细线上而不加焊盘。

## 走线、过孔与飞线

### 看飞线

```
eda.pcb_Document.getRatlines({limit:50})   // {items,hasMore,total}
eda.pcb_Net.getAllNetsName()
eda.pcb_Net.getAllPrimitivesByNet(net)
eda.pcb_Net.getNetLength(net)
```

`items` 为空、`hasMore:false`、`total` 为 0 才算布通。0.64 的 `board-routing` 还会检查覆铜填充；飞线为 0 但覆铜未重建，仍不算完成。

### 画线

```
eda.pcb_PrimitiveLine.create(net, layer, startX, startY, endX, endY, lineWidth, primitiveLock)
```

- `net` 用 `pcb_Net.getAllNetsName()` 里已有的名字；不要传空网做信号线。`layer` 用 1/2/15/16 等**启用**的信号层；`lineWidth` 用 mil，缺省按当前层默认线宽。
- 端点必须落在焊盘中心、已有线段端点或过孔中心；坐标不要四舍五入到栅格，除非确认吸附后仍与引脚重合。
- 45° 线直接给对角端点（dx=dy）；不要用多段近似圆弧。需要圆弧用 `pcb_PrimitiveArc.create(net,layer,x1,y1,x2,y2,arcAngle,lineWidth,interactiveMode,lock)`，`0<|arcAngle|<360`，不能整圆。
- 走线与已有图元相交会被 EDA 原生分割，一次 create 可能变成多段；不要用「段数」做几何校验，回到端点/网络/DRC。
- 板框层 11 只能用 `pcb_PrimitivePolyline`，不能用 Line。

### 换层与过孔

```
eda.pcb_PrimitiveVia.create(net, x, y, holeDiameter, diameter, viaType?, designRuleBlindViaName?, solderMaskExpansion?, primitiveLock?)
```

- 0.64 的 `via` 动作按**通孔**创建（`viaType=0`，只传 net/x/y/hole/diameter）。盲埋孔要传设计规则名并依赖叠层，当前流程没有覆盖；没有对应设计规则时不要硬传 viaType/盲孔名。
- 约束：`holeDiameter>0`、`diameter>holeDiameter`、过孔外径完整落在板框内；参数非法会抛 `SYS_ApiError(INVALID_PARAM)`，不会留半成品。
- 换层顺序：层 1 线段 → 过孔中心 → 层 2 线段，两条线段的端点都必须落在孔中心；否则同网也留飞线。
- 过孔不要放在器件本体、禁布区、板边；电源/地过孔按电流和回流成组放置，不要单孔扛大电流。

### 走线顺序与块间连接

1. 先布受位置约束的局部回路：电源输入、去耦、晶振、复位、调试。
2. 再布电源/地回流和时钟/高速；差分对按规则成对走，等长组按 `getNetLength` 核对。
3. 最后布普通 GPIO。
4. 每批写完跑 `pcb_Drc.check(true,false,false)`，有错先定位对象再改；不要用「补一根线」掩盖短路。

同一块板上的「功能块之间」没有特殊 API：原理图已经用网络标号把块连好，PCB 上的飞线就是块间连接；按网络从源焊盘走到目标焊盘即可，不需要也不能在 PCB 上画「块间总线」。跨块走线尽量短、少换层；必须跨分割/开槽时，在附近加回流过孔或改道。

跨页/跨块的电气连接在原理图侧做：`sch_PrimitiveComponent.createNetPort('IN'|'OUT'|'BI', net, x, y, rotation, mirror)` 建端口，`createNetFlag('Power'|'Ground'|'AnalogGround'|'ProtectGround', net, ...)` 建电源/地标识；总线用 `sch_PrimitiveBus`，网络标签用 `sch_PrimitiveAttribute` 的 `createNetLabel`（签名先用 `eda_api_list` 查）。端口方向只表达语义，不改变电气；同一网络名全图必须一致。

### 板与板之间

- 两块独立 PCB 是不同文档，**不能在它们之间画一条铜线**。要连接就用排针/排母、板对板连接器、FPC/FFC、邮票孔/半孔或飞线；在各自板上把网络引到连接器焊盘，再在原理图里把连接器针脚定义成同一网络。
- 拼板（panel）是另一个文档，V 割/邮票孔属于制造结构；拼板内的单板仍是独立网络，不要用跨板铜皮短接。
- 需要「板间等长/差分」时，先确认连接器和线缆的引脚定义，再在每块板内按同一规则做长度/阻抗控制；不要假设另一块板的叠层相同。

## 覆铜、填充与禁布

```
eda.pcb_MathPolygon.createPolygon(['R', x, y, w, h, 0, 0])          // 矩形
eda.pcb_MathPolygon.createPolygon([left,bottom,'L',right,bottom,right,top,left,top,left,bottom])
eda.pcb_PrimitivePour.create(net, layer, polygon, 'solid', false, name, priority, lineWidth, lock)
eda.pcb_PrimitivePour.rebuildCopperRegions([id])                    // 或实例 rebuildCopperRegion()
eda.pcb_PrimitivePoured.getAll()                                    // 读 fills
```

- `net` 不能为空；用 GND/电源等已有网络。`layer` 用铜层；`name` 同一区域重试沿用同名；`priority`/`lineWidth` 回读以画布实际值为准。
- `fills` 必须大于 0 才算铺上铜；只有边框不算。重建后检查焊盘连接、孤岛、回流、净距；异形区不要用矩形近似。
- 禁布/约束区用 `pcb_PrimitiveRegion.create(layer, polygon, ruleType, name, lineWidth, lock)`：`ruleType` 例 `[2]` 禁元件、`[5]` 禁布线（具体枚举以 `eda_api_list`/当前版本为准）。布线前先读 `getAll`，不要穿过禁布区。
- 实心铜/填充用 `pcb_PrimitiveFill`；区域规则可用 `pcb_Drc.getRegionRules/overwriteRegionRules`，改规则前先读并让用户确认。
- 覆铜优先级、热焊盘连接、间距由规则配置决定；不要为了「铺满」把净距改小。

## 设计规则

先读，后改，改完回读：

```
eda.pcb_Drc.getCurrentRuleConfiguration()   // {name, config}
eda.pcb_Drc.getNetRules()                   // 网络类/网络条目；规则字段是“规则名”
eda.pcb_Drc.getNetByNetRules()
eda.pcb_Drc.getRegionRules()
eda.pcb_Drc.check(true,false,false)         // 布尔门禁
eda.pcb_Drc.check(true,false,true)          // 分组明细
eda.pcb_Drc.checkDetailed()                 // 扁平明细；INCOMPLETE_RESULT 不能当通过
eda.pcb_Drc.getDrcResult()                  // 最近一次，不重跑
```

- `getNetRules` 的元素分 `type:'netClass'`（含 `sub` 成员）和 `type:'net'`；类条目和每个 `sub` 各存一套规则字段。要改类规则，两边都要写，否则增删成员时会被同步覆盖。
- 规则字段值是**规则配置里的规则名**，`null` 未设置，`default` 用默认；写不存在的规则名也会成功但留下悬空引用。写前用 `getCurrentRuleConfiguration().config` 核对规则名。
- `overwriteNetRules` / `overwriteNetByNetRules` / `overwriteRegionRules` 会**整体覆盖**当前板规则，有数据丢失风险。先读全量、备份、只改目标字段、写回后逐项回读；没有用户确认不要做。
- 常用对象：`createNetClass(name,nets,color)`、`addNetToNetClass`、`createDifferentialPair(name,pos,neg)`、`createEqualLengthNetGroup(name,nets,color)`、`createPadPairGroup(name,pairs)`；焊盘对写法 `['R1:1','R1:2']` 或游离焊盘 ID。
- 线宽/净空/过孔实际值在规则配置里，单位以配置为准（通常 mil）；不要凭经验填。板厂能力见 `routing.md`。
- 实时 DRC 用 `getRealTimeDrcStatus`/`startRealTimeDrc`/`stopRealTimeDrc`；最终交付仍要显式 `check`。

## 制造输出

0.64 连接器**没有制造文件导出命令**，`eda_call` 返回的 `File` 无法跨 WebSocket 序列化。不要在交付里承诺已经导出 Gerber/BOM/坐标文件；需要时让用户在 EDA 界面导出，或由集成人新增扩展命令。

集成人可用的底层接口：

```
pcb_ManufactureData.getGerberFile(fileName?, colorSilkscreen?, unit?, digitalFormat?, other?, layers?, objects?)
pcb_ManufactureData.getBomFile(fileName?, 'xlsx'|'csv', template?, filters?, statistics?, property?, columns?)
pcb_ManufactureData.getPickAndPlaceFile(fileName?, 'xlsx'|'csv', unit?)
pcb_ManufactureData.getNetlistFile(fileName?, netlistType?)
pcb_ManufactureData.getPdfFile(fileName?, outputMethod?, contentConfig?, watermark?, graphPageConfig?)
pcb_ManufactureData.getDxfFile(fileName?, layers?, objects?)
pcb_ManufactureData.getIpcD356AFile(fileName?)
pcb_ManufactureData.getIpc2581CFile(fileName?, fileType?, unit?, oemNumber?)
pcb_ManufactureData.getOpenDatabaseDoublePlusFile(fileName?, unit?, otherData?, layers?, objects?)
pcb_ManufactureData.get3DFile(fileName?, 'step'|'obj', elements?, modelMode?, autoGenerateModels?)
```

导出后必须重开实际文件核对：板框唯一闭合、孔位/焊盘同心、阻焊开窗、丝印不压焊盘、BOM 位号/数量/面别、坐标文件原点/旋转/不贴件。设计验收、生产文件复核、样板通电验证分开记录；下单由用户决定。

## 回读、失败与权限

- 每次写入后回读：ID、net、layer、起止坐标、线宽、孔径/外径、fills、DRC。`modify` 的返回值不是最终态，重新 `get`。
- 写入超时或结果不明：先用 `eda_scene` 回读原文档；连接器会记 `readback`，回读前不接受下一次写入。不要靠重试猜。
- 批量操作可以用 `pcb_Document.beginCommandGroup(name)` / `commitCommandGroup(groupId)` / `rollbackCommandGroup(groupId)`（v4.1.93+）；失败时回滚整组，避免半成品。连接器对每个 `eda_call` 仍会做快照，组内操作要一次规划好。
- 保存：`pcb_Document.save()` 返回 true 只代表保存链路没报错，不等于磁盘已更新；对落盘敏感时用 `sys_FileSystem` 读源文件/时间戳核对。
- 权限：层数/叠层/铜厚、换面、批量规则覆盖、清空走线、删除成片走线/覆铜、生产文件导出，都要用户明确同意；固定/锁定件、未授权位号、未 preview 的布局不能动。
- 0.64 限制：`pcb_` 写入要求已 preview+apply 过布局；`preview/apply` 不支持换面；盲埋孔、丝印文字、制造文件导出未开放。遇到这些，报告版本和缺失能力，不要用 `eda_call` 绕过。

## 参考

- [嘉立创 EDA 专业版 API 参考](https://prodocs.lceda.cn/cn/api/reference/pro-api.html)
- [easyeda/easyeda-api-skill（官方 API 示例与签名）](https://github.com/easyeda/easyeda-api-skill)

