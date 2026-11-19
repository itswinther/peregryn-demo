// rid_testbench.ino - low-power RemoteID test transmitter for ESP32-S3.
// Broadcasts a FAKE, clearly labelled drone so you can test the receivers and
// the spoofing checks in rid_monitor.py without a real drone.
//
// It sends on all three transports the receivers listen for:
//   - Bluetooth 4 legacy adverts (one message per advert)
//   - Bluetooth 5 Long Range (Coded PHY) adverts (a message pack)
//   - WiFi beacons on channel 6 (a message pack)
// at the lowest transmit power the chip allows, so range is a few metres.
//
// Type a number in the Serial Monitor (115200 baud) and press Enter to switch scenario:
//   0  normal    one drone circling 30 m around HOME at 5 m/s     -> should show "ok"
//   1  teleport  same, but jumps 2 km east and back every 3 s      -> PHYS (and RSSI)
//   2  far       circles a point 5 km north of HOME                -> RSSI
//   3  swarm     8 fake drones from the same transmitter           -> MULTI and BURST
//
// Needs the same board settings as rid_ble (esp32 package 3.2.1, Bluedroid,
// 16M flash partition scheme with a 3 MB app).

#include <WiFi.h>
#include "esp_wifi.h"
#include <BLEDevice.h>
#include <BLEAdvertising.h>
#include "esp_bt.h"
#include "esp_gap_ble_api.h"
#include "odid_encode.h"

#ifndef CONFIG_BLUEDROID_ENABLED
#error "Needs the Bluedroid Bluetooth stack: use esp32 board package 3.2.1."
#endif

// ---------------- settings ----------------
// Set HOME to roughly where your receivers are, and pass the same numbers to
// rid_monitor.py with --lat and --lon.
// Peregryn demo: HOME must equal node N1 in hub/site.json (60.18660, 24.82800), or the
// claimed positions won't match what the sensors measure and the drone shows red from the start.
const double HOME_LAT = 60.186600;
const double HOME_LON = 24.828000;
const double HOME_ALT = 20.0;           // ground height above sea level, m

const bool SEND_BLE_LEGACY = true;
const bool SEND_BLE_LONG_RANGE = true;
const bool SEND_WIFI = true;
const uint8_t WIFI_CHANNEL = 6;

// Obviously fake identities. Never put a real drone's ID here.
const char* TEST_ID = "TESTBENCH0001";
const char* OPERATOR_ID = "TEST-OPERATOR";
const char* SELF_ID_TEXT = "TEST BENCH NOT A DRONE";  // 23 characters max
const int SWARM_SIZE = 8;
// ------------------------------------------

enum Scenario { NORMAL = 0, TELEPORT = 1, FAR_AWAY = 2, SWARM = 3 };
const char* SCENARIO_NAMES[] = { "normal", "teleport", "far", "swarm" };
Scenario scenario = NORMAL;

BLEMultiAdvertising advert(2);   // instance 0 = legacy, 1 = long range
uint8_t wifiMac[6];

// Two fixed "static random" Bluetooth addresses (top two bits set).
uint8_t addrLegacy[6] = { 0xC0, 0xDE, 0x00, 0x00, 0x00, 0x01 };
uint8_t addrLongRange[6] = { 0xC0, 0xDE, 0x00, 0x00, 0x00, 0x02 };

// ---------- flight simulation ----------
struct Fix {
  double lat, lon, alt, height, speed, dir, opLat, opLon;
};

// Move a point by a number of metres north and east.
void movePoint(double lat, double lon, double north, double east, double& outLat, double& outLon) {
  outLat = lat + north / 111320.0;
  outLon = lon + east / (111320.0 * cos(lat * PI / 180.0));
}

// Where fake drone number i is at time t (seconds).
Fix simulate(int i, double t) {
  double radius = 30.0 + i * 15.0;   // each swarm member flies its own circle
  double speed = 5.0;
  double a = speed / radius * t + i * 0.8;

  double centreLat = HOME_LAT, centreLon = HOME_LON;
  if (scenario == FAR_AWAY) movePoint(HOME_LAT, HOME_LON, 5000, 0, centreLat, centreLon);

  double north = radius * sin(a);
  double east = radius * cos(a);
  if (scenario == TELEPORT && ((uint32_t)(t / 3.0)) % 2 == 1) east += 2000;  // the jump

  Fix f;
  movePoint(centreLat, centreLon, north, east, f.lat, f.lon);
  // Flying anticlockwise: heading is 90 degrees ahead of the angle on the circle.
  f.dir = fmod(atan2(-sin(a), cos(a)) * 180.0 / PI + 360.0, 360.0);
  f.speed = speed;
  f.height = 20.0 + i * 5.0;
  f.alt = HOME_ALT + f.height;
  f.opLat = centreLat;   // the "pilot" stands at the centre of the circle
  f.opLon = centreLon;
  return f;
}

