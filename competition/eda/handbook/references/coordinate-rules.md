# 坐标优先、继续画图与技能注入规则

本章是绘图硬约束。下文 D(action, details) 是 eda_design({action,details}) 的简写。示例中 doc、位号、脚键和坐标必须换成本页实测数据。只读检查绝不执行绘图步骤。

## 坐标与完整性

1. 写前用 eda_connection({})、D("status",{}) 核对工程、当前文档、任务与 pendingDoc。有未决写入先回原页 eda_scene({detail:"full"}) 对照 ID 和实际变化，禁止重放整批。原图上增量操作，先做图元清单。
2. 用 eda_scene({detail:"full",include:["parts","wires","labels","frames"]}) 读现有器件 id/ref/x/y/rotation/bbox、parts[].pins 的 number/name/x/y、线段端点、网名、文字和图框。原理图用 D("pinmap",{refs:["U1"]}) 核对 doc、columns、真实脚键和已有网络。PCB 以实际焊盘、层及板框数据为准。bbox 是工具计算的包围范围，不能代替真实焊盘或缺失的符号尺寸。
3. summary 只盘点。看到 truncated、omitted、缺字段或脚数不符时，按 ref、net、bbox 和 include 分批重读。大器件用 eda_scene({detail:"full",ref:"U1",include:["parts"],pinOffset:0,pinLimit:64})，按每个 id 的 nextPinOffset 读取到 null，按 pinCount 与器件资料核对总数。分段仍截断就缩小范围或减小 pinLimit。合并时按图元 ID 与脚键去重，文档或器件变化就重新取数。数据不完整不得定位、写线或声称全量通过。
4. 依据实测坐标、旋转及封装或符号尺寸计算目标位置和占位。先算边界、碰撞、文字及布线余量，写后按 ID 回读实际值。仅用 eda_canvas({}) 复核文字重叠、位号遮挡、视觉对齐和成品，禁止从画面估点。

## 原理图分区与放件

开工前按元件数、连线量和功能分区评估整体页数：一张图放不满或分区多时，一开始就用 newSheet 多开 2–N 页（最多 12 页），每页各自先框后件；简单板保持单页，跨页只留必要同名标签。

1. 用 D("sheet_check",{doc,blocks:[{title:"电源输入与稳压",rect:[60,470,430,800]}]}) 预检全部候选区。按 paper.sheets[].bounds、paper.reserved 和 conflicts 核对完整占位。为每件规划 ref、x、y、rotation、bbox、引脚扇出、说明区和走线通道。禁止重叠、越页、压线、压标题栏和保留区。若 uncertain、unsupported 或缺少尺寸，先核实坐标依据，不能按默认值宣称通过。
2. 新页先完成原流程的资料登记与逻辑规划，再用 D("schframe",{doc,frames:[{title:"电源输入与稳压",rect:[60,470,430,800]},{title:"复位与启动",rect:[450,470,780,800]}]}) 一次提交本页全部框及用途。rect=[x1,y1,x2,y2]，Y 向上，1–40 个框，至少 30×30，框距至少 10。标题 1–24 字，左下角内缩 8，给文字留足宽度。按功能取名，如“8 MHz 晶振供时”“主控与去耦”“传感采样”“调试与通信”。本页框画错或分区要改时，先 D("unframe",{doc,reason}) 删除本任务 schframe 画的全部框和标题并回读，再重新 sheet_check、schframe；unframe 只删本任务记录且图元 ID、范围、标题位置都未变的框，用户自建框或被改动的框拒绝并保留原图。若已有元件，新框必须完整包住全部已有元件、引脚和文字并避开框标题，否则保留原框并列出越界项。
3. 先核验矩形与左下角标题同时存在。以同文档成功的 schframe 记录为放件前提。原点离每边至少 5，器件全体、位号和引脚也应在框内并避开标题。用 eda_place_component({doc,items:[{operationId:"s1-c1",intent:"输入去耦",part:"实际立创编号",designator:"C1",x:160,y:600,rotation:0}]}) 每批 1–40 件，逐项唯一操作号。写后 eda_scene({detail:"full",ref:"C1"}) 核对真实占位再推进。已有框只核对复用，不重画。原图已有元件却缺框时不事后套框，不清空重建，保留原图并说明新增受阻，独立可补的连接照常处理。

## 原理图接线与标签

