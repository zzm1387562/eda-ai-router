# 补充字段与兼容说明
本版以短章的层用途、分批预算及受控网保护为准。专用设计按任务启用。
# 手工布线和交付

只用受控动作，每次由执行者明确给出一条几何线段。禁止自动路由、自动寻路、导入布线路径和改源文件。参考 evidence 第 3 至 5、9 至 19 组。手册示例不提供通用板厂下限。

## 第一遍先规划

先读 PCB 场景、板框、启用层、焊盘外缘、过孔、覆铜和旧走线，再读 routing 的飞线。为每个网络列两端真实脚、分支顺序、过流与压降、允许层、参考面、最小线宽与间距、阻抗或时序依据。对照工艺、叠层和器件要求，按实际适用的严格条件选值。制造下限不等于可用的载流或阻抗线宽。先定可连续的回流和关键通道，再按瓶颈程度处理开关电流环、时钟、差分、敏感模拟、普通信号及剩余电源。必要时先预留宽电源干线。高阻节点远离高速与开关节点。

检查通道是否放得下。若两侧都是异网铜，中心距扣除两侧半宽得到净空。N 条同宽新线至少需要 N×线宽+(N+1)×净距，另计制造和转角限制。相邻并行线段中心距减两半宽才是边到边间隙。遇阻先回读实际焊盘，移开普通件、转向、对调候选位置、重划分区或按叠层调整换层点。不要把缩窄到制造极限当通用办法。重排用 rework。

高速差分先按叠层、板厂计算和器件要求确定截面，尽量让两线保持同层、相邻且回流连续。核对过孔、参考面变化、支路、连接器和收发器扇出的不连续处。延时预算看实际接口规范，不给所有差分信号套同一长度。RS-485 依总线端点与边沿定终端和偏置。其他总线另查。低速电源和信号也要逐段追踪回路，不能让地回流跨缝。

## 每段闭环

1. tracecheck 传 doc、net、layer、x1、y1、x2、y2、width、reason。坐标和宽度为 mil，层取 active 回读值。理由写起终点和回流依据。仅水平、垂直或 45°，保持至少一端接真实同网锚点。查原有线段正反向、部分共线、端点、不同网相交和铜到板边。无冲突才以相同字段 trace。回读坐标、宽、层、网络和 ID 后再画下一段。返回 reused 表示已有，不要重复画。
2. 换层用 via 传 doc、net、x、y、hole、diameter、reason。hole 为孔径，diameter 为焊盘外径，单边环宽为差值的一半。核孔壁、板厚、层连接、反焊盘和回流过渡。检查附近实际同网回流路径，不能按过孔数量验收。
3. 仅在需要并具备经核实的可写信号铜层矩形范围时用 pour，传 doc、net、layer、唯一 name、left、bottom、right、top、reason，均用实际坐标，满足 right>left 和 top>bottom。避让禁区，不能盖住天线禁铜区或边界。已有覆铜按 ID 用 refill。确认实际填充、孤岛、窄颈、热焊盘和地端过孔。新建边界不能证明已连通。
4. 完成一组就查 routing、drc，核对飞线分页、几何间距与连通性。已写不明先 eda_scene。不同网重叠立即停止该通道写入，定位两条 ID，保留正确线，仅以允许的 trim 等操作清理已核实残线。若无合规撤回路径，不叠画掩盖，先处理独立网络。

## 最后查漏

逐网比对实物焊盘与原理图。检查零飞线是否有计算依据、覆铜是否有效、规则是否覆盖目标网类、阻抗和热设计是否另行验证。逐条处置 DRC 警告，错误及未知等级不可放行。丝印查方向、位号、极性、可读性、焊盘与板边。按 engineering 做独立 review，记录五项 checks 和每个 decision 的 proofs。最后一次复查后如有改动，重新回读和复查。只有 finish 真回执才能作为插件验收完成依据，回执不等于实物通过测试。


## 缝合过孔与移动优先

覆铜被走线分割后，GND 等平面不要只靠重新填充。先看 routing/drc 中剩余连接错误，再用 {"action":"stitch","details":{"doc":"PCB UUID","net":"GND","count":6,"preview":true}} 让插件在顶底层同网覆铜交集内规划避让过孔；核对后去掉 preview 执行。工具只在网络已有顶/底覆铜时工作，已存在过孔会跳过，逐个写入后回读。执行后立即 refill，再 routing 与 drc。不得把信号网当平面网大量缝合。布线受堵时优先 edit_scan、edit、edit_apply 移动附近非固定无源件或接插件，重新 preview/apply 后重试；不要为清通道删除或剪已有信号线段。


## 连通性、铜皮簇（0.75.6）

