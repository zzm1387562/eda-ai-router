# 补充字段与兼容说明
本版以短章的层用途、分批预算及受控网保护为准。专用设计按任务启用。
# PCB 操作和边界

先看当前版本 capabilities 和 eda_api_list，不猜方法。下文 design 动作均走 eda_design。数值片段仅说明字段，不直接写进项目。

## 从图到板

1. 原理图 drc、netcheck、quality、schematic 通过后，从工程树核对板、图、PCB 的关联和 UUID。复用已生成文档。仅缺失时走受控创建。已有板改版先读固定件清单、原板框和基线。同步用已开放的 eda.pcb_Document.importChanges，涉及固定件而被拒时逐项核对，不拆锁。导入返回后反查位号集合、封装库 ID、方向、引脚到焊盘的映射和两端网络。0 个封装、少件或丢网都不能进入布局。
2. PCB 图元坐标是 mil，1 mil = 0.0254 mm。原理图保留本页单位。先查轴向、原点和可用坐标。板框缺失才用 outline 传 doc、xMm、yMm、widthMm、heightMm。按 11 层实际闭合轮廓回算宽高和位置。现有异形、圆弧、槽与多轮廓不能用外包矩形取代。自动验收仅适用其可识别的矩形板框。
3. 查 eda.pcb_Layer.getAllLayers、场景 active 与目标厂叠层，三者分别确认层设置、已启用铜层及介质铜厚。不要根据固定序号猜内层作用。若新板必须调层，且当前白名单中的 eda.pcb_Layer.setTheNumberOfCopperLayers 要求已有布局，先以现有可用层做合法初摆和回流预案，preview、apply 后核对接口签名再按要求设置层数。此间不落线。重读图层，按最终叠层更新 process、returnPlan，重新 preview 和 apply。已有板不擅自删层。层数对了仍需核实参考平面和阻抗。
4. 多层规划示范为外层走线、相邻层连续参考、另一内层按电源分布。检查底层信号实际参考的铜是否连续。内层电源分割可能切断回流，必要时改走层或重新分配。当前受控矩形 pour 只支持外层 1 和 2。内层平面必须另外取得真实配置和连通证据，无法实现时保留缺口，不用空内层声称已布完。

## 摆放字段

读 style。quality 和 preview 使用同形 details。示例只展示字段，按实际板补全。
{"moves":[{"id":"真实图元ID","x":240,"y":340,"rotation":0}],"bodies":{"C1":[-0.8,-0.4,0.8,0.4]},"caps":{"C1":{"role":"decouple","target":"U1","pad":"1","pin":"9"}},"ports":{"J1":{"side":"left","mouth":[-3,0],"angle":180,"width":12,"basis":"连接器配合图"}}}
moves 是绝对 mil 与绝对角度。bodies 是零旋转时相对封装原点的实体矩形 [xmin,ymin,xmax,ymax]，单位 mm，底面先核实际镜像。逐件检查本体、焊盘外缘、拼板或工装净距和高度。器件中心在板内不代表焊盘都在内。接口允许外伸部分按图纸判断。
ports 的 mouth 与本体同基准，表示开口定位点。angle 为零旋转插拔外向角，右 0 上 90 左 180 下 270。width 为配套插头宽度 mm。side 取 left、right、top、bottom。垂直用 up 或 down 并写 height 和 basis。复核线壳、手指、工具和排线弯折。异名接口也登记。
caps 按真实同网焊盘分配，decouple、filter、bulk、signal 的插件初筛距离依次为 3、4、8、5 mm。不能改角色规避阈值。装不下先移普通件、转向、交换合法通道或重排模块。核实功能允许且不违反指定封装后再考虑替料。
另传 zones、returnPlan、clearanceMil、edgeMil，见 style。主方案放 moves，alternatives 可附最多四组完整 moves 数组，所有方案用相同约束。检查 ranking 与未建模的结构、噪声、回流。预览后画布变化就重算。检查无误直接 {"action":"apply","details":{}} 应用最近一次通过的预览，不传旧坐标。apply 只改坐标与旋转，不能完成换面。用 edit_scan 再看实际层、坐标、旋转、丝印与旧线。未确认换面时不得把镜像图当底层实物。

## 装配

以原厂封装图、推荐焊盘及目标装配厂要求检查 1 脚、极性、裸焊盘、孔径、阻焊桥、钢网、器件外伸和测试可达性。逐项对 BOM、坐标表、装配图的料号、位号、数量、面别、旋转和不装件。生成生产文件仅限已授权范围，检查钻孔、板框、铜、阻焊和丝印预览，不擅自下单。来源见 evidence 第 16 至 19 组。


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
