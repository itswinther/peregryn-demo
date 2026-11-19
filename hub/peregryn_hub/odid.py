"""Open Drone ID encode (port of firmware/rid_testbench/odid_encode.h) and decode-to-JSON-line
(port of firmware/rid_wifi/odid.h). The simulator encodes the test bench's messages and decodes them
with the receivers' decoder, so its JSON lines are exactly what the real node prints.
"""
from __future__ import annotations

import json
import math
import struct

ODID_VERSION = 2
MSG_SIZE = 25


def _lround(x: float) -> int:
    """C lround: half away from zero."""
    return int(math.floor(abs(x) + 0.5)) * (1 if x >= 0 else -1)


def _clamp(v: int, lo: int, hi: int) -> int:
    return lo if v < lo else hi if v > hi else v


def _enc_alt(metres: float) -> int:
    return _clamp(_lround((metres + 1000.0) * 2.0), 0, 65535)


def _put_text(m: bytearray, off: int, s: str, n: int) -> None:
    b = s.encode("ascii")[:n]
    m[off : off + len(b)] = b


def encode_basic_id(drone_id: str) -> bytes:
    m = bytearray(MSG_SIZE)
    m[0] = (0 << 4) | ODID_VERSION
    m[1] = (1 << 4) | 2  # serial number, multirotor
    _put_text(m, 2, drone_id, 20)
    return bytes(m)


