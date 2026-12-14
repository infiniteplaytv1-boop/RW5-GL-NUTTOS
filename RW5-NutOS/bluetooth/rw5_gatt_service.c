#include "../protocol/rw5_ble_protocol.h"
#include "../applications/rw5_apps.h"
#include "../security/rw5_security.h"
#include <string.h>

/*
 * BES2700iBP Bluetooth 5.3 GATT Service Bridge for RW5-NutOS
 * Routes incoming framed GATT commands from RW5 Companion to OS subsystems.
 */

int rw5_gatt_handle_packet(const uint8_t *rx_buf, size_t rx_len,
                           rw5_system_state_t *sys, rw5_security_ctx_t *sec,
                           uint8_t *tx_ack_buf, size_t tx_cap) {
  rw5_ble_frame_t frame;
  int dec = rw5_ble_decode_frame(rx_buf, rx_len, &frame);
  if (dec < 0) {
    rw5_ble_frame_t nack = { .seq = 0, .cmd = RW5_CMD_NACK, .payload_len = 1 };
    nack.payload[0] = (uint8_t)(-dec);
    return rw5_ble_encode_frame(&nack, tx_ack_buf, tx_cap);
  }

  uint8_t status = RW5_ERR_OK;
  switch (frame.cmd) {
    case RW5_CMD_PING:
      break;
    case RW5_CMD_SET_BRIGHTNESS:
      if (sys && frame.payload_len >= 1) {
        sys->brightness_pct = frame.payload[0] > 100 ? 100 : frame.payload[0];
      }
      break;
    case RW5_CMD_SET_DND:
      if (sys && frame.payload_len >= 1) {
        sys->dnd_enabled = frame.payload[0] != 0;
      }
      break;
    case RW5_CMD_SET_AOD:
      if (sys && frame.payload_len >= 1) {
        sys->aod_enabled = frame.payload[0] != 0;
      }
      break;
    case RW5_CMD_SET_BATTERY_SAVER:
      if (sys && frame.payload_len >= 1) {
        sys->battery_saver = frame.payload[0] != 0;
      }
      break;
    case RW5_CMD_FW_VALIDATE:
      status = RW5_ERR_FLASH_LOCKED;
      break;
    default:
      (void)sec;
      break;
  }

  rw5_ble_frame_t ack = {
    .seq = frame.seq,
    .cmd = RW5_CMD_ACK,
    .flags = 0,
    .chunk_index = frame.chunk_index,
    .chunk_total = frame.chunk_total,
    .payload_len = 2
  };
  ack.payload[0] = frame.cmd;
  ack.payload[1] = status;
  return rw5_ble_encode_frame(&ack, tx_ack_buf, tx_cap);
}
