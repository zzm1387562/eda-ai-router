"""代价函数。

一个数决定"继续迭代还是停"。所以每一项的量纲和权重必须事先定死，
不能中途调整 —— 中途改权重，前后两轮的数就不可比，收敛判据失效。
"""

from .grid import Grid

VIA_PENALTY = 2
UNROUTED_PENALTY = 1000


def wire_length(path: list[tuple[int, int]]) -> int:
    """4 邻接栅格上每步算 1。这就是"线长"的抽象单位。"""
    return max(0, len(path) - 1)


def total_cost(nets, grid: Grid) -> dict[str, int]:
    length = 0
    unrouted = 0
    for net in nets:
        if net.routed:
            length += wire_length(net.route)
        else:
            unrouted += 1

    overflow = grid.total_overflow()

    # 单层原型，暂不产生过孔。留这个字段是为了接 PCB 时不用改接口。
    vias = 0

    return {
        "length": length,
        "vias": vias,
        "overflow": overflow,
        "unrouted": unrouted,
        "total": (
            length
            + vias * VIA_PENALTY
            + overflow ** 2
            + unrouted * UNROUTED_PENALTY
        ),
    }
