"""数据模型。刻意不含任何 EDA 依赖，坐标系是抽象栅格。"""

from dataclasses import dataclass, field
from enum import IntEnum


class NetClass(IntEnum):
    """网络电气等级，数值越小越先布、越不容易被撕。"""

    HARD = 0
    POWER = 1
    CLOCK = 2
    SIGNAL = 3
    LOW = 4


LABEL = {
    NetClass.HARD: "hard",
    NetClass.POWER: "power",
    NetClass.CLOCK: "clock",
    NetClass.SIGNAL: "signal",
    NetClass.LOW: "low",
}


@dataclass(frozen=True)
class Pin:
    name: str
    x: int
    y: int


@dataclass
class Net:
    name: str
    pins: list[Pin]
    cls: NetClass = NetClass.SIGNAL
    width: int = 1
    hard_reason: str = ""
    penalty: int = 0
    route: list[tuple[int, int]] = field(default_factory=list)

    @property
    def weight(self) -> float:
        """权重越高越不让。罚分让被撕过的网络变硬，这是收敛的关键。

        权重只加不减。局中下调权重会让系统来回震荡，永远停不下来。
        """
        base = 100.0 / (int(self.cls) + 1)
        return base + 10.0 * self.penalty

    @property
    def routed(self) -> bool:
        return bool(self.route)

    def reset(self) -> None:
        self.route = []
