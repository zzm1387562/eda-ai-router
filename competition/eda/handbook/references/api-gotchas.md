# 0.88.1 本机服务与任务恢复

桌宠是绑定嘉立创 EDA 主窗口的本机常驻服务：运行任一安装入口或桌面“打开桌宠.cmd”后会写入当前用户启动项 AI-Router-Hub.vbs、AI-Router-Watch.vbs 并登记每分钟计划任务 AI-Router-Pet-Watch。登录时隐藏启动 RouterPet.exe --service；每分钟计划任务动作改为隐藏的 wscript.exe watch-pet.vbs，避免 node 控制台窗口闪屏；看门狗检查 pet-0762/alive 心跳（超过 7 秒视为失效）与中枢端口，发现缺失就补拉桌宠或 start-mcp.mjs --pet-hub，不再批量结束健康桌宠。EDA 打开即自动显示并绑定窗口，最小化随窗口隐藏，关闭 EDA 只隐藏待命、重开自动恢复。日志在 pet-0762/service.log 与 watch.log；删除上述启动项和计划任务可停用自启，不会删除工程或用户数据。

扩展与连接器使用同包版本。扩展前端与设置页的端口候选由 `bridge/ports76.mjs` 同一组常量校验（发布前检查），禁止只改中枢不改扩展。保留原 MCP 回执和 EDA 调用方式。启动时只检查本机回环上的指定候选，服务身份与本包匹配才会复用，端口冲突时自动选备用并记住上次有效端口。不会终止占用端口的其他程序。每类按以下顺序优先选择，已选择的端口优先复用。

| 服务 | 默认 | 备用 |
|---|---|---|
| WebSocket 中枢 | 43256 | 43266、43276、43286 |
| 库存和设置 | 43257 | 43267、43277、43287 |
| HTTP MCP | 43255 | 43265、43275、43285 |

用 eda_connection 的 services 核对上次成功的端口、时间、失败次数与下次恢复时间。recent 只表示近期核验结果。仍要核实实时 hub.attached、extensionOnline、matched。设置页以本次实际 settingsUrl 为准。标准输入输出连接器不依赖 HTTP 或设置服务才能工作。自定义 HTTP 客户端若遇会话 404，按协议重开会话。端口变动后外部固定 URL 客户端需使用本版连接地址，WorkBuddy 旧 HTTP 配置可用本版安装程序重新登记。正常 stdio 用户无需复制地址。

地址文件为 %LOCALAPPDATA%\eda-ai-router\local\0.88.1\连接地址.txt，包含私有凭据，不得发送或放在截图里。日志在 %LOCALAPPDATA%\eda-ai-router\logs\0.88.1，按进程轮转。不分享未经检查的原始日志。主连接器运行时约每六秒巡检，持续失败会退避。托管 HTTP 会巡检中枢与设置。全部宿主进程关闭后无系统级常驻服务。

新画板/新设计默认省略 mode 或传 mode="new" 新建独立工程，不把 EDA 启动时空白/未命名工程当作既有工程；只有用户明确要求修改已有工程才用 mode="modify"，并在 begin 传 confirmedUuid=当前工程 UUID。只在开工前对确实不明确的插件或物件摆放位置可一次问清；缺型号/工程名/尺寸/参数全部自主确定，禁止猜测关键引脚或极性。用户明确指令（只读、暂停、按原方案改、指定器件/线宽/封装、保留项、禁改项）优先并严格执行，不得擅自扩大、缩小或更换方案；连续同工具 30 次、AB 交替 15 轮或 AAB 8 轮时，成功回执可附带 loopBreak。请求已经执行，不要重放。按 nextTool 和 nextArgs 只读核对，再继续任务。真实错误和批次未完成时按实际回执处理。开始画原理图或 PCB 后绝对不再向用户提问、请求确认或中途汇报；每个工具返回后立即发起下一次工具调用，禁止输出阶段文字、“稍后继续”或“继续”之类承诺，只有 finish 真实验收、真实阻塞或用户明确要求只读/暂停时才能停止。未调用工具不得声称完成或通过，不得伪造 proofs/decision/finish 或跳过门禁。同页分区框核实并规划好坐标后，用 eda_place_component 的 items 一次提交 1–40 颗，可跨同页多个已核验分区。回执已逐颗核实，无需每颗前后重复读取 eda_scene。按需用 pinmap、netplan 核对，再用 eda_design schwire 传 doc、complete:true 批量短接近邻，远距或受阻改同名短线。指定路径才用 wires，最后 netcheck。批量放件同时核对目标页、操作 ID、位号、料号和坐标。首次失败后返回已确认项、失败项与未执行项。遇到 unknown 或 conflict 时保留断点和原操作 ID，先核对原页，禁止重复放件。

