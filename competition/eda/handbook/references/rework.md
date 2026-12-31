# 发现问题后主动换位置

首次摆放只是草案。放好一组、接完一个功能块、改完电源或接口、进入复查时，分别调用 eda_design 的 diagnose 和 edit_scan。看到引脚越框、网络标签堆叠、去耦距离超标、过孔被堵、晶振绕路或同一路径反复失败时，立刻重新选位置。先考虑移动外围阻容、成组平移功能块、旋转器件或给通道留白。不要等用户提醒。不可自行放宽最小线宽、铜距、回流和边距，禁止自动布线。

## 小步重排
以下均为 eda_design 请求。edit_scan 只读，返回当前页 doc、inventory、markers、suggestions、labelPairs 和 PCB 的 pours。位号和 id 均用回读值。原理图用原画布坐标，PCB 用 mil。除只读外沿用 begin、资料登记和工程写锁，固定件和锁定件均保护。

{"action":"edit_scan"}
{"action":"edit","details":{"doc":"本页UUID","reason":"右移两只电容，给回流过孔留空","changes":[{"op":"move","id":"图元1","ref":"C7","dx":40,"dy":0},{"op":"move","id":"图元2","ref":"C8","x":530,"y":810,"rotation":90}]}}
预演可随时重复。避开 problems，核对 touches，调整后重算。只需要局部编辑，无需先通过全板评分。pass 为真且符合任务就直接执行下面一步。
{"action":"edit_apply","details":{"doc":"本页UUID","token":"本次预演返回值"}}
移动后再用 edit_scan 看实际结果。undo_move 传 doc 可预演反向移动，再调用 edit_apply。仅适用于本会话最近一次 edit_apply 纯移动且文档未变，原位置仍需通过预检。不会自动恢复删除，不清空图纸。发生中断先 eda_scene 核实哪些图元已变化。

## 删除
非续画任务中，先鉴别误放、多放、空名标记和任务要求移除的元件。涉及原件时先说明影响，取得具体确认并核实备份。续画禁止此操作。先核实 ID、类型、坐标和受影响线路，不能借删除掩盖未连通、DRC 或摆放问题。删除原理图实际元件要更新接线计划和 BOM，然后同步 PCB。删除 PCB 元件先确认与原理图一致或确为残件。不要删任务要求保留的元件。
{"action":"edit","details":{"doc":"本页UUID","reason":"误建且无网络的电源标记","changes":[{"op":"delete","id":"图元ID","ref":""}]}}
核对预演中的 inventory 和 touches，使用同一 edit_apply。其他元件必须传准确位号。delete 只操作一个图元。原有 remove 仍要求预登记位号。删除器件时，edit_apply 或 remove 的 details 还须传 confirmedId 与 backupRef。标记清理先核对跨页和线组依赖。

## 复查
不要用一个引脚一根短线加标签的方式逃避排版。同块近距离信号优先移动到同一水平或垂直线上，再 schwire 画实线。远距、跨区、有穿件风险或需要大幅绕行时使用同名标签。查清原短线所属组和受影响端点后只清理废线，禁止重叠补画。原理图功能框必须完整包住所有引脚。逐个修复 suggestions，再 netcheck、quality、schematic。
PCB 移动后旧线不会自动重布。检查 touches。若旧线已经废弃，先用 trim 传 doc 和 touches.wires 中的单个 id，看清全部线段后再用 trim 传 doc、id、token、reason。仅限本次移动或删除直接影响的旧线，原理图按整个线组处理，分支仍有用途就保留。清掉确认废弃的局部走线，重复 preview 和 apply。已有正确的质量参数可传 moves 空数组复验。重新测量去耦焊盘距离、引脚到板边、插拔方向和回流通道。新板放不下就回到分区调整。
已建矩形覆铜不重复建。用 edit_scan 的 id、name、net、layer 以及 doc 调 refill，再查 routing 中的飞线与 drc。填充非空不能证明地线已全部连通。
drc 读取当前页面明细。错误、致命错误和未知等级全部阻断。逐项核实警告，同一页同一版本的警告才能在 drc 传 digest 和 reasons 数组逐条记录处理依据。警告数量及理由进入验收回执。未用脚须与 nc 和手册一致，绝不为了过关修改插件或把错误降级。


## 未决写入与过短线段

