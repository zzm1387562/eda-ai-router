# 放件校验和单件恢复

在原对话保留 workspaceId。一次只核对一个工程 UUID 和原图页。先用 eda_design 的 status 查 placementRecovery。若发生断线，先 eda_workspace status；只尝试校验原 CLI 会话、同包扩展和原工程，原窗口还在线、暂停、并发占用或身份不明确时不自动换窗。不能确定时按 parallel 手册显式 recover。不要换编号、反复建工程或重放写入。

## 快速调用

以下是 eda_design 参数，替换占位内容。所有平台使用同一组参数。

```json
{"workspaceId":"原工作区","action":"placementRecovery","details":{"op":"list"}}
{"workspaceId":"原工作区","action":"placementRecovery","details":{"op":"recheck","doc":"原图页UUID","operationId":"place-U1"}}
```

- placed 表示原操作已确认，禁止重放。failed 仅在确认没有发生写入时返回。此时才可按原意图、原参数和原编号重试。
- moved / rotated 表示可能手工修改。先对照器件、位号、镜像、子部件、锁定状态、引脚、电气方向与电路预期。角度来源冲突、极性未核实、已连接、缺失引脚或怀疑短路时保留异常，先人工复核。不要为了继续绘制接受错误状态。
- lost 仅表示暂时未找到。指定原页重新核对，原图元、位号均不存在且图纸稳定时才可能转入 deleted。用户明确要删除的元件不要自动补放。
- isolated 为 true 才能跳过该件，继续其他独立放件。需有独立位号、避让原位置及实测位置，保留分区、重叠与边界检查。批量结果逐项处理 failures 和 remaining，items 中已完成的绝不重发。未决事项清零后才可接线、同步和验收。没有回执、创建仍在执行、多图元或身份未知时保留全局保护。
- 用户明确同意后才能接受或补放。先把 recheck 改为 accept（只接受已核对的画布实测状态）或 replace（只补放已核实被删除的原器件），先不传 apply。逐项核对预览。第二次传原参数，附 apply 为 true、原 previewId 和具体 reason。任何变化都要重新预览。禁止直接删除残留图元、绕过项目锁和保留范围。
- 接受不写画布。补放生成新的关联操作编号，旧编号不能再用。锁定、固定、已有器件、引脚及网表信息不足、导线触碰或有接网时不开放自动恢复。必要时在原图手动纠正或撤销误删，再按原编号重新核对。最后重新检查 pinmap、netplan、极性、网络、短路和 DRC。

## 参数和证据

使用数值坐标，原理图一个单位为 10 mil，PCB 一个单位为 1 mil。原理图容差每轴 0.02 单位，角度容差 0.01°，只处理数值噪声。API 正角为逆时针，原理图文件旋转值需反向归一，PCB 同向。90° 与 270° 在同一来源仍是不同方向。不要自动翻转器件或仅凭位号认领。参照[嘉立创 CLI 坐标与单位](https://prodocs.lceda.cn/cn/api/guide/cli.html)和[按图元取引脚](https://prodocs.lceda.cn/cn/api/reference/pro-api.sch_primitivecomponent.getallpinsbyprimitiveid.html)。

eda_settings 的 safety 可只传需要更改的布尔项。rotationAuto 控制文件角度纠正，manualChanges 控制 status 扫描，isolation 控制单件隔离，autoRecheck 控制自动复核，acceptActual 与 replaceOne 开放预览确认，reconnect 控制原会话重连核对，logDetails 默认关闭，开启后 list 可看本任务最近 60 条恢复记录。