const char* droneId(int i) {
  static char buf[21];
  if (scenario != SWARM) return TEST_ID;
  snprintf(buf, sizeof(buf), "TESTSWARM%02d", i + 1);
  return buf;
}

// The five messages for drone i, in the order a receiver should see them:
// Basic ID first, so the monitor knows which drone the rest belong to.
void buildMessages(int i, double t, uint8_t msgs[5][25]) {
  Fix f = simulate(i, t);
  encodeBasicID(msgs[0], droneId(i));
  encodeLocation(msgs[1], f.lat, f.lon, f.alt, f.height, f.speed, 0, f.dir, 2 /*airborne*/);
  encodeSystem(msgs[2], f.opLat, f.opLon, HOME_ALT);
  encodeOperatorID(msgs[3], OPERATOR_ID);
  encodeSelfID(msgs[4], SELF_ID_TEXT);
}

// ---------- Bluetooth ----------
// RemoteID advert layout: [length][0x16 service data][FA FF][0x0D][counter][payload]
size_t buildAdvert(uint8_t* out, const uint8_t* payload, size_t len) {
  static uint8_t counter = 0;
  out[0] = (uint8_t)(len + 5);
  out[1] = 0x16;
  out[2] = 0xFA;
  out[3] = 0xFF;
  out[4] = 0x0D;
  out[5] = counter++;
  memcpy(out + 6, payload, len);
  return len + 6;
}

void setupBle() {
  BLEDevice::init("");

  // Instance 0: Bluetooth 4 legacy, non-connectable, every 100 ms.
  esp_ble_gap_ext_adv_params_t legacy = {};
  legacy.type = ESP_BLE_GAP_SET_EXT_ADV_PROP_LEGACY;
  legacy.interval_min = 0xA0;            // 100 ms in units of 0.625 ms
  legacy.interval_max = 0xA0;
  legacy.channel_map = ADV_CHNL_ALL;
  legacy.own_addr_type = BLE_ADDR_TYPE_RANDOM;
  legacy.filter_policy = ADV_FILTER_ALLOW_SCAN_ANY_CON_ANY;
  legacy.tx_power = -24;                 // dBm, lowest
  legacy.primary_phy = ESP_BLE_GAP_PHY_1M;
  legacy.secondary_phy = ESP_BLE_GAP_PHY_1M;
  legacy.sid = 0;

  // Instance 1: Bluetooth 5 Long Range (Coded PHY), non-connectable.
  esp_ble_gap_ext_adv_params_t longRange = legacy;
  longRange.type = ESP_BLE_GAP_SET_EXT_ADV_PROP_NONCONN_NONSCANNABLE_UNDIRECTED;
  longRange.interval_min = 0x320;        // 500 ms
  longRange.interval_max = 0x320;
  longRange.primary_phy = ESP_BLE_GAP_PHY_CODED;
  longRange.secondary_phy = ESP_BLE_GAP_PHY_CODED;
  longRange.sid = 1;

  // Lowest transmit power for all Bluetooth traffic.
  esp_ble_tx_power_set(ESP_BLE_PWR_TYPE_DEFAULT, ESP_PWR_LVL_N24);
  esp_ble_tx_power_set(ESP_BLE_PWR_TYPE_ADV, ESP_PWR_LVL_N24);

  uint8_t msgs[5][25];
  buildMessages(0, 0, msgs);
  uint8_t adv[251];
  uint8_t pack[3 + 5 * 25];

  advert.setAdvertisingParams(0, &legacy);
  size_t n = buildAdvert(adv, msgs[0], 25);
  advert.setAdvertisingData(0, n, adv);
  advert.setInstanceAddress(0, addrLegacy);
  advert.setDuration(0);

  advert.setAdvertisingParams(1, &longRange);
  n = buildAdvert(adv, pack, buildPack(pack, msgs, 5));
  advert.setAdvertisingData(1, n, adv);
  advert.setInstanceAddress(1, addrLongRange);
  advert.setDuration(1);

  delay(100);
  if (SEND_BLE_LEGACY && SEND_BLE_LONG_RANGE) advert.start(2, 0);
  else if (SEND_BLE_LEGACY) advert.start(1, 0);
  else if (SEND_BLE_LONG_RANGE) advert.start(1, 1);
}