EDA 会丢弃近似零长度线段，工具会拒绝少于 0.5 mil 的 trace/tracecheck。被未决写入阻塞时，先 eda_scene 回读原页；过短线段无法被保留，会由回读自动判定未写入。已回读且确认请求线段不在板上时，可提交 eda_design {"action":"readback_resolve","details":{"doc":"原 PCB UUID","absent":true,"reason":"已用 eda_scene 核对原页与原请求端点，当前无该线段"}} 清除未决标记；此动作不计写入成功，之后必须 routing、drc 复核。不要用它重放原写入。


## 状态与回读补充（0.75.6）

- 布局已 apply 后，PCB 的 edit_apply/trim 会自动复核布局指标：pass 时返回 revalidated:true，可直接继续写线；不通过返回 issues，按报告调整或 preview/apply。单独的 revalidate 只重算指标不写图形。
- 未决线段：回读只要同网同层同宽线段完整覆盖请求线段（含被分段/合并），即判为 present（回执 ids、pieces）。确认确实不存在仍需 absent:true 和 reason，之后 routing、drc 复核。
- 报错中的数值、网名、位号和 ID 是核对依据；不要依赖“优先移动某器件”的猜测，按 tracecheck、edit_scan、connectivity 的实测结果决定。


## 恢复与浮点一致（0.75.8）

- 写锁在会话断开或进程退出时自动释放；残留锁 10 分钟无心跳视为过期，仍以 status.lock 为准。
- resume 时只有当前页正是原布局且场景坐标变化才撤销 layout；浮点微差不撤销，可直接继续 tracecheck/trace，不再强制 revalidate。
- preview/apply 坐标比较容差 0.002 mil、旋转 0.01°，布局锚点哈希量化到 0.001。


## 同一任务写锁交接（0.75.9）

- 断线/重新握手会生成新的会话 owner，但原任务仍在 task74 断点中。用该 taskId 显式 resume/continue 时，claimWriter 以 takeoverTask 匹配锁记录旧 taskId，允许同一任务接管并把锁 owner/pid 换成新会话，同时记录 board-writer-handoff。
- 旧会话此后调用 persist74 会因 owner 不匹配报“当前会话不持有写锁”，不能再覆盖任务；新会话可继续写线。
- 其他 taskId 或非任务恢复的 begin 仍按原规则被“另一个平台”拦截。旧版锁无 taskId 时等待过期或原会话正常退出释放。

## 按原方案修改（0.75.15，不调用开始画板流程）

用户说“按原方案改 / 改某处 / 改线宽 / 局部返工”时，不要走 begin、search、references、pinmap、netplan、outline 等开始画板流程，也不要求重新登记参考图或原理图积分。直接调用 eda_design {"action":"rework","details":{}}（可传 scope、fixedRefs、reviews，或 doc 指定文档）：插件在当前工程建立 mode=rework 的返工任务并接管写锁（若当前打开 PCB 则记录布局基线与板框尺寸），返回后 status.next 为 rework。之后按需读标签：rework、edit、routing、rules。典型调用：edit_scan→edit/edit_apply 移动或旋转、trim 清理、trace/tracecheck 重走线、via、pour/refill、drc、stageCheck；有 netRules 时线宽自动套用并在 review 校验。改完且需要交付时 review（五项 checks、proofs 可空对象）→ finish；不要新建工程或换名。已有任务未结束时先完成或 cancel。


续画优先遵守 continue-drawing 与 coordinate-rules。原有元件不得删改，不执行会覆盖或移动原件的同步、删除或重排。其他模式更换前须说明、确认和备份。

## 布局和丝印

