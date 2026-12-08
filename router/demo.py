"""在内存里跑一块测试板，看调度器给出什么数。

    python -m router.demo
"""

from .grid import Grid
from .model import Net, NetClass, Pin
from .scheduler import Scheduler


def build_case() -> tuple[Grid, list[Net]]:
    grid = Grid(width=40, height=24, capacity=3)

    nets = [
        Net(
            name="VCC",
            pins=[Pin("J1.1", 2, 2), Pin("U1.8", 36, 20)],
            cls=NetClass.POWER,
            width=2,
        ),
        Net(
            name="GND",
            pins=[Pin("J1.2", 2, 4), Pin("U1.4", 30, 21)],
            cls=NetClass.POWER,
            width=2,
        ),
        Net(
            name="CLK",
            pins=[Pin("Y1.1", 4, 20), Pin("U1.5", 34, 4)],
            cls=NetClass.CLOCK,
            width=1,
        ),
        Net(
            name="USB_DM",
            pins=[Pin("J2.2", 3, 12), Pin("U1.3", 35, 12)],
            cls=NetClass.HARD,
            hard_reason="diff_pair_equal_length",
            width=1,
        ),
        Net(
            name="USB_DP",
            pins=[Pin("J2.3", 3, 13), Pin("U1.2", 35, 13)],
            cls=NetClass.HARD,
            hard_reason="diff_pair_equal_length",
            width=1,
        ),
        Net(
            name="RST",
            pins=[Pin("SW1.1", 10, 2), Pin("U1.1", 28, 20)],
            cls=NetClass.SIGNAL,
            width=1,
        ),
        Net(
            name="LED1",
            pins=[Pin("R1.2", 12, 22), Pin("D1.1", 26, 22)],
            cls=NetClass.LOW,
            width=1,
        ),
        # 这一条会去claim硬约束，但理由不在白名单里，应该被降级。
        Net(
            name="WISHFUL",
            pins=[Pin("U1.7", 20, 3), Pin("C9.1", 20, 21)],
            cls=NetClass.HARD,
            hard_reason="我就是要走这条",
            width=1,
        ),
    ]
    return grid, nets


def render(grid: Grid, nets: list[Net]) -> str:
    canvas = [["." for _ in range(grid.height)] for _ in range(grid.width)]
    for net in nets:
        if not net.routed:
            continue
        mark = net.name[0]
        for x, y in net.route:
            canvas[x][y] = mark
    rows = []
    for y in range(grid.height):
        rows.append("".join(canvas[x][y] for x in range(grid.width)))
    return "\n".join(rows)


def main() -> None:
    grid, nets = build_case()
    scheduler = Scheduler(grid, max_rounds=5)
    result = scheduler.route(nets)

    print("板面 40x24，通道容量 3，网络数", len(nets))
    print()
    for snap in result["history"]:
        print(
            f"第 {snap['round']} 轮  总长 {snap['length']:>4}  "
            f"拥塞 {snap['overflow']:>2}  未布通 {snap['unrouted']:>2}  "
            f"代价 {snap['total']:>6}"
        )
    print()
    print("终止原因:", result["stop_reason"])
    print("撕线次数:", {k: v for k, v in result["ripped"].items() if v})
    print()
    print("被降级的硬约束声明:")
    for net in nets:
        if net.hard_reason.startswith("rejected:"):
            print(f"  {net.name}  -> {net.cls.name}  理由 {net.hard_reason}")
    print()
    print(render(grid, nets))


if __name__ == "__main__":
    main()