// ---------- WiFi ----------
// A beacon frame with the RemoteID vendor element:
// [0xDD][len][FA 0B BC][0x0D][counter][message pack]
void sendBeacon(const uint8_t* pack, size_t packLen) {
  static uint8_t counter = 0;
  static const char ssid[] = "RID-TESTBENCH";
  uint8_t f[300];
  size_t n = 0;
  const uint8_t head[] = { 0x80, 0x00, 0x00, 0x00,                  // beacon, duration
                           0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF };    // to everyone
  memcpy(f, head, sizeof(head)); n = sizeof(head);
  memcpy(f + n, wifiMac, 6); n += 6;                // source
  memcpy(f + n, wifiMac, 6); n += 6;                // BSSID
  f[n++] = 0; f[n++] = 0;                           // sequence (driver fills it)
  memset(f + n, 0, 8); n += 8;                      // timestamp
  f[n++] = 0x64; f[n++] = 0x00;                     // interval 100 TU
  f[n++] = 0x21; f[n++] = 0x04;                     // capability flags
  f[n++] = 0x00; f[n++] = sizeof(ssid) - 1;         // SSID element
  memcpy(f + n, ssid, sizeof(ssid) - 1); n += sizeof(ssid) - 1;
  f[n++] = 0x01; f[n++] = 0x01; f[n++] = 0x8C;      // supported rate 6 Mbps
  f[n++] = 0xDD; f[n++] = (uint8_t)(5 + packLen);   // RemoteID vendor element
  f[n++] = 0xFA; f[n++] = 0x0B; f[n++] = 0xBC; f[n++] = 0x0D;
  f[n++] = counter++;
  memcpy(f + n, pack, packLen); n += packLen;
  esp_wifi_80211_tx(WIFI_IF_STA, f, n, true);
}

void setupWifi() {
  WiFi.mode(WIFI_STA);
  WiFi.disconnect();
  WiFi.setTxPower(WIFI_POWER_MINUS_1dBm);           // lowest
  esp_wifi_get_mac(WIFI_IF_STA, wifiMac);
  esp_wifi_set_promiscuous(true);                   // lets us pick the channel freely
  esp_wifi_set_channel(WIFI_CHANNEL, WIFI_SECOND_CHAN_NONE);
}

// ---------- main ----------
void setup() {
  Serial.begin(115200);
  delay(500);
  if (SEND_WIFI) setupWifi();
  if (SEND_BLE_LEGACY || SEND_BLE_LONG_RANGE) setupBle();
  Serial.println("Test bench running. Type 0 normal, 1 teleport, 2 far, 3 swarm.");
}

void loop() {
  // Scenario commands from the Serial Monitor.
  while (Serial.available()) {
    char c = Serial.read();
    if (c >= '0' && c <= '3') {
      scenario = (Scenario)(c - '0');
      Serial.printf("Scenario: %s\n", SCENARIO_NAMES[scenario]);
    }
  }

  uint32_t now = millis();
  double t = now / 1000.0;
  int droneCount = (scenario == SWARM) ? SWARM_SIZE : 1;
  uint8_t msgs[5][25];
  uint8_t adv[251];
  uint8_t pack[3 + 5 * 25];

  // Legacy Bluetooth: one message every 200 ms, so a full set each second.
  static uint32_t lastLegacy = 0;
  static int legacyMsg = 0, legacyDrone = 0;
  if (SEND_BLE_LEGACY && now - lastLegacy >= 200) {
    lastLegacy = now;
    legacyDrone %= droneCount;
    buildMessages(legacyDrone, t, msgs);
    advert.setAdvertisingData(0, buildAdvert(adv, msgs[legacyMsg], 25), adv);
    if (++legacyMsg >= 5) {
      legacyMsg = 0;
      legacyDrone = (legacyDrone + 1) % droneCount;
    }
  }

  // Long Range Bluetooth: a full message pack every second.
  static uint32_t lastLong = 0;
  static int longDrone = 0;
  if (SEND_BLE_LONG_RANGE && now - lastLong >= 1000) {
    lastLong = now;
    longDrone = (longDrone + 1) % droneCount;
    buildMessages(longDrone, t, msgs);
    advert.setAdvertisingData(1, buildAdvert(adv, pack, buildPack(pack, msgs, 5)), adv);
  }

  // WiFi: a beacon with a full message pack every 500 ms.
  static uint32_t lastWifi = 0;
  static int wifiDrone = 0;
  if (SEND_WIFI && now - lastWifi >= 500) {
    lastWifi = now;
    wifiDrone = (wifiDrone + 1) % droneCount;
    buildMessages(wifiDrone, t, msgs);
    sendBeacon(pack, buildPack(pack, msgs, 5));
  }

  // Status every 2 s.
  static uint32_t lastPrint = 0;
  if (now - lastPrint >= 2000) {
    lastPrint = now;
    Fix f = simulate(0, t);
    Serial.printf("[%s] %s at %.6f, %.6f, %.0f m\n",
                  SCENARIO_NAMES[scenario], droneId(0), f.lat, f.lon, f.alt);
  }
  delay(10);
}