- PCB 先排除叠件和同面丝印冲突。用 edit_scan 查看 placement、print、suggestions，按需 edit 预演、edit_apply 落位。返工后自动整理本次移动器件的未锁定文字，可在 edit 设置 autoSilk:false 关闭。用 silkSpread 调整未锁定的位号和文字，再用 pcbAudit 核查 silk.print.pairs、placement、天线及 routeStyle。锁定文字、固定线和图形冲突须调整布局或源封装。未知图形和无空位不能判合格。
- preview 根据封装库或实际边界、焊盘外缘和 bodies（局部坐标，mm）占位，缺少可信尺寸时补 bodies。同面 componentGapMil 默认 8，丝印之间 silkGapMil 默认 4，丝印对焊盘 silkClearanceMil 默认 6，均按制造要求复核。图形和本体包围盒较保守。自动避让仅限提交的器件，可设 autoSeparate:false。
- 局部正面无合适位置才考虑未接线的普通两脚贴片电阻、电容翻面。未指定 layer 时允许尝试，明确指定 moves 或 edit 的 layer 为 1 正面或 2 背面可固定目标面。单面装配设 allowBack:false，frontOnly 为限正面位号数组。其他贴片件仅经装配核实后列入 approvedBackRefs 并明确指定层。保留锁定件、固定件、接口、天线净空和通孔净距。写入前后复核，结果异常时停止并检查原页。
- 普通信号优先短直、少折弯、少换层少过孔，尽量绕开同面其他器件下方。绕行明显变长、影响回流、引脚逃逸或空间受限时可从下方通过。指定路径时可用 tracecheck 比较 routeStyle.measured 与 preferred，普通点对点线段确认后可用 trace 的 preferClean:true 再校验并采用建议。换层未连通时会提示 missingTransitions，先把同层候选 preferred 作为 segments 单独预检。调长、差分及指定途经点用 preservePath:true，保留必要接地、屏蔽、散热过孔。最后复核飞线和 DRC。
- 本地候选版与同包连接器配套，默认 HTTP 43255、中枢 43256、设置 43257，桌宠目录 pet-0762。



## 布线、覆铜和桌宠使用说明

整包中的扩展、连接器和桌宠应配套使用。保留旧版备份。未在真实 EDA 工程验证，首次使用请在工程副本预演。

- 原理图先核对 pinmap 和 netplan。eda_design 的 action 选 schwire，details 传 doc 和 complete:true，可先加 preview:true。按同网邻近引脚分批补线，保留已连部分和 NC。跨区尝试每组一个同名短线，frameLabels:false 可关闭。跨页按需补可见同名标签，再以 netcheck 核实。手工指定折点仍用 wires。
- PCB 确认布局后，在 netRules 的 details.nets 中按网登记工况。示例 {"MOTOR":{"currentA":3,"copperOz":1,"riseC":10,"minViaHoleMil":12}} 仅展示格式。内层可另填 innerCopperOz。限制压降时一并填 lengthMm、maxDropMv 和工作温度下的 resistivityOhmMm2M。回流网单独登记。线宽采用 IPC-2221 经验式估算并取工艺、规则和压降的较大值，超范围或过窄会拦截。额定电流未知时显示待核实。过孔载流、并联均流、铜厚公差、实际路径长度和温升需另核。
- tracecheck 传 doc、complete:true 可预览同网补线。trace 使用同样参数执行。可加 net 或 nets 数组限定范围。优先处理普通网络，同层直线、45° 和绕障，复用同网通孔，不自动新增信号换层孔。阻抗、差分、时钟等按约束指定路径。剩余飞线或阻挡按回执处理。完成后执行 routing、drc 和 stageCheck。普通 trace 可一次提交单网 1–200 段，内部整批预检。结果不明确先回读，禁止重放。
- pour 可加 stitch:true 在双面同网填充出现有效落点时联动补孔。单独处理覆铜后用 stitch，传 doc、net、hole、diameter，可 preview:true 只检查当前填充。执行时先重铺目标网，按实际填充和孔洞选择可接入主网的落点。每打一个孔重新填充并核查，count 仅是上限。请用 via 单独处理电源并联孔或屏蔽孔。未知形状、锁定或不可达时先核实。
- 桌宠在最后一个编辑器窗口消失约 1.5 秒或检测到新进程时重置会话。旧进度、动画、按钮结果和平台绑定失效。保留偏好设置、工程和写入断点。重开后重新连接平台。



## 前版改动（命令行和禁止覆铜区域）

- 先看完整包中的《官方命令行与 API 速查.md》。根据本机 4.1.100 静态帮助和线上手册区分版本。索引使用官方 @jlceda/pro-api-types 0.4.34，按关键字、类名和方法名检索。
- 在助手中，eda_handbook 传 {"chapter":"cli"} 查命令，传 {"chapter":"api","q":"PCB_PrimitiveRegion"} 查接口，传 {"chapter":"regions"} 查禁铺铜区。接口索引不扩大写入权限。
- eda_design 的 region 动作用于按 ID 查看和预览。涉及真实修改时核实工程、授权、预览、锁和用途。混合禁令只移除 7，单独的 [7] 可移除该区域，保留其他图元。变更后还要重铺并复核。本版本只做离线测试。
- 更新时请配套使用整包内的扩展、连接器与桌宠。默认 HTTP 43255、中枢 43256、设置 43257。