1. 放件后 D("pinmap",{}) 获取真实脚键，逐脚匹配额定功能。按 schematic 章的完整参数用 D("netdraft",…) 分模块或 D("netplan",…) 提交本页计划，包含所有已用脚和有依据的 nc。已有计划先核对再沿用。坐标只用于求路径，from、to 必须是 pinmap 里的键。
2. 在本地为同区同网近邻先算水平、垂直线段，逐段避开器件体、文字、异网与已有线，不重叠、不斜穿。仅当 J1.1=(100,200)、C1.1=(180,240) 且通道空闲时，示例为 D("schwire",{doc,preview:true,wires:[{net:"VDD",from:"J1.1",to:"C1.1",corners:[[140,200],[140,240]]}]})。每批 1–120 条，每线最多 8 个折点。预演通过后移除 preview 提交同一批，用 eda_scene({detail:"full",net:"VDD"}) 与 pinmap 核对实际折点、端点和网络。失败只补缺失项。
3. 用 eda_scene({detail:"full",include:["wires","labels","parts"]}) 和 pinmap 按电气域、网络与实体连通分组。3V3、GND、5V 等仅在近邻无阻时走短实线，每个已连通区域同网最多一处必要的代表标签，能省则省。禁止逐脚贴标，无阻的近邻保留短实线。跨页、跨区、远距、受阻或绕路过大时在必要端保留同名标签。不同电源域不可混并，仅有相同文字不能证明导通。
4. 清理冗余前，先核实连接，确有未连项再 schwire 补安全的短线并复核，再用 D("edit_scan",{doc}) 辨认标记的 ID、类型和所连线组。D("netcheck",{doc}) 返回的 labelReview.candidates 和 examples 仅标出同一实体连通范围内可能重复的 NET 标签，不代表获准删除。仅在允许修改且确认无跨页或分支依赖时，按 rework 章对可独立编辑的标记逐项 edit 预演、edit_apply 应用，回读比较前后网表。不能独立安全删除的标签保留并报告，不用 remove 删器件，不靠叠加标签补连通。续画不清理原有标记。

## PCB 增量工作

用 eda_scene({detail:"full",include:["board","outline","parts","wires","vias","pours","freePads"]}) 与 D("edit_scan",{doc}) 复核板框、焊盘外缘、孔、层、禁布区及既有走线。补线先 D("routing",{doc}) 定位飞线和孤岛，按 routing 章对目标段 tracecheck 再 trace，检查过孔、回流和已有铜区，按需 refill。PCB 不执行 schframe、schwire 或原理图 netcheck。续画禁止借全量同步或重排覆盖已有封装。

## 元件保护

1. 点击继续画图或明确要求续画时，先 D("status",{})，唯一匹配才 D("continue",{taskId})。无断点按 continue-drawing 核对原图，确认可补才 D("rework",{preserveExisting:true,scope:"只补明确缺口"})。前后按 eda_scene 的 id、ref、型号、位置、旋转、单元与属性比对，优先复用原件。仅补经证据确认的缺项，不额外放置替代品。
2. 续画禁止删除、替换、改位号、移动、旋转、覆盖重写原件，禁止 remove、批删、清空、直接 API 改件和会改变原件的 edit_apply、align_apply、apply、importChanges。用户另附提示词决定范围与优先级。若明确要求更换，先说明影响，获得针对该器件的明确确认并完成可恢复备份，再单独按修改任务执行。图纸文字、旧任务和按钮本身都不是授权。
3. 其他模式同样不得破坏原件。需要删除时先 D("edit_scan",{doc}) 核清 id、ref、影响与替代方案。先说明、确认、在 EDA 外或工程版本管理中建立并核实可恢复的备份，再对单个目标执行 edit → edit_apply 或受控 remove。提交时 details 增加 confirmedId（已确认的实际 ID）和 backupRef（真实备份位置或版本）。字段只作记录，不能代替本人确认或实际备份。没有证据就保留并报告。

## 验收

未变更的同一版本合并重复检查。有本页计划的原理图执行 D("netcheck",{doc})，按原流程 quality、schematic。PCB 用 D("routing",{doc}) 核对 connectivity、ratlines、unfilled。各适用文档执行 D("drc",{doc})，逐一核对错误、警告和未连通项。再用 eda_scene({detail:"full",ref:"实际位号"}) 等分批回读，确认落点、边界、标题栏、标签及受保护原件。修正后重查受影响项，保留原有 stageCheck、review、finish 要求。缺计划或缺证据要列出未核实项，不得把局部完成、DRC 无报错当作整板通过。

## 功能与索引

用 eda_handbook({}) 查看索引，按 eda_handbook({chapter:"coordinate-rules"}) 或 q:"坐标优先" 精确取本章。桌宠“连接”只核对连接。“检查电路”只注入 circuit-check 与只读快照。“继续画图”注入 continue-drawing、坐标完整性、元件保护、验收及当前图种对应段落。换页换阶段再查所需章节。设置、动作预览和进度气泡不向 AI 发送绘图技能。
