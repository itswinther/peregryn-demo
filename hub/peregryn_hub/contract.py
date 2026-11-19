"""Pydantic mirror of web/src/contract.ts (the TypeScript file is the source of truth).

Python attribute names are snake_case; JSON uses the contract's camelCase names (alias generator).
Always serialise with `dump()` (by_alias=True).
"""
from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_serializer
from pydantic.alias_generators import to_camel

Severity = Literal["red", "amber"]
IncidentState = Literal["new", "accepted", "guard_dispatched", "guard_answered", "closed"]
CheckCode = Literal["POS", "PHYS", "RSSI", "MULTI", "BURST", "OPDIST"]
CloseReason = Literal["harmless", "unfounded", "left", "police"]
GuardAnswer = Literal["sees", "cannot_see"]
TimelineKind = Literal[
    "received", "escalated", "accepted", "dispatched", "guard_answer", "police", "export",
    "lost_contact", "closed", "note",
]

CHECK_ORDER: list[str] = ["POS", "PHYS", "RSSI", "MULTI", "BURST", "OPDIST"]
POLICE_CRITERIA = [
    "Inside a prohibited area",
    "Near a critical site",
    "Flying dangerously",
    "Possible reconnaissance",
    "Drone has fallen",
]
CLOSE_REASON_LABEL = {
    "harmless": "Harmless or authorised flight",
    "unfounded": "Unfounded: no drone",
    "left": "Drone left the area",
    "police": "Handled: police notified",
}
GUARD_ANSWER_TEXT = {"sees": "I can see it", "cannot_see": "Can't see it"}
GUARD_ID = "G1"

ACCEPT_TARGET_S = {"red": 30, "amber": 90}
STALE_AFTER_S = 10
LOST_AFTER_S = 60
NODE_NO_DATA_AFTER_S = 15
BOARD_STATUS_STALE_S = 10
GUARD_STALE_AFTER_S = 120

# Keys that must never appear in a GuardState payload (A8, ban list).
GUARD_FORBIDDEN_KEYS = {"operatorId", "uasId", "pilot", "op_lat", "op_lon", "selfId"}