- 几何连通分析：refill 的 board.connectivity、routing 的 connectivity、eda_design {"action":"connectivity"}、net-islands 命令会给出疑问网络（默认 GND 与多簇网络）的铜皮簇：id 形如 GND#1，main:true 为主簇（焊盘最多），含 padCount/pads/viaCount/vias/wireCount/pourIds/bbox。它是几何近似（铜皮按外框、焊盘按外形、走线按线宽），最终以 routing 和 DRC 为准。
- via 回执带 landing：{attached,top,bottom,cluster,main,padCount,clusters}。attached:false 表示落点没有任何同网铜皮/焊盘/走线（悬空过孔）；main:false 表示落在非主簇。先在主簇落孔，或按 connectivity 把孤岛接回主簇。
- 过孔与同网焊盘也不得重叠（不能 via-in-pad）；报错会给出需要离开焊盘边缘多少 mil。
- stitch-plan 返回的候选点带 top/bottom 簇与 main（只返回落点确有同网铜皮的候选），并附 islands 摘要；前置核对孤岛，优先把非主岛接回主簇。
- trace 端点会自动吸附到 0.8 mil 内同网焊盘中心/过孔/线端（回执 snapped 列出）；长线被 EDA 分段或合并时，只要回读覆盖请求线段即视为成功（回执 ids、merged），不再停在待核实。
- edit_apply（PCB 移动/删除器件）与 trim 成功回读后会自动重算布局指标，通过则直接保留布局确认，可继续 tracecheck、trace、via、refill，无需重新 preview/apply。手工改动后也可用 eda_design {"action":"revalidate","details":{"doc":"PCB UUID"}} 只重算指标，不写图形。


## 布线前置门与批量段（0.75.8）

- 前置门：先核对网表与封装，划出电源（5V/3V3/VDDA）、GND 平面和所有排针（J1/J2）的主干通道；先完成电源、地与接口主干，再补局部去耦和次要信号。先布局部信号容易把后续网络封死。
- tracecheck/trace 的 details 可用 segments 一次校验/写入同一 net 的最多 40 段，批内前段端点或线段可作后段锚点。先 tracecheck，通过后原样改 trace 提交，禁止重复。
- manual-segment 吸附半径 0.8 mil，轴向/45° 判定容差 1e-4，坐标会规范为严格水平/垂直/45°；同网重叠允许。报错会写明第几段和两端坐标差。
- 电容/元件间距不再是硬性约束（decouple ≤3mm 等上限已取消）；按实际布线、回流和装配需要自行决定元件位置。

## 走线长度与晶振优先（0.75.11）

- 走线尽量短直：优先直线/45° 最短路径，少绕行、少换层；能用同层短直完成的不绕远换层。评分新增 length（15 分）：按每网实际走线总长与焊盘曼哈顿最小生成树下界的比值计分，走线超过下界 1.45 倍会提示偏长网名、实际长度与下界；未布通网络会扣分。
- 晶振/时钟 优先：先布 OSC_IN/OSC_OUT、XTAL、CLK 等关键网络。晶振及负载电容贴近主控对应脚，射频/天线按模块参考布局最短同层走线，减少过孔和换层。新增 priority（15 分）：按关键网络长度效率、器件贴近度（直连下界超过约 10 mm 扣分）和过孔数计分；关键网络未布通或得分低会在 review 前提示并阻止高分通过。
- 顺序建议：先摆晶振及负载电容并锁定位置，先布这些关键网络与电源主干，再补普通信号。质量分不足 85 先按 quality 的 traceLength / criticalPriority 证据修复，不要把关键线留到最后。

## 线宽、电流与等长规则（0.75.15）

- 进入布线前调用 eda_design {"action":"netRules","details":{}} 自动为网表中每个网络分类并生成规则：class、widthMil、minWidthMil、priority；电源/地/晶振/射频/差分/时钟/模拟分别处理，可通过 nets 覆盖单个网络宽度。规则表与依据写入本任务并随回执返回；PCB 文档下会尽力创建 AI_ 前缀网络类、差分对与等长组（edaApplied 报告成功与跳过）。
- 默认依据：1oz 外层 10°C 温升按 IPC-2221 约 1A→12 mil，工程加余量：电源主干 32 mil（已登记 1.5 A 下限 36 mil，取热与压降较大值）、GND 优先铺铜（按回流验算）、普通信号 8 mil、控制 10 mil、晶振/OSC 10 mil（不要求等长，短直对称同层包地）、RF/ANT 50Ω 参考地（4 层 1.6mm/0.2mm 介质约 13.5–15 mil，双层板更宽，按板厂计算器）、USB 90Ω 差分 8/6 mil、以太网等 100Ω 差分 6.5/8 mil；对内等长差 ≤10 mil。以上是起点，必须按实际叠层、铜厚、载流、线距、板厂阻抗计算与实际温升修正。
- trace/tracecheck 未传 width 自动按规则 widthMil；width 低于 minWidthMil 直接拒绝并给建议；批内每段可单独覆盖宽度但不得低于下限。review/stageCheck 汇总欠宽与差分长度差违规；未通过不进入 finish。
- stageCheck 一次汇总：原理图为 quality-check + 当前页网表检查；PCB 为 board-routing + drc + netRules 违规。schwire 可传 verify:true 在末批自动做 quality 摘要；trace 支持 1–200 段/批并一次列出所有冲突段（整批不写入）。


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
