from router import Grid, Net, NetClass, Pin, Scheduler, sort_nets, validate_hard_claim
from router.cost import total_cost
from router.priority import HARD_RULES


def make_net(name, cls, width=1, reason="", a=(0, 0), b=(5, 5)):
    return Net(
        name=name,
        pins=[Pin("a", a[0], a[1]), Pin("b", b[0], b[1])],
        cls=cls,
        width=width,
        hard_reason=reason,
    )


def test_whitelist_rules_are_not_empty():
    assert HARD_RULES


def test_hard_claim_outside_whitelist_is_rejected():
    net = make_net("X", NetClass.HARD, reason="我就是要走这条")
    assert validate_hard_claim(net) is False
    assert net.cls is NetClass.SIGNAL
    assert net.hard_reason == "rejected:我就是要走这条"


def test_empty_hard_claim_is_rejected():
    net = make_net("X", NetClass.HARD, reason="")
    assert validate_hard_claim(net) is False
    assert net.hard_reason == "rejected:empty"


def test_hard_claim_inside_whitelist_is_accepted():
    net = make_net("X", NetClass.HARD, reason="diff_pair_equal_length")
    assert validate_hard_claim(net) is True
    assert net.cls is NetClass.HARD


def test_non_hard_net_is_not_validated():
    net = make_net("X", NetClass.SIGNAL)
    assert validate_hard_claim(net) is False
    assert net.cls is NetClass.SIGNAL


def test_penalty_raises_weight_monotonically():
    net = make_net("X", NetClass.SIGNAL)
    base = net.weight
    net.penalty = 1
    once = net.weight
    net.penalty = 2
    twice = net.weight
    assert base < once < twice


def test_sort_order_is_class_then_penalty():
    low_a = make_net("A", NetClass.LOW)
    power = make_net("B", NetClass.POWER)
    low_c = make_net("C", NetClass.LOW)
    low_c.penalty = 1
    assert [n.name for n in sort_nets([low_a, power, low_c])] == ["B", "C", "A"]


def test_route_is_contiguous():
    grid = Grid(8, 8, capacity=4)
    net = make_net("A", NetClass.SIGNAL, a=(0, 0), b=(7, 7))
    Scheduler(grid, max_rounds=3).route([net])
    assert net.routed
    for p, q in zip(net.route, net.route[1:]):
        assert abs(p[0] - q[0]) + abs(p[1] - q[1]) == 1


def test_simple_board_routes_all_nets():
    grid = Grid(12, 12, capacity=3)
    nets = [
        make_net("A", NetClass.POWER, width=2, a=(1, 1), b=(10, 10)),
        make_net("B", NetClass.SIGNAL, a=(1, 10), b=(10, 1)),
    ]
    result = Scheduler(grid, max_rounds=5).route(nets)
    assert all(n.routed for n in nets)
    assert result["final"]["unrouted"] == 0


def test_offboard_target_counts_as_unrouted():
    grid = Grid(4, 4, capacity=2)
    net = make_net("A", NetClass.SIGNAL, a=(0, 0), b=(99, 99))
    result = Scheduler(grid, max_rounds=2).route([net])
    assert result["final"]["unrouted"] == 1
    assert result["final"]["total"] >= 1000


def test_cost_is_zero_for_empty_board():
    grid = Grid(5, 5, capacity=2)
    snap = total_cost([], grid)
    assert snap["total"] == 0


def test_hard_net_outranks_low_net_on_same_channel():
    """一条硬约束线横穿板面，低优先级线只能绕。"""
    grid = Grid(10, 3, capacity=2)
    hard = make_net("D", NetClass.HARD, reason="matched_length_group", a=(0, 1), b=(9, 1))
    low = make_net("L", NetClass.LOW, a=(0, 0), b=(9, 2))
    result = Scheduler(grid, max_rounds=5).route([hard, low])
    assert result["final"]["unrouted"] == 0
    assert hard.route
    assert low.route
