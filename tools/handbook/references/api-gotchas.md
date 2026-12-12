# 自有连接器的操作与回读

先列当前 MCP 工具。查看 `eda_connection` 返回的 connector、extensionOnline、extensionVersion、acceptanceAvailable，再调用 `eda_design` 的 status。工具缺失、扩展未连接、目标文档错误、写入未验证是四种不同情况，报告能实际观察到的一项。Skill 注册表和编辑器版本号无法证明 MCP 工具或扩展是否存在。用户的本机私有 URL 与 Key 留在本机配置中。

## 设计任务的调用约定

阶段参数放在 `details` 里。例如 `{"action":"search","details":{"term":"STM32F103C8T6"}}`。示例型号应换成本次目标。查签名以实际工具描述、连接器白名单和运行版本为准。

| 动作 | 提交什么 | 成功后保留什么 |
|---|---|---|
| begin | mode（new/modify）、scope、missing、protectedScope、fixedRefs、confirmation、widthMm、heightMm、references（2–10）、reviews（1–10） | 用户真实确认的约束、任务 ID、绑定的工程 UUID。 |
| search → references | 实际搜索核心料号；阅读结果后提交 figures（kind 为 schematic 或 pcb，另含 url、figure、lesson）及 wiring（part、url、requirement）。图数与确认值相等。 | 具体页码/图号、适用点，各元件接线依据。wiring.part 用网表能匹配的位号、型号或编号。 |
| schematic | 新板先放置器件并连线，提交 findings。 | 原理图 UUID、网表回读、ERC 结果。同步到 PCB 后再核对位号、封装和引脚网络。 |
| outline → preview → apply | 新矩形板 outline 传 doc、xMm、yMm、widthMm、heightMm。已有板框先核对。preview 的 moves 使用当前封装 id、x、y、rotation。 | 布局确认页、固定件、回读坐标/角度。outline 的毫米与 moves 的 PCB 坐标要分别处理。 |
| review → finish | 每轮提交 checks 的 requirements、wiring、footprints、layout、routing 五个字段。finish 在修改后或证据变化后可能要求重新验证。 | 以返回的 receipt 记录 PCB UUID、outline、footprints、unrouted、drcIssues、reviews、required。 |

## 工程、建板与 PCB 创建

除非用户明确要求修改已有工程，所有新画板任务默认 mode=new，每个任务自主新建独立工程。当前打开的工程、历史工程和同名工程均不得作为新建目标。沿用同一任务时继续使用本任务已创建的工程。执行 begin → search → references，然后调用 eda_design，参数 {"action":"project","details":{"name":"STM32F103C8T6 最小系统板"}}。示例名称换成本次板名，省略时使用 begin.projectName 或任务范围。默认使用 Personal 团队，指定团队时传 details.team 的真实 UUID。连接器自动读取创建前列表、同名加后缀、创建独立工程、核实新增 UUID、打开并回读工程树。即使其他工程已打开也继续新建。空返回或超时仅用同一会话再次调用 project 回读，禁止重复 begin 或另建。确认返回的 project 与 status.task.project 一致，再进入原理图。只有用户明确要求修改时才使用 modify，先核对当前工程 UUID。

**工程里没有原理图页时**，先 `eda.dmt_Schematic.createSchematic`（无参或 `[名称]`，签名以 `eda_api_list` 为准）建一页并打开；返回空就 `eda.dmt_Schematic.getAllSchematicsInfo` 回读，恰好一页再打开。它也是写入路径，必须在 `search`/`references` 之后。没有原理图页时 `schematic` 无从核验。

**建板/PCB 只建一次。** 原理图核验通过后，先回读工程树，已有对应板/PCB 就复用；没有才用 `eda_call` 调 `eda.dmt_Board.createBoard`（无参或 `[schUuid]`）。若该 EDA 版本把 PCB 创建单独暴露，按 `eda_api_list` 的签名用 `eda.dmt_Pcb.createPcb`，调用后仍以工程树回读为准。连接器会回读工程树，要求恰好新增一块板/PCB：

- 恰好一块：继续，用 `eda.dmt_EditorControl.openDocument` 打开它的 PCB。
- 多块或关联冲突：把名称和 UUID 列给用户选，不要自己挑。
- 返回空或超时：先 `eda.dmt_Board.getAllBoardsInfo`、`eda.dmt_Pcb.getAllPcbsInfo` 回读，再决定；不要为了拿 ID 再建一个。

