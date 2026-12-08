"""协商式布线调度器。

一轮的流程固定：
  按优先级排队 → 逐条布线 → 撞上别人的地盘就比权重 →
  权重低的让路，让不了就撕线并记罚分 → 重排下一轮。

三个防死循环的设计：
  1. 罚分只加不减，被撕过的网络下一轮更难被撕
  2. 轮数硬上限，到顶就交结果，不追求最优
  3. 代价连续两轮不降即终止 —— 不降说明在震荡，再跑也没用
"""

import heapq
from typing import Iterable

from .cost import total_cost
from .grid import Grid
from .model import Net
from .priority import sort_nets

_DIRS = ((1, 0), (-1, 0), (0, 1), (0, -1))
_INF = float("inf")

# 走一个已满的格，额外付出的代价。足够大才能让寻路优先绕行，
# 但不能大到让寻路彻底放弃 —— 放弃就变成"布不通"，而布不通的惩罚更重。
OVERFLOW_STEP = 8.0


def find_path(
    grid: Grid,
    start: tuple[int, int],
    goal: tuple[int, int],
    width: int,
    allow_overflow: bool = False,
) -> list[tuple[int, int]] | None:
    """Dijkstra。

    默认严格模式：占满的格子视为墙。真实布线不会允许两条线重叠，
    只会报 DRC 错误，所以这里也不允许 —— 绕不过去才算真冲突，
    才会走到撕线那一步。

    allow_overflow=True 是退路：实在无路可走时穿过满格并付出高代价，
    结果是记一笔拥塞而不是直接判死。
    """
    if not grid.inside(*start) or not grid.inside(*goal):
        return None
    if start == goal:
        return [start]

    best = {start: 0.0}
    prev: dict[tuple[int, int], tuple[int, int]] = {}
    heap: list[tuple[float, tuple[int, int]]] = [(0.0, start)]

    while heap:
        cost, cur = heapq.heappop(heap)
        if cur == goal:
            break
        if cost > best.get(cur, _INF):
            continue
        cx, cy = cur
        for dx, dy in _DIRS:
            nxt = (cx + dx, cy + dy)
            if not grid.inside(*nxt):
                continue
            step = 1.0
            if not grid.fits(nxt[0], nxt[1], width):
                if not allow_overflow:
                    continue
                step += OVERFLOW_STEP
            cand = cost + step
            if cand < best.get(nxt, _INF):
                best[nxt] = cand
                prev[nxt] = cur
                heapq.heappush(heap, (cand, nxt))

    if goal not in best:
        return None

    path = [goal]
    while path[-1] != start:
        path.append(prev[path[-1]])
    path.reverse()
    return path


class Scheduler:
    def __init__(self, grid: Grid, max_rounds: int = 5) -> None:
        self.grid = grid
        self.max_rounds = max_rounds
        self.by_name: dict[str, Net] = {}
        self.ripped: dict[str, int] = {}

    def _connect(self, net: Net) -> list[tuple[int, int]] | None:
        """按引脚顺序逐段连通。真实版这里该用 MST，原型版先顺序连。

        两段式寻路：先要求完全不碰别人，做不到才允许穿过满格。
        """
        anchor = (net.pins[0].x, net.pins[0].y)
        route: list[tuple[int, int]] = []
        for pin in net.pins[1:]:
            goal = (pin.x, pin.y)
            seg = find_path(self.grid, anchor, goal, net.width)
            if seg is None:
                seg = find_path(self.grid, anchor, goal, net.width, allow_overflow=True)
            if seg is None:
                return None
            route.extend(seg if not route else seg[1:])
            anchor = goal
        return route

    def _overflowing(self, path: list[tuple[int, int]], width: int) -> bool:
        return any(not self.grid.fits(x, y, width) for x, y in path)

    def _victims(self, path: list[tuple[int, int]], net: Net) -> list[Net]:
        """路径上挡路的、权重比自己低的网络。只撕这些，撕不动就不撕。"""
        names = self.grid.occupants(path, exclude=net.name)
        out: list[Net] = []
        for name in names:
            other = self.by_name.get(name)
            if other is None or not other.route:
                continue
            if other.weight < net.weight:
                out.append(other)
        out.sort(key=lambda n: n.weight)
        return out

    def route(self, nets: Iterable[Net]) -> dict:
        order = sort_nets(list(nets))
        self.by_name = {n.name: n for n in order}
        self.ripped = {n.name: 0 for n in order}

        history: list[dict] = []
        prev_total: int | None = None
        stalled = 0
        stop_reason = "max_rounds"

        for rnd in range(1, self.max_rounds + 1):
            deferred: list[Net] = []

            for net in order:
                if net.route:
                    self.grid.release(net.route, net.name, net.width)
                    net.reset()

                path = self._connect(net)
                if path is None:
                    deferred.append(net)
                    continue

                if self._overflowing(path, net.width):
                    victims = self._victims(path, net)
                    if victims:
                        for victim in victims:
                            self.grid.release(victim.route, victim.name, victim.width)
                            victim.reset()
                            victim.penalty += 1
                            self.ripped[victim.name] = self.ripped.get(victim.name, 0) + 1
                            if victim not in deferred:
                                deferred.append(victim)

                self.grid.occupy(path, net.name, net.width)
                net.route = path

            snapshot = total_cost(order, self.grid)
            snapshot["round"] = rnd
            snapshot["deferred"] = len([n for n in deferred if not n.routed])
            history.append(snapshot)

            if prev_total is not None and snapshot["total"] >= prev_total:
                stalled += 1
                if stalled >= 2:
                    stop_reason = "stalled"
                    break
            else:
                stalled = 0
            prev_total = snapshot["total"]

            if all(n.routed for n in order):
                stop_reason = "routed"
                break

            order = sort_nets(order)

        return {
            "rounds": len(history),
            "stop_reason": stop_reason,
            "history": history,
            "ripped": dict(self.ripped),
            "final": history[-1] if history else {},
        }
