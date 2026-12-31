> 0.88.1 请先按 design762 核对载流、焊盘布局和四层实铜。整板外层覆地，内一参考地，内二主电源，按实际网络和回流要求调整。

> 布局前先看 engineering761，预留天线区域并核对背面与内层。布线前检查真实禁区，发现侵入先调整布局。

# 摆放
仅 PCB 使用。先 coach 取分组、接口和去耦候选。核实 unassigned 和真实引脚，按板框、安装孔、连接器、固定件、主控、电源回路、晶振和去耦的顺序确定位置。先把关键件放近，减少绕线。以旋转后的本体和焊盘外缘判定间距，禁止只比中心点。
- 传 bodies、caps、ports、zones、returnPlan、moves 给 preview，先做一组。支持自动避让，传 budgetMs 限制局部搜索。四层先核对回流层。
- 只在同面无法安全摆放时考虑普通贴片阻容翻面。固定、已有接线和指定安装面须保留。单面装配传 allowBack:false。
- 通过后 apply，并查丝印和位号。局部受阻先 edit_scan、edit、edit_apply，再复核。重复耗时查 fast-placement，具体字段与示例查 layout-detail。