任务恢复先 eda_design status：checkpoints 列出每个 taskId 的 project、最近已核实写入、未决文档和状态；recovery 给出锁状态与建议动作。多个候选必须核对工程 UUID、任务目标和未决写入后显式传 taskId 调 continue 或 resume，禁止按 savedAt 最新直接认领。活跃写锁未释放时保留现场，不要清锁、取消任务或换工程。cancel 会清除对应断点，不能用来重连。

扩展按运行实例和连接尝试分配独立 ID。旧版不会占用本版的默认候选。应用心跳超时后主动核实，传输层仍在线时保留恢复时间，未恢复前拒绝转发。每个中枢仅一个 EDA 实例执行请求，其他实例等待。日志的 active 标记区分主连接和旁路探测。无需停掉旧服务。升级时结束旧客户端的任务会话，保存并打开原工程，核实 UUID 后用 continue，不要取消任务。

文档快照按语义内容规范化，忽略协作元数据、ticket 历史和行顺序；内容变化仍会使 schwire/edit/preview 校验失效。

受控放件会等待 EDA 异步填完位号、坐标和属性后再回读；模板名称（如 `={Manufacturer Part}`）按位号、坐标、图元 ID 与库器件 UUID 核对，历史未决放件在 status/continue 自动回读对账。受控放件会拒绝与已有器件占位框重叠的位置。EDA 会丢弃近似零长度线段：少于 0.5 mil 的 trace/tracecheck 直接拒绝；旧断点中的过短未决线段由 eda_scene 判定未写入。确认请求线段已不在板上时可用 readback_resolve（doc、absent:true、reason）清除未决标记，之后必须 routing、drc 复核，不得重放写入。

画板设置新增“板层数”（2/4/6/8 层），作为新板 begin 与 process decision 省略 layers 时的默认值。edit_apply/trim 会自动复核布局并可继续写线；revalidate 只重算指标不写图形。eda_scene 可用 detail=summary、include、layer、net、ref、bbox 过滤，diff:true 附加与上次 diff 快照的差异。routing/refill/via/stitch/connectivity 返回铜皮簇与落点信息；trace 端点自动吸附 0.8 mil 内的同网中心。

## 走线框约束与文字避让

- 原理图 `schwire`（单条与 wires 批量）与 `resolve` 会校验整条路径必须位于同一分区框内缩 4 单位的范围；越界会报出框矩形与具体折点，按提示改 `corners`；跨框直接改用同名网络标签短线（`from` + `direction` + `length`）。
- `eda_place_component` 成功后自动调用 `spreadLabels70` 调整该器件 Designator/Name 文字，PCB `apply` 后自动整理整板丝印；也可显式调用 `eda_design action=silkSpread`（可带 refs 数组）整理整页/选中位号。剩余重叠仍有 `overlapPairs` 与硬错误提示。

常规核对用 eda_scene({detail:"summary"}) 读取计数和器件简表。需要坐标时用 full 配合 include、ref 或 bbox，截断时缩小范围重读。 批量放件同时核对目标页、操作 ID、位号、料号和坐标。首次失败后返回已确认项、失败项与未执行项。遇到 unknown 或 conflict 时保留断点和原操作 ID，先核对原页，禁止重复放件。

## 前版改动（命令行和禁止覆铜区域）

- 先看完整包中的《官方命令行与 API 速查.md》。根据本机 4.1.100 静态帮助和线上手册区分版本。索引使用官方 @jlceda/pro-api-types 0.4.34，按关键字、类名和方法名检索。
- 在助手中，eda_handbook 传 {"chapter":"cli"} 查命令，传 {"chapter":"api","q":"PCB_PrimitiveRegion"} 查接口，传 {"chapter":"regions"} 查禁铺铜区。接口索引不扩大写入权限。
- eda_design 的 region 动作用于按 ID 查看和预览。涉及真实修改时核实工程、授权、预览、锁和用途。混合禁令只移除 7，单独的 [7] 可移除该区域，保留其他图元。变更后还要重铺并复核。本版本只做离线测试。
- 更新时请配套使用整包内的扩展、连接器与桌宠。默认 HTTP 43255、中枢 43256、设置 43257。


