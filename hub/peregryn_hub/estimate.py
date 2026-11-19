"""Measured position: grid search over RSSI (brief section 10 hub rules).

Grid ±600 m around the site centre at 10 m. Per cell, P = mean(rssi_i + 25·log10(d_i)),
cost = Σ(rssi_i − (P − 25·log10 d_i))²; estimate = min-cost cell;
radius = sqrt(cells with cost ≤ min + 6·9 × 100 m² / π), clamped 15–500 m.
"""
from __future__ import annotations

import math

import numpy as np

from .geo import LocalFrame

HALF_M = 600.0
STEP_M = 10.0
COST_SLACK = 6 * 9
MIN_R, MAX_R = 15.0, 500.0
MIN_NODES = 3


class Estimator:
    def __init__(self, frame: LocalFrame, nodes_en: dict[str, tuple[float, float]]):
        self.frame = frame
        xs = np.arange(-HALF_M, HALF_M + STEP_M / 2, STEP_M)
        e, n = np.meshgrid(xs, xs)
        self.e = e.ravel()
        self.n = n.ravel()
        self.loss = {
            nid: 25.0 * np.log10(np.maximum(np.hypot(self.e - ne, self.n - nn), 1.0))
            for nid, (ne, nn) in nodes_en.items()
        }

    def estimate(self, rssi: dict[str, float]) -> tuple[dict, float] | None:
        if len(rssi) < MIN_NODES:
            return None
        ids = sorted(rssi)
        r = np.array([rssi[i] for i in ids], dtype=float)[:, None]
        loss = np.stack([self.loss[i] for i in ids])
        p = (r + loss).mean(axis=0)
        cost = ((r - (p - loss)) ** 2).sum(axis=0)
        k = int(np.argmin(cost))
        cells = int((cost <= cost[k] + COST_SLACK).sum())
        radius = min(MAX_R, max(MIN_R, math.sqrt(cells * STEP_M * STEP_M / math.pi)))
        return self.frame.to_ll(float(self.e[k]), float(self.n[k])), radius
