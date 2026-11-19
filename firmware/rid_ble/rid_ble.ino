// rid_ble.ino - Bluetooth RemoteID receiver for ESP32-S3.
// Scans for both Bluetooth RemoteID transports at once:
//   1. Bluetooth 4 legacy advertising  (one 25-byte message per advert)
//   2. Bluetooth 5 Long Range (Coded PHY) extended advertising (a message pack)
// Decoded messages are printed as JSON lines on the COM port at 115200 baud.
//
// Needs the "esp32 by Espressif Systems" board package, version 3.x.

#include <BLEDevice.h>
#include <BLEScan.h>
#include "odid.h"

#ifndef CONFIG_BLUEDROID_ENABLED
#error "Extended scanning needs the Bluedroid Bluetooth stack."
#endif

QueueHandle_t captureQueue;           // Bluetooth callback -> loop()
volatile uint32_t advertsSeen = 0;    // all adverts heard, for the status line

// Called by the Bluetooth stack for every advertisement it hears.
// An advertisement is a list of "AD structures": [length][type][data...].
// RemoteID uses type 0x16 (service data) with 16-bit UUID 0xFFFA:
//   [len][0x16][FA FF][0x0D][counter][message or message pack...]
class RidScanCallbacks : public BLEExtAdvertisingCallbacks {
  void onResult(esp_ble_gap_ext_adv_report_t report) {
    advertsSeen++;
    const uint8_t* d = report.adv_data;
    size_t len = report.adv_data_len;
    size_t pos = 0;
    while (pos + 2 <= len) {
      uint8_t alen = d[pos];              // counts the type byte plus the data
      if (alen == 0 || pos + 1 + alen > len) break;
      if (d[pos + 1] == 0x16 && alen > 5 &&
          d[pos + 2] == 0xFA && d[pos + 3] == 0xFF &&   // UUID 0xFFFA, low byte first
          d[pos + 4] == 0x0D) {                         // Open Drone ID application code
        static OdidCapture c;
        odidFillCapture(c, report.addr, report.rssi, d + pos + 6, alen - 5);
        xQueueSend(captureQueue, &c, 0);
        return;
      }
      pos += 1 + alen;
    }
  }
};

void setup() {
  Serial.begin(115200);
  captureQueue = xQueueCreate(16, sizeof(OdidCapture));

  BLEDevice::init("");
  BLEScan* scan = BLEDevice::getScan();
  scan->setExtendedScanCallback(new RidScanCallbacks());

  // Listen on both radio modes. Times are in units of 0.625 ms:
  // every 100 ms the radio spends 50 ms on each mode.
  esp_ble_ext_scan_params_t params = {};
  params.own_addr_type = BLE_ADDR_TYPE_PUBLIC;
  params.filter_policy = BLE_SCAN_FILTER_ALLOW_ALL;
  params.scan_duplicate = BLE_SCAN_DUPLICATE_DISABLE;   // we want every repeat
  params.cfg_mask = ESP_BLE_GAP_EXT_SCAN_CFG_UNCODE_MASK |   // 1M PHY: Bluetooth 4 adverts
                    ESP_BLE_GAP_EXT_SCAN_CFG_CODE_MASK;      // Coded PHY: BT5 Long Range
  params.uncoded_cfg.scan_type = BLE_SCAN_TYPE_PASSIVE;      // listen only, never transmit
  params.uncoded_cfg.scan_interval = 160;
  params.uncoded_cfg.scan_window = 80;
  params.coded_cfg.scan_type = BLE_SCAN_TYPE_PASSIVE;
  params.coded_cfg.scan_interval = 160;
  params.coded_cfg.scan_window = 80;
  scan->setExtScanParams(&params);
  delay(1000);                 // give the stack time to apply the parameters
  scan->startExtScan(0, 0);    // 0, 0 = scan continuously
}

void loop() {
  OdidCapture c;
  while (xQueueReceive(captureQueue, &c, 0) == pdTRUE) {
    odidHandlePayload(c.data, c.len, "ble", c.mac, c.rssi);
  }

  // Heartbeat so you can tell the radio is working even with no drone nearby.
  static uint32_t lastStatus = 0;
  uint32_t now = millis();
  if (now - lastStatus >= 5000) {
    lastStatus = now;
    Serial.printf("{\"src\":\"ble\",\"msg\":\"status\",\"seen\":%lu}\n",
                  (unsigned long)advertsSeen);
  }
  delay(5);
}