## 写锁与任务占用

`board-writer` 是一条本地记录，字段是 `{pid, owner}`。连接器用 `process.kill(pid, 0)` 判断持锁进程是否还活着；重启 MCP 服务只会换新 PID，不会清掉旧记录。旧 PID 被系统复用时，`kill(pid, 0)` 仍返回成功，锁就一直挂着。

识别：

- `eda_design status` 显示 `task: null`，但 `begin` 报「另一个平台正在处理此设计」。
- 报错里没有当前任务 ID；`eda_connection` 的扩展是在线的。

处理顺序：

1. 先确认这不是本会话自己的任务：换一个 MCP 会话调用 `status`，仍是 `task: null` 才按陈旧锁处理。
2. 找到持锁 PID 对应的进程，核对命令行确实是旧的 `eda-mcp.mjs` / `http-mcp.mjs` / `start-mcp.mjs` 连接器进程，而不是同名或复用了 PID 的其他程序。Windows 可在任务管理器「详细信息」看命令行，或让用户核对。
3. 征得用户同意后结束**这一个**旧连接器进程。旧进程退出后，下一次 `begin` 的 `claimWriter` 会用新 PID 覆盖记录，这就是连接器设计里的自动放行路径。
4. 如果 PID 被别的程序占用、或无法确认归属，不要杀；记录 PID、进程名和用户可见的现象，按后端能力清单里的 `lock-status` / `lock-release` 处理。

不要修改 `parts.sqlite`，不要删 `board-writer` 行，不要换写入通道。只读诊断不等于获得新的设计写权限。

## 参考资料校验失败

`references` 提交后连接器会逐个探测 URL：只接受公开 HTTPS，不能带账号密码、不能是 IP、端口只能是 443；9 秒超时；请求 `Range: bytes=0-4095`；返回类型必须是 `application/pdf`、`application/octet-stream`、`image/*` 或 `text/html`；最多跟 4 次重定向。它按 4 个一批 `Promise.all`，**任何一个失败整批中止**。

所以失败时不要原样重试同一批。按下面换：

- 优先厂商官网的 PDF 直链或产品页；ST、TI 的 datasheet/application note 通常返回 206 或 200，类型正确。
- 避免 GitHub blob 页、短链、需要登录的页面、带非 443 端口的地址；这些在部分网络会 502 或跳转。
- 一次失败先把这批拆成两半再提，定位是哪一条；换掉失败的那条 URL，保留能过的。
- 图数必须等于 `begin.references`，且原理图和 PCB 两类都要有；`figure`、`lesson` 不能空，URL+图号不能重复。
- `wiring` 必须覆盖网表里每个器件的位号、型号或立创编号之一，否则 `schematic` 会逐件报缺。

资料原文要打开看，记录图号/页码和实际采用的接法；搜索摘要不能当接线依据。缺资料就停，不虚构。

## 布局草案与直接应用

`preview` 只校验并返回草案（doc、baseline、parts、moves），不生成页面、不写审批状态；`apply` 直接逐个修改封装并回读坐标/角度。0.64 已没有虚拟面板，也没有 `pending/approved` 状态。

- 提交 moves 后核对返回的 doc/baseline/parts/moves；固定件、中心重合、焊盘/外形干涉和旧走线影响自己检查。
- `apply` 前画布不能变；`anchors` 与 baseline 不符会要求重新 `preview`。
- `apply` 只改 x/y/rotation，不支持换面；需要翻面时让用户在 EDA 手动处理。
- `apply` 后旧走线不会跟随；按网络清理/重走，跑 DRC 和飞线。
- 失败时可能留下 `readback`；先用 `eda_scene` 回读，再决定重试或重新 `preview`。不要重复 apply 同一份已应用的草案。

## 原理图图形与网络标号

- `sch_PrimitiveRectangle` / `sch_PrimitiveText` 是图形对象，不参与 ERC；`schematic` 的 `verify` 只看网表、ERC 和接线覆盖，不会检查框是否齐全。框、模块名和自检表必须自己逐条回报。
- 先用 `eda_api_list` 查这两个类的签名、坐标单位和参数顺序；不同 EDA 版本可能不同。创建后用 `eda_scene` 或 `sch_Primitive.findPrimitives` 回读图元和位置。
- 跨块连接用全局网络标号，不要用长导线跨模块；标号拼写和大小写必须与网表一致，否则 ERC 会把它们当成两个网。
- 矩形选图形/注释类，不要用元件类；框线宽 0.15 mm，文字 1.27/1.5 mm 加粗，框间至少 2.54 mm。框的正下方居中写模块名，全图一种语言。
- 任何 `eda.sch_` 写入都会让 `job.sch` 失效并把任务退回 schematic 阶段；框、文字、连线都要在提交 `schematic` 前完成，提交后再改图要重新核验。
- 用户只要求原理图时，`schematic` 核验通过就停，不进入 PCB；任务包含 PCB 才继续。

