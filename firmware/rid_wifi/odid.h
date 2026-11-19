// odid.h - minimal decoder for Open Drone ID (ASTM F3411 / EN 4709-002) messages.
// Put a copy of this file in BOTH sketch folders (rid_wifi and rid_ble).
//
// Every RemoteID message is exactly 25 bytes. Byte 0 is a header:
//   high 4 bits = message type, low 4 bits = protocol version.
// A "message pack" (type 0xF) is a container holding up to 9 such messages.
//
// Each decoded message is printed as one line of JSON on the serial port,
// which the laptop script (rid_monitor.py) reads.

#pragma once
#include <Arduino.h>

static const size_t ODID_MSG_SIZE = 25;
static const size_t ODID_MAX_PAYLOAD = 3 + 9 * ODID_MSG_SIZE;  // pack header + 9 messages

// One received RemoteID payload, handed from the radio callback to loop().
struct OdidCapture {
  uint8_t mac[6];                  // transmitter address
  int8_t rssi;                     // signal strength in dBm
  uint16_t len;                    // bytes used in data[]
  uint8_t data[ODID_MAX_PAYLOAD];  // starts at the first message header byte
};

static inline void odidFillCapture(OdidCapture& c, const uint8_t* mac, int rssi,
                                   const uint8_t* payload, size_t len) {
  if (len > ODID_MAX_PAYLOAD) len = ODID_MAX_PAYLOAD;
  memcpy(c.mac, mac, 6);
  c.rssi = (int8_t)rssi;
  c.len = (uint16_t)len;
  memcpy(c.data, payload, len);
}

// Multi-byte numbers are little-endian (lowest byte first).
static inline uint16_t odidU16(const uint8_t* p) {
  return (uint16_t)(p[0] | (p[1] << 8));
}
static inline int32_t odidI32(const uint8_t* p) {
  return (int32_t)((uint32_t)p[0] | ((uint32_t)p[1] << 8) |
                   ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24));
}

// Copy a fixed-width text field, keeping only characters that are safe in JSON.
static inline void odidText(char* out, const uint8_t* in, size_t n) {
  size_t o = 0;
  for (size_t i = 0; i < n && in[i] != 0; i++) {
    char ch = (char)in[i];
    out[o++] = (ch >= 32 && ch < 127 && ch != '"' && ch != '\\') ? ch : '?';
  }
  while (o > 0 && out[o - 1] == ' ') o--;  // trim trailing spaces
  out[o] = 0;
}

static inline void odidHex(char* out, const uint8_t* in, size_t n) {
  for (size_t i = 0; i < n; i++) sprintf(out + 2 * i, "%02X", in[i]);
  out[2 * n] = 0;
}

// Altitudes are stored as (metres + 1000) * 2, so 0 means "unknown" (-1000 m).
static inline double odidAlt(const uint8_t* p) {
  return odidU16(p) * 0.5 - 1000.0;
}

// Decode ONE 25-byte message and print it as a JSON line.
static void odidPrintMessage(const uint8_t* m, const char* src, const uint8_t* mac, int rssi) {
  uint8_t type = m[0] >> 4;
  char text[48];

  Serial.printf("{\"src\":\"%s\",\"mac\":\"%02X:%02X:%02X:%02X:%02X:%02X\",\"rssi\":%d,",
                src, mac[0], mac[1], mac[2], mac[3], mac[4], mac[5], rssi);

  switch (type) {
    case 0: {  // Basic ID: who is this drone?
      uint8_t idType = m[1] >> 4;    // 1 = serial number, 2 = registration, 3 = UUID, 4 = session ID
      uint8_t uaType = m[1] & 0x0F;  // 2 = helicopter / multirotor, 1 = aeroplane, ...
      if (idType == 1 || idType == 2) odidText(text, m + 2, 20);  // text IDs
      else odidHex(text, m + 2, 20);                              // binary IDs
      Serial.printf("\"msg\":\"basic_id\",\"id_type\":%u,\"ua_type\":%u,\"id\":\"%s\"}\n",
                    idType, uaType, text);
      break;
    }
    case 1: {  // Location: where is the drone and how is it moving?
      uint8_t status = m[1] >> 4;         // 1 = on ground, 2 = airborne, 3 = emergency
      bool east = (m[1] >> 1) & 1;        // direction is 0-179 plus 180 if this bit is set
      bool fast = m[1] & 1;               // speed multiplier bit
      int direction = m[2] + (east ? 180 : 0);
      double speed = fast ? m[3] * 0.75 + 63.75 : m[3] * 0.25;  // m/s
      double vspeed = (int8_t)m[4] * 0.5;                        // m/s, up is positive
      double lat = odidI32(m + 5) / 1e7;   // degrees
      double lon = odidI32(m + 9) / 1e7;
      Serial.printf("\"msg\":\"location\",\"status\":%u,\"lat\":%.7f,\"lon\":%.7f,"
                    "\"alt_baro\":%.1f,\"alt_geo\":%.1f,\"height\":%.1f,"
                    "\"speed\":%.2f,\"vspeed\":%.1f,\"dir\":%d}\n",
                    status, lat, lon, odidAlt(m + 13), odidAlt(m + 15), odidAlt(m + 17),
                    speed, vspeed, direction);
      break;
    }
    case 2:  // Authentication (signature data) - not decoded here
      Serial.printf("\"msg\":\"auth\"}\n");
      break;
    case 3:  // Self ID: free text describing the flight
      odidText(text, m + 2, 23);
      Serial.printf("\"msg\":\"self_id\",\"text\":\"%s\"}\n", text);
      break;
    case 4: {  // System: where is the operator (pilot)?
      double opLat = odidI32(m + 2) / 1e7;
      double opLon = odidI32(m + 6) / 1e7;
      Serial.printf("\"msg\":\"system\",\"op_lat\":%.7f,\"op_lon\":%.7f,\"op_alt\":%.1f}\n",
                    opLat, opLon, odidAlt(m + 18));
      break;
    }
    case 5:  // Operator ID: the pilot's registration number (public part)
      odidText(text, m + 2, 20);
      Serial.printf("\"msg\":\"operator_id\",\"id\":\"%s\"}\n", text);
      break;
    default:
      Serial.printf("\"msg\":\"unknown\",\"type\":%u}\n", type);
  }
}

// Handle a received payload: either a single message or a message pack.
static void odidHandlePayload(const uint8_t* p, size_t len, const char* src,
                              const uint8_t* mac, int rssi) {
  if (len < 3) return;
  if ((p[0] >> 4) == 0xF) {  // message pack
    uint8_t size = p[1];     // must be 25
    uint8_t count = p[2];    // number of messages, max 9
    if (size != ODID_MSG_SIZE || count > 9) return;
    for (uint8_t i = 0; i < count; i++) {
      size_t offset = 3 + (size_t)i * ODID_MSG_SIZE;
      if (offset + ODID_MSG_SIZE > len) break;  // truncated
      odidPrintMessage(p + offset, src, mac, rssi);
    }
  } else if (len >= ODID_MSG_SIZE) {  // single message
    odidPrintMessage(p, src, mac, rssi);
  }
}