class M(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    def dump(self) -> dict:
        return self.model_dump(by_alias=True, mode="json")


class LatLon(M):
    lat: float
    lon: float


class Boards(M):
    wifi: Optional[str] = None
    ble: Optional[str] = None

    @model_serializer(mode="wrap")
    def _drop_none(self, handler):
        return {k: v for k, v in handler(self).items() if v is not None}


class Node(M):
    id: str
    name: str
    position: LatLon
    simulated: bool
    receiving: bool
    last_packet_at: Optional[str]
    packets5min: int = Field(alias="packets5min")
    radios: str
    boards: Optional[Boards] = None  # real node only (optional key)
    board_status_at: Optional[str] = None  # + added; real node only

    @model_serializer(mode="wrap")
    def _drop_optional(self, handler):
        d = handler(self)
        if self.simulated:
            d.pop("boards", None)
            d.pop("boardStatusAt", None)
        return d


class Check(M):
    code: CheckCode
    failed: bool
    sentence: str
    rule: str


class TrackPoint(M):
    t: str
    position: LatLon


class Claimed(M):
    position: Optional[LatLon]
    accuracy_m: Optional[float]
    height_m: Optional[float]
    height_ref: Optional[Literal["takeoff", "ground"]]
    speed_ms: Optional[float]
    heading_deg: Optional[float]
    status: Optional[Literal["ground", "airborne", "emergency"]]
    track: list[TrackPoint]


class HeardBy(M):
    node: str
    rssi_dbm: float


class Measured(M):
    position: LatLon
    radius_m: float
    heard_by: list[HeardBy]


class TimelineEntry(M):
    t: str
    text: str
    kind: TimelineKind
    answer: Optional[GuardAnswer] = None

    @model_serializer(mode="wrap")
    def _drop_answer(self, handler):
        d = handler(self)
        if d.get("answer") is None:
            d.pop("answer", None)
        return d


class GuardInfo(M):
    dispatched_at: Optional[str]
    answer: Optional[GuardAnswer]
    answered_at: Optional[str]


class PoliceRecord(M):
    notified_at: str
    criteria: list[str]


class Incident(M):
    id: str
    uas_id: str
    id_type: Optional[str]
    ua_type: Optional[str]
    operator_id: Optional[str]
    self_id: Optional[str]
    severity: Severity
    level: Literal["confirmed", "possible"]
    level_reason: str
    state: IncidentState
    escalated: bool
    received_at: str
    accepted_at: Optional[str]
    last_heard_at: str
    in_zone: bool
    distance_to_site_m: Optional[float]
    gap_m: Optional[float]
    headline: str
    claimed: Claimed
    measured: Optional[Measured]
    checks: list[Check]
    guard: GuardInfo
    close_reason: Optional[CloseReason]
    timeline: list[TimelineEntry]
    first_heard_at: str
    closed_at: Optional[str]
    close_note: Optional[str]
    assessment: str
    heard_by: list[HeardBy]
    claimed_distance_to_site_m: Optional[float]
    measured_distance_to_site_m: Optional[float]
    police: Optional[PoliceRecord]
    # + added (findings report 1, F4): who accepted; null until accepted
    accepted_by: Optional[Literal["operator", "demo_seed"]]


class SiteInfo(M):
    name: str
    address: str
    centre: LatLon
    polygon: list[LatLon]
    zone_radius_m: float


class DemoInfo(M):
    stopped_nodes: list[str]


class OperatorState(M):
    now: str
    site: SiteInfo
    nodes: list[Node]
    incidents: list[Incident]
    headline: str
    source: Literal["live+sim", "sim", "replay"]
    scenario: Literal[0, 1, 2, 3]
    data_age_s: float
    demo: DemoInfo


class GuardAlert(M):
    alert_id: str
    severity: Severity
    sent_at: str
    location_phrase: str
    approx: LatLon
    radius_m: float
    state: Literal["active", "answered", "closed"]
    answer: Optional[GuardAnswer]
    updated_at: str
    answered_at: Optional[str]
    closed_at: Optional[str]


class GuardSite(M):
    name: str
    polygon: list[LatLon]


class GuardState(M):
    connected: Literal[True] = True
    site: GuardSite
    alert: Optional[GuardAlert]
    now: str


class Etrs(M):
    n: int  # integer metres
    e: int


class Pilot(M):
    position: Optional[LatLon]
    altitude_m: Optional[float]
    location_type: Optional[Literal["takeoff", "live", "fixed"]]
    etrs_tm35fin: Optional[Etrs] = Field(alias="etrsTm35fin")


class Sample(M):
    t: str
    claimed: Optional[LatLon]
    measured: Optional[LatLon]
    radius_m: Optional[float]
    gap_m: Optional[float]


class CerDraft(M):
    detected: str
    nature: str
    likely_cause: str
    due_by: str


class SensorRow(M):
    node: str
    name: str
    simulated: bool
    packets: int
    median_rssi_dbm: Optional[float]


class EvidenceSite(M):
    name: str
    address: str


class EvidencePackage(M):
    incident: Incident
    pilot: Pilot
    samples: list[Sample]
    exported_at: str
    exported_by: str
    cer_draft: CerDraft
    sensors: list[SensorRow]
    checks: list[Check]
    site: EvidenceSite


# ── requests ────────────────────────────────────────────────────────────────


class DispatchRequest(M):
    guard: str = GUARD_ID


class PoliceRequest(M):
    criteria: list[str]


class CloseRequest(M):
    reason: CloseReason
    note: Optional[str] = Field(default=None, max_length=200)


class GuardAnswerRequest(M):
    answer: GuardAnswer


class ScenarioRequest(M):
    scenario: Literal[0, 1, 2, 3]


class DemoNodeRequest(M):
    node: str
    stopped: bool


def ok() -> dict[str, Any]:
    return {"ok": True}