## 工具白名单与只读

`eda_call` 只接受 `eda.` 开头的路径。方法名先用 `eda_api_list` 查：不带 `cls` 列全部类，带 `cls` 列该类方法。白名单按小写匹配，但调用时保留实际大小写；不确定就查，不要猜。

只读方法（方法名以 get/is/list/search/check 开头）可直接调。写方法会被阶段机拦截：

- 未握手：`eda_design` 的非 status/search、`eda_call` 的写路径都会被拒。
- 未 `begin`：除只读和工程/文档操作外，一律要求先建任务。
- 未登记 `references`：所有写入被拒。
- 未核验原理图：PCB 写入被拒（modify 任务除外）。
- 未确认布局：`pcb_` 写入被拒（`pcb_Document.importChanges` 例外）。
- 固定件/锁定件：原理图移动、PCB 移动、删除都会被拒。
- 明确禁止：`eda.sch_PrimitiveComponent.delete`、`eda.pcb_PrimitiveComponent.modify/delete`、`sys_FileManager.setDocumentSource`、`pcb_Document.importAutoLayoutJsonFile`、`pcb_Primitive.delete`、`pcb_Net.setNetlist`。这些要经 remove/preview 流程。

写入超时或结果不明时，先用 `eda_scene` 回读原文档；连接器会记住 `readback`，回读前不接受下一次写入。不要靠重试猜结果。

## 从历史故障获得的诊断方法

- **建了两块板或重复开窗**：先列工程树，核对工程 UUID、板名、其关联 PCB UUID 以及当前页签。建板可能同时生成原理图和 PCB。创建超时或返回空时先等待工程树刷新、回读原请求；禁止凭板名猜测新建成功，也不要为获得 ID 再新建一个。修改时若多块板均匹配，请用户选择。
- **放置错位或连线创建失败**：核对当前文档、层枚举、方法签名、端点是否重合、坐标类型和单位。PCB 的 1 mil = 0.0254 mm；原理图坐标需查该方法的单位。只有该方法确实要求量化时才吸附网格，并确认量化后端点仍与引脚重合。焊盘尺寸取封装图或实测几何，缺数据就报告缺项。
- **板框回读顶点起点不同**：几何比对应允许同一闭合边序循环移位或反向，另查层 11、闭合性、边序、尺寸、位置及自交。仅比较顶点集合会漏掉交叉边。如果接口拒收而回读已存在图元，记录 ID 和坐标并停止重复创建；不得自行宣布验收通过。
- **同步返回 true 但 PCB 为空**：先查目标板、符号的转 PCB 属性、封装库引用和引脚到焊盘映射，再读原理图与 PCB 两边的位号和网络。处理原因后重新同步。手工复制封装、给焊盘强行改网等动作不作为掩盖同步失败的手段。
- **任务占用或写入超时**：通过 status 检查任务和 next；通过 eda_scene 回读原文档。让原会话完成或在用户明确取消任务时走 cancel。已有写锁时不修改本地数据库、不切换到其他写入通道。只读诊断不等于获得新的设计写权限。
- **覆铜、丝印或飞线信息不全**：用当前接口白名单确认功能，检查实际填充铜、文字图元、已启用的飞线计算和飞线分页状态。接口不可用或分页不全时记录具体版本和缺失证据。某个历史版本调用失败不能证明整个产品不支持该功能。

同目录的旧脚本依赖官方 CLI，其中布局模板会替换板框，部分脚本还会删除走线或过孔。它们用于解释旧工程实验，不能直接作为本插件的执行步骤。嘉立创官方示例可用于查 API 签名、几何对象及回读语义，实际写入继续经当前连接器的阶段检查。[嘉立创 EDA 专业版 API 参考](https://prodocs.lceda.cn/cn/api/reference/pro-api.html) · [官方器件放置、引脚与板框示例](https://prodocs.easyeda.com/cn/api/guide/cli.html)
