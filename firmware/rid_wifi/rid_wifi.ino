// rid_wifi.ino - WiFi RemoteID receiver for ESP32-S3.
// Listens on one 2.4 GHz channel for the two WiFi RemoteID transports:
//   1. Beacon frames carrying a vendor-specific element (OUI FA:0B:BC, type 0x0D)
//   2. WiFi NAN service discovery frames (always on channel 6)
// Decoded messages are printed as JSON lines on the COM port at 115200 baud.

#include <WiFi.h>
#include "esp_wifi.h"
#include "odid.h"

const uint8_t WIFI_CHANNEL = 6;       // NAN RemoteID is on channel 6
const bool CHANNEL_HOP = false;       // true = cycle through channels 1-13 instead
const uint32_t HOP_INTERVAL_MS = 300;

QueueHandle_t captureQueue;           // radio callback -> loop()
volatile uint32_t framesSeen = 0;     // all management frames, for the status line
uint8_t currentChannel = WIFI_CHANNEL;

// Called by the WiFi driver for every management frame it hears.
// It runs inside the WiFi task, so it must be quick: find the RemoteID bytes,
// copy them into the queue, and return. Printing happens later in loop().
void onFrame(void* buf, wifi_promiscuous_pkt_type_t type) {
  if (type != WIFI_PKT_MGMT) return;
  const wifi_promiscuous_pkt_t* pkt = (const wifi_promiscuous_pkt_t*)buf;
  const uint8_t* f = pkt->payload;      // raw 802.11 frame
  int len = pkt->rx_ctrl.sig_len - 4;   // drop the 4-byte checksum at the end
  framesSeen++;
  if (len < 36) return;

  // 802.11 header (24 bytes): frame control(2) duration(2) dest(6) source(6) bssid(6) seq(2)
  const uint8_t* source = f + 10;
  static OdidCapture c;

  if (f[0] == 0x80) {
    // ---- Beacon ----
    // After the header come 12 fixed bytes, then a list of "information elements":
    // [id][length][data...]. RemoteID uses a vendor-specific element (id 0xDD):
    // [0xDD][len][FA 0B BC][0x0D][counter][message pack...]
    int pos = 36;
    while (pos + 2 <= len) {
      uint8_t id = f[pos];
      uint8_t elen = f[pos + 1];
      if (pos + 2 + elen > len) break;
      if (id == 0xDD && elen > 5 &&
          f[pos + 2] == 0xFA && f[pos + 3] == 0x0B && f[pos + 4] == 0xBC &&
          f[pos + 5] == 0x0D) {
        odidFillCapture(c, source, pkt->rx_ctrl.rssi, f + pos + 7, elen - 5);
        xQueueSend(captureQueue, &c, 0);
        return;
      }
      pos += 2 + elen;
    }
  } else if (f[0] == 0xD0) {
    // ---- WiFi NAN action frame ----
    // Body starts: category 0x04, action 0x09, OUI 50:6F:9A, type 0x13.
    if (!(f[24] == 0x04 && f[25] == 0x09 && f[26] == 0x50 && f[27] == 0x6F &&
          f[28] == 0x9A && f[29] == 0x13)) return;
    // Then look for the RemoteID service ID. After it:
    // [instance][requestor][control][info length][counter][message pack...]
    static const uint8_t serviceId[6] = { 0x88, 0x69, 0x19, 0x9D, 0x92, 0x09 };
    for (int i = 30; i + 11 < len; i++) {
      if (memcmp(f + i, serviceId, 6) == 0) {
        int infoLen = f[i + 9];           // counter + message pack
        int avail = len - (i + 11);
        int packLen = infoLen - 1;
        if (packLen > avail) packLen = avail;
        if (packLen > 0) {
          odidFillCapture(c, source, pkt->rx_ctrl.rssi, f + i + 11, packLen);
          xQueueSend(captureQueue, &c, 0);
        }
        return;
      }
    }
  }
}

void setup() {
  Serial.begin(115200);
  captureQueue = xQueueCreate(16, sizeof(OdidCapture));

  WiFi.mode(WIFI_STA);     // start the WiFi driver...
  WiFi.disconnect();       // ...but don't join any network

  wifi_promiscuous_filter_t filter;
  filter.filter_mask = WIFI_PROMIS_FILTER_MASK_MGMT;   // management frames only
  esp_wifi_set_promiscuous_filter(&filter);
  esp_wifi_set_promiscuous_rx_cb(&onFrame);
  esp_wifi_set_promiscuous(true);                      // receive everything on air
  esp_wifi_set_channel(currentChannel, WIFI_SECOND_CHAN_NONE);
}

void loop() {
  // Decode and print whatever the callback queued.
  OdidCapture c;
  while (xQueueReceive(captureQueue, &c, 0) == pdTRUE) {
    odidHandlePayload(c.data, c.len, "wifi", c.mac, c.rssi);
  }

  static uint32_t lastHop = 0, lastStatus = 0;
  uint32_t now = millis();

  if (CHANNEL_HOP && now - lastHop >= HOP_INTERVAL_MS) {
    lastHop = now;
    currentChannel = currentChannel % 13 + 1;
    esp_wifi_set_channel(currentChannel, WIFI_SECOND_CHAN_NONE);
  }

  // Heartbeat so you can tell the radio is working even with no drone nearby.
  if (now - lastStatus >= 5000) {
    lastStatus = now;
    Serial.printf("{\"src\":\"wifi\",\"msg\":\"status\",\"seen\":%lu,\"channel\":%u}\n",
                  (unsigned long)framesSeen, currentChannel);
  }
  delay(5);
}
