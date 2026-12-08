"""优先级与硬约束判定。

这里是最容易被钻空子的地方：一个 agent 若被允许自己宣称"我必须走这条线"，
它一定会这么宣称，因为它要完成自己的任务而且不承担全局代价。

所以硬约束的入口只有一个 —— 命中白名单，代码判定。
声称硬约束但理由不在白名单里的网络会被降级，不留解释余地。
"""

from .model import Net, NetClass

# 能代码判定的"必须"，只有这些。新增条目必须同时给出可自动核验的判据。
HARD_RULES: dict[str, str] = {
    "diff_pair_equal_length": "差分对绕路会破坏等长约束，判据：长度偏差超阈值",
    "current_density_width": "大电流线宽只有一条通道过得去，判据：所需线宽大于备用通道容量",
    "controlled_impedance_layer": "阻抗控制线只能走指定层，判据：层叠表锁定",
    "matched_length_group": "时序组等长，判据：组内成员长度差超阈值",
}


def validate_hard_claim(net: Net) -> bool:
    """核验网络自称的硬约束。返回 True 表示声明有效。

    无效声明就地降级为 SIGNAL —— 不抛异常，不中断布线，
    但这条网络从此失去优先级上的特权。
    """
    if net.cls is not NetClass.HARD:
        return False
    if net.hard_reason in HARD_RULES:
        return True
    net.cls = NetClass.SIGNAL
    net.hard_reason = f"rejected:{net.hard_reason or 'empty'}"
    return False


def sort_nets(nets: list[Net]) -> list[Net]:
    """布线顺序：先按等级，再按罚分（被撕过的先布），同分按名字固定。

    名字兜底是为了结果可复现 —— 同样的输入必须给出同样的顺序，
    否则测试和每日报告里的数字每次都不一样，看不懂变化原因。
    """
    for net in nets:
        validate_hard_claim(net)
    return sorted(nets, key=lambda n: (int(n.cls), -n.penalty, n.name))
