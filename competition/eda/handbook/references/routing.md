> 0.88.1 请先按 design762 核对载流、焊盘布局和四层实铜。整板外层覆地，内一参考地，内二主电源，按实际网络和回流要求调整。

> 布局前先看 engineering761，预留天线区域并核对背面与内层。布线前检查真实禁区，发现侵入先调整布局。

# PCB 走线主流程
1. 核实工艺与 netRules，逐网按电流、铜厚和温升确定线宽。无依据就列为待核实。差分、阻抗、时钟和等长网络按实际约束单独规划，禁止自动改线。四层先读 four-layer。
2. 普通网调用 eda_design，action 为 tracecheck 或 trace，details 传 doc、complete:true。优先短直、45°、少换层。收到 deferred 时只把剩余网名作为 nets 继续。直角查 routing45。连续无进展查 fast-placement。
3. pour 需真实 net、layer、唯一 name、矩形边界与 reason。已有覆铜用 refill。同网孤岛先 stitch 传 preview:true 核实跨层候选。实际填充必须覆盖孔环，不能以边框当铜面。
4. 走线稳定后，在授权范围内按 teardrop 预览并加泪滴，随后重铺。routing 核对飞线和分组，drc 核对错误与警告，pcbAudit 检查折角、摆放和丝印。具体线宽、等长和诊断字段再查 routing-detail。
