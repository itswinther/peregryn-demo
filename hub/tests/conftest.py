"""Fake clock and helpers: every test drives the hub's simulator deterministically."""
from __future__ import annotations

from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from peregryn_hub.app import create_app
from peregryn_hub.hub import Hub

START = datetime(2026, 11, 19, 12, 2, 0, tzinfo=timezone.utc).timestamp()  # 14.02.00 EET
TICK = 0.1


class FakeClock:
    def __init__(self, t: float = START):
        self.t = t

    def __call__(self) -> float:
        return self.t


class Sim:
    """A hub on a fake clock; `run(seconds)` advances it tick by tick like the live loop does."""

    def __init__(self, **hub_kwargs):
        self.clock = FakeClock()
        self.hub = Hub(clock=self.clock, **hub_kwargs)

    def run(self, seconds: float, until=None) -> float:
        """Advance; if `until(state)` is given, stop as soon as it is true. Returns seconds elapsed."""
        start = self.clock.t
        for _ in range(int(round(seconds / TICK))):
            self.clock.t += TICK
            self.hub.advance(self.clock.t)
            if until is not None and until(self.hub.operator_state()):
                break
        return self.clock.t - start

    def state(self) -> dict:
        return self.hub.operator_state()

    def incident(self, inc_id: str) -> dict:
        return next(i for i in self.state()["incidents"] if i["id"] == inc_id)


@pytest.fixture
def sim() -> Sim:
    return Sim()


@pytest.fixture
def client_sim():
    s = Sim()
    client = TestClient(create_app(s.hub, run_loop=False))
    return s, client


def all_keys(obj) -> set[str]:
    out: set[str] = set()
    if isinstance(obj, dict):
        for k, v in obj.items():
            out.add(k)
            out |= all_keys(v)
    elif isinstance(obj, list):
        for v in obj:
            out |= all_keys(v)
    return out
