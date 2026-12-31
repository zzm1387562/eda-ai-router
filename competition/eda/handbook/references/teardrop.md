# 泪滴铜填充
仅在 PCB 走线稳定且需要加泪滴时使用。公开接口创建独立同网实心铜填充，native 为 false。不会随焊盘和线段移动，不能当作编辑器的原生泪滴。用户要求原生对象时转用编辑器泪滴工具，不能擅自替代。
1. eda_design 选 teardrop，details 填 doc，可选 net、layer、count、offset。默认一批 16 个，最多 40 个。检查 items 中的线 ID、锚点、层、网络、轮廓和跳过原因。
2. 只处理圆焊盘或通孔中心接入的细线。跳过过短、受控、已填充、分支、锁定、间距不足或几何未知的接点。优先保留净距，不能通过缩小工艺限制硬加。
3. 范围和授权匹配后传同一 doc、previewId、apply:true、reason 提交该批。检查回读的 ids 与 count。nextOffset 非空则按原筛选条件续查。文档变化重做预览，回执不明先回读。已有覆铜先 refill，再查 routing、drc、Gerber 和钻孔。后续改线务必复核独立填充。
