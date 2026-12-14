#ifndef RW5_BLE_PROTOCOL_H
#define RW5_BLE_PROTOCOL_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/* Custom RW5-NutOS BLE GATT Service & Characteristic UUIDs */
#define RW5_GATT_SVC_UUID        "72570001-6e75-746f-7335-776174636830"
#define RW5_GATT_CHAR_CMD_UUID   "72570002-6e75-746f-7335-776174636830"
#define RW5_GATT_CHAR_DATA_UUID  "72570003-6e75-746f-7335-776174636830"
#define RW5_GATT_CHAR_NOTIFY_UUID "72570004-6e75-746f-7335-776174636830"

#define RW5_PROTO_MAGIC0 0xAAu
#define RW5_PROTO_MAGIC1 0x55u
#define RW5_PROTO_MAX_PAYLOAD 240u
#define RW5_PROTO_HEADER_SIZE 10u
#define RW5_PROTO_CRC_SIZE 4u

typedef enum {
  RW5_CMD_PING = 0x01,
  RW5_CMD_PAIR_AUTH = 0x02,
  RW5_CMD_DEVICE_INFO = 0x03,
  RW5_CMD_SET_BRIGHTNESS = 0x10,
  RW5_CMD_SET_VIBRATION = 0x11,
  RW5_CMD_SET_DND = 0x12,
  RW5_CMD_SET_AOD = 0x13,
  RW5_CMD_SET_BATTERY_SAVER = 0x14,
  RW5_CMD_SYNC_TIME = 0x15,
  RW5_CMD_SYNC_WEATHER = 0x16,
  RW5_CMD_PUSH_NOTIFICATION = 0x17,
  RW5_CMD_SET_VOLUME = 0x18,
  RW5_CMD_RPK_BEGIN = 0x20,
  RW5_CMD_RPK_CHUNK = 0x21,
  RW5_CMD_RPK_COMMIT = 0x22,
  RW5_CMD_RPK_UNINSTALL = 0x23,
  RW5_CMD_WF_INSTALL = 0x30,
  RW5_CMD_WF_SELECT = 0x31,
  RW5_CMD_FW_VALIDATE = 0x40,
  RW5_CMD_REBOOT = 0x50,
  RW5_CMD_ACK = 0xFE,
  RW5_CMD_NACK = 0xFF
} rw5_ble_cmd_t;

typedef enum {
  RW5_ERR_OK = 0x00,
  RW5_ERR_BAD_CRC = 0x01,
  RW5_ERR_BAD_MAGIC = 0x02,
  RW5_ERR_TIMEOUT = 0x03,
  RW5_ERR_PERMISSION_DENIED = 0x04,
  RW5_ERR_INVALID_PACKAGE = 0x05,
  RW5_ERR_FLASH_LOCKED = 0x06
} rw5_ble_err_t;

typedef struct {
  uint8_t seq;
  uint8_t cmd;
  uint8_t flags;
  uint16_t chunk_index;
  uint16_t chunk_total;
  uint8_t payload_len;
  uint8_t payload[RW5_PROTO_MAX_PAYLOAD];
  uint32_t crc32;
} rw5_ble_frame_t;

uint32_t rw5_crc32(const uint8_t *data, size_t len);
int rw5_ble_encode_frame(const rw5_ble_frame_t *frame, uint8_t *out_buf,
                         size_t out_cap);
int rw5_ble_decode_frame(const uint8_t *in_buf, size_t in_len,
                         rw5_ble_frame_t *out_frame);

#ifdef __cplusplus
}
#endif

#endif /* RW5_BLE_PROTOCOL_H */
