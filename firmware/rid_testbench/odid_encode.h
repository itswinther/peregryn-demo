// odid_encode.h - builds Open Drone ID messages for the test-bench transmitter.
// The byte layout mirrors odid.h (the receivers' decoder):
// every message is 25 bytes, byte 0 = (message type << 4) | protocol version,
// multi-byte numbers are little-endian.

#pragma once
#include <Arduino.h>
#include <math.h>

static const uint8_t ODID_VERSION = 2;  // ASTM F3411-22a

static inline void putU16(uint8_t* p, uint16_t v) {
  p[0] = v & 0xFF;
  p[1] = v >> 8;
}
static inline void putI32(uint8_t* p, int32_t v) {
  uint32_t u = (uint32_t)v;
  for (int i = 0; i < 4; i++) p[i] = (u >> (8 * i)) & 0xFF;
}
static inline long clampL(long v, long lo, long hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}
// Altitudes are sent as (metres + 1000) * 2.
static inline uint16_t encAlt(double metres) {
  return (uint16_t)clampL(lround((metres + 1000.0) * 2.0), 0, 65535);
}
// Fixed-width text field, padded with zeros.
static inline void putText(uint8_t* p, const char* s, size_t n) {
  memset(p, 0, n);
  size_t len = strlen(s);
  memcpy(p, s, len < n ? len : n);
}

// Type 0 - Basic ID: who the drone is.
void encodeBasicID(uint8_t* m, const char* id) {
  memset(m, 0, 25);
  m[0] = (0 << 4) | ODID_VERSION;
  m[1] = (1 << 4) | 2;  // ID type 1 = serial number, UA type 2 = multirotor
  putText(m + 2, id, 20);
}

// Type 1 - Location: position, altitude and movement.
void encodeLocation(uint8_t* m, double lat, double lon, double altGeo, double height,
                    double speed, double vspeed, double directionDeg, uint8_t status) {
  memset(m, 0, 25);
  m[0] = (1 << 4) | ODID_VERSION;
  int dir = ((int)lround(directionDeg) % 360 + 360) % 360;
  bool east = dir >= 180;          // direction is sent as 0-179 plus a flag
  bool fast = speed > 63.75;       // speed multiplier for fast aircraft
  m[1] = (status << 4) | (east << 1) | (fast ? 1 : 0);  // height type 0 = above takeoff
  m[2] = east ? dir - 180 : dir;
  m[3] = fast ? clampL(lround((speed - 63.75) / 0.75), 0, 254)
              : clampL(lround(speed / 0.25), 0, 254);
  m[4] = (uint8_t)(int8_t)clampL(lround(vspeed / 0.5), -126, 126);
  putI32(m + 5, lround(lat * 1e7));
  putI32(m + 9, lround(lon * 1e7));
  putU16(m + 13, encAlt(altGeo));  // barometric altitude (same value here)
  putU16(m + 15, encAlt(altGeo));  // geodetic (GPS) altitude
  putU16(m + 17, encAlt(height));  // height above takeoff
  m[19] = (4 << 4) | 10;           // vertical / horizontal accuracy codes
  m[20] = (4 << 4) | 3;            // baro / speed accuracy codes
  putU16(m + 21, (millis() / 100) % 36000);  // tenths of a second since the hour
  m[23] = 1;                       // timestamp accuracy 0.1 s
}

// Type 4 - System: where the operator (pilot) is.
void encodeSystem(uint8_t* m, double opLat, double opLon, double opAlt) {
  memset(m, 0, 25);
  m[0] = (4 << 4) | ODID_VERSION;
  m[1] = 0;                        // operator location = takeoff point
  putI32(m + 2, lround(opLat * 1e7));
  putI32(m + 6, lround(opLon * 1e7));
  putU16(m + 10, 1);               // area count
  putU16(m + 18, encAlt(opAlt));
}

// Type 5 - Operator ID: the pilot's registration number.
void encodeOperatorID(uint8_t* m, const char* id) {
  memset(m, 0, 25);
  m[0] = (5 << 4) | ODID_VERSION;
  putText(m + 2, id, 20);
}

// Type 3 - Self ID: free text, up to 23 characters.
void encodeSelfID(uint8_t* m, const char* text) {
  memset(m, 0, 25);
  m[0] = (3 << 4) | ODID_VERSION;
  putText(m + 2, text, 23);
}

// Message pack (type 0xF): several messages in one transmission.
size_t buildPack(uint8_t* out, uint8_t msgs[][25], uint8_t count) {
  out[0] = (0xF << 4) | ODID_VERSION;
  out[1] = 25;
  out[2] = count;
  memcpy(out + 3, msgs, (size_t)count * 25);
  return 3 + (size_t)count * 25;
}