def encode_location(lat, lon, alt_geo, height, speed, vspeed, direction_deg, status, millis=0) -> bytes:
    m = bytearray(MSG_SIZE)
    m[0] = (1 << 4) | ODID_VERSION
    d = (_lround(direction_deg) % 360 + 360) % 360
    east = d >= 180
    fast = speed > 63.75
    m[1] = (status << 4) | (int(east) << 1) | (1 if fast else 0)
    m[2] = d - 180 if east else d
    m[3] = _clamp(_lround((speed - 63.75) / 0.75), 0, 254) if fast else _clamp(_lround(speed / 0.25), 0, 254)
    m[4] = _clamp(_lround(vspeed / 0.5), -126, 126) & 0xFF
    struct.pack_into("<i", m, 5, _lround(lat * 1e7))
    struct.pack_into("<i", m, 9, _lround(lon * 1e7))
    struct.pack_into("<H", m, 13, _enc_alt(alt_geo))
    struct.pack_into("<H", m, 15, _enc_alt(alt_geo))
    struct.pack_into("<H", m, 17, _enc_alt(height))
    m[19] = (4 << 4) | 10
    m[20] = (4 << 4) | 3
    struct.pack_into("<H", m, 21, (millis // 100) % 36000)
    m[23] = 1
    return bytes(m)


def encode_system(op_lat, op_lon, op_alt) -> bytes:
    m = bytearray(MSG_SIZE)
    m[0] = (4 << 4) | ODID_VERSION
    m[1] = 0  # operator location = take-off point
    struct.pack_into("<i", m, 2, _lround(op_lat * 1e7))
    struct.pack_into("<i", m, 6, _lround(op_lon * 1e7))
    struct.pack_into("<H", m, 10, 1)
    struct.pack_into("<H", m, 18, _enc_alt(op_alt))
    return bytes(m)


def encode_operator_id(op_id: str) -> bytes:
    m = bytearray(MSG_SIZE)
    m[0] = (5 << 4) | ODID_VERSION
    _put_text(m, 2, op_id, 20)
    return bytes(m)


def encode_self_id(text: str) -> bytes:
    m = bytearray(MSG_SIZE)
    m[0] = (3 << 4) | ODID_VERSION
    _put_text(m, 2, text, 23)
    return bytes(m)


def build_pack(msgs: list[bytes]) -> bytes:
    return bytes([(0xF << 4) | ODID_VERSION, MSG_SIZE, len(msgs)]) + b"".join(msgs)


# ── decoder: odid.h odidPrintMessage / odidHandlePayload ──────────────────────


def _text(b: bytes) -> str:
    out = []
    for ch in b:
        if ch == 0:
            break
        out.append(chr(ch) if (32 <= ch < 127 and ch not in (34, 92)) else "?")
    return "".join(out).rstrip(" ")


def _alt(b: bytes, off: int) -> float:
    return struct.unpack_from("<H", b, off)[0] * 0.5 - 1000.0


def decode_message(m: bytes, src: str, mac: str, rssi: int) -> str:
    """One 25-byte message → the JSON line odid.h prints (without the newline)."""
    t = m[0] >> 4
    head = '{"src":"%s","mac":"%s","rssi":%d,' % (src, mac, rssi)
    if t == 0:
        id_type, ua_type = m[1] >> 4, m[1] & 0x0F
        ident = _text(m[2:22]) if id_type in (1, 2) else m[2:22].hex().upper()
        return head + '"msg":"basic_id","id_type":%u,"ua_type":%u,"id":"%s"}' % (id_type, ua_type, ident)
    if t == 1:
        status = m[1] >> 4
        east = (m[1] >> 1) & 1
        fast = m[1] & 1
        direction = m[2] + (180 if east else 0)
        speed = m[3] * 0.75 + 63.75 if fast else m[3] * 0.25
        vspeed = struct.unpack_from("<b", m, 4)[0] * 0.5
        lat = struct.unpack_from("<i", m, 5)[0] / 1e7
        lon = struct.unpack_from("<i", m, 9)[0] / 1e7
        return head + (
            '"msg":"location","status":%u,"lat":%.7f,"lon":%.7f,'
            '"alt_baro":%.1f,"alt_geo":%.1f,"height":%.1f,'
            '"speed":%.2f,"vspeed":%.1f,"dir":%d}'
        ) % (status, lat, lon, _alt(m, 13), _alt(m, 15), _alt(m, 17), speed, vspeed, direction)
    if t == 2:
        return head + '"msg":"auth"}'
    if t == 3:
        return head + '"msg":"self_id","text":"%s"}' % _text(m[2:25])
    if t == 4:
        op_lat = struct.unpack_from("<i", m, 2)[0] / 1e7
        op_lon = struct.unpack_from("<i", m, 6)[0] / 1e7
        return head + '"msg":"system","op_lat":%.7f,"op_lon":%.7f,"op_alt":%.1f}' % (op_lat, op_lon, _alt(m, 18))
    if t == 5:
        return head + '"msg":"operator_id","id":"%s"}' % _text(m[2:22])
    return head + '"msg":"unknown","type":%u}' % t


def decode_payload(p: bytes, src: str, mac: str, rssi: int) -> list[str]:
    if len(p) < 3:
        return []
    if (p[0] >> 4) == 0xF:
        size, count = p[1], p[2]
        if size != MSG_SIZE or count > 9:
            return []
        out = []
        for i in range(count):
            off = 3 + i * MSG_SIZE
            if off + MSG_SIZE > len(p):
                break
            out.append(decode_message(p[off : off + MSG_SIZE], src, mac, rssi))
        return out
    if len(p) >= MSG_SIZE:
        return [decode_message(p[:MSG_SIZE], src, mac, rssi)]
    return []


def wifi_status_line(seen: int, channel: int) -> str:
    return '{"src":"wifi","msg":"status","seen":%d,"channel":%u}' % (seen, channel)


def ble_status_line(seen: int) -> str:
    return '{"src":"ble","msg":"status","seen":%d}' % seen


def parse_line(line: str) -> dict | None:
    """The one parser for every source (serial ports and simulator): as rid_monitor.read_port."""
    line = line.strip()
    if not line.startswith("{"):
        return None  # boot messages and other noise
    try:
        msg = json.loads(line)
    except ValueError:
        return None
    return msg if isinstance(msg, dict) else None
