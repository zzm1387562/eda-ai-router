"""栅格通道模型。

把板面切成格子，每格有容量（同一截面能并排过的线宽总和）。
真实 PCB 是连续平面，栅格化会损失精度，但对"谁让谁"这个问题足够了 ——
拥塞的本质是容量有限，不是几何连续。
"""


class Grid:
    def __init__(self, width: int, height: int, capacity: int = 4) -> None:
        self.width = width
        self.height = height
        self.capacity = capacity
        self.usage = [[0] * height for _ in range(width)]
        self.owner = [[[] for _ in range(height)] for _ in range(width)]

    def inside(self, x: int, y: int) -> bool:
        return 0 <= x < self.width and 0 <= y < self.height

    def fits(self, x: int, y: int, width: int) -> bool:
        return self.usage[x][y] + width <= self.capacity

    def congestion(self, x: int, y: int) -> float:
        return self.usage[x][y] / self.capacity

    def total_overflow(self) -> int:
        """超出容量的格数 × 超出量。这是代价函数里的拥塞项来源。"""
        over = 0
        for x in range(self.width):
            for y in range(self.height):
                diff = self.usage[x][y] - self.capacity
                if diff > 0:
                    over += diff
        return over

    def occupy(self, path: list[tuple[int, int]], net_name: str, width: int) -> None:
        for x, y in path:
            self.usage[x][y] += width
            self.owner[x][y].append(net_name)

    def release(self, path: list[tuple[int, int]], net_name: str, width: int) -> None:
        for x, y in path:
            self.usage[x][y] = max(0, self.usage[x][y] - width)
            if net_name in self.owner[x][y]:
                self.owner[x][y].remove(net_name)

    def occupants(self, path: list[tuple[int, int]], exclude: str) -> set[str]:
        """路径上与其他网络共享的格子里，都占了哪些网络。"""
        found: set[str] = set()
        for x, y in path:
            for name in self.owner[x][y]:
                if name != exclude:
                    found.add(name)
        return found
