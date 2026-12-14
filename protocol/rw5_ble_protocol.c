#include "rw5_ble_protocol.h"
#include <string.h>

uint32_t rw5_crc32(const uint8_t *data, size_t len) {
  uint32_t crc = 0xFFFFFFFFu;
  for (size_t i = 0; i < len; ++i) {
    crc ^= data[i];
    for (int bit = 0; bit < 8; ++bit) {
      if (crc & 1u) {
        crc = (crc >> 1) ^ 0xEDB88320u;
      } else {
        crc >>= 1;
      }
    }
  }
  return ~crc;
}

int rw5_ble_encode_frame(const rw5_ble_frame_t *frame, uint8_t *out_buf,
                         size_t out_cap) {
  if (!frame || !out_buf) return -1;
  if (frame->payload_len > RW5_PROTO_MAX_PAYLOAD) return -2;
  size_t total = RW5_PROTO_HEADER_SIZE + frame->payload_len + RW5_PROTO_CRC_SIZE;
  if (out_cap < total) return -3;

  out_buf[0] = RW5_PROTO_MAGIC0;
  out_buf[1] = RW5_PROTO_MAGIC1;
  out_buf[2] = frame->seq;
  out_buf[3] = frame->cmd;
  out_buf[4] = frame->flags;
  out_buf[5] = (uint8_t)(frame->chunk_index & 0xFFu);
  out_buf[6] = (uint8_t)((frame->chunk_index >> 8) & 0xFFu);
  out_buf[7] = (uint8_t)(frame->chunk_total & 0xFFu);
  out_buf[8] = (uint8_t)((frame->chunk_total >> 8) & 0xFFu);
  out_buf[9] = frame->payload_len;

  if (frame->payload_len > 0) {
    memcpy(out_buf + RW5_PROTO_HEADER_SIZE, frame->payload, frame->payload_len);
  }

  uint32_t crc = rw5_crc32(out_buf, RW5_PROTO_HEADER_SIZE + frame->payload_len);
  size_t cpos = RW5_PROTO_HEADER_SIZE + frame->payload_len;
  out_buf[cpos] = (uint8_t)(crc & 0xFFu);
  out_buf[cpos + 1] = (uint8_t)((crc >> 8) & 0xFFu);
  out_buf[cpos + 2] = (uint8_t)((crc >> 16) & 0xFFu);
  out_buf[cpos + 3] = (uint8_t)((crc >> 24) & 0xFFu);
  return (int)total;
}

int rw5_ble_decode_frame(const uint8_t *in_buf, size_t in_len,
                         rw5_ble_frame_t *out_frame) {
  if (!in_buf || !out_frame) return -RW5_ERR_BAD_MAGIC;
  if (in_len < RW5_PROTO_HEADER_SIZE + RW5_PROTO_CRC_SIZE) {
    return -RW5_ERR_BAD_MAGIC;
  }
  if (in_buf[0] != RW5_PROTO_MAGIC0 || in_buf[1] != RW5_PROTO_MAGIC1) {
    return -RW5_ERR_BAD_MAGIC;
  }
  uint8_t plen = in_buf[9];
  if (plen > RW5_PROTO_MAX_PAYLOAD ||
      in_len < (size_t)(RW5_PROTO_HEADER_SIZE + plen + RW5_PROTO_CRC_SIZE)) {
    return -RW5_ERR_INVALID_PACKAGE;
  }

  uint32_t expected_crc = rw5_crc32(in_buf, RW5_PROTO_HEADER_SIZE + plen);
  size_t cpos = RW5_PROTO_HEADER_SIZE + plen;
  uint32_t got_crc = ((uint32_t)in_buf[cpos]) |
                     ((uint32_t)in_buf[cpos + 1] << 8) |
                     ((uint32_t)in_buf[cpos + 2] << 16) |
                     ((uint32_t)in_buf[cpos + 3] << 24);
  if (expected_crc != got_crc) {
    return -RW5_ERR_BAD_CRC;
  }

  memset(out_frame, 0, sizeof(*out_frame));
  out_frame->seq = in_buf[2];
  out_frame->cmd = in_buf[3];
  out_frame->flags = in_buf[4];
  out_frame->chunk_index = (uint16_t)in_buf[5] | ((uint16_t)in_buf[6] << 8);
  out_frame->chunk_total = (uint16_t)in_buf[7] | ((uint16_t)in_buf[8] << 8);
  out_frame->payload_len = plen;
  out_frame->crc32 = got_crc;
  if (plen > 0) {
    memcpy(out_frame->payload, in_buf + RW5_PROTO_HEADER_SIZE, plen);
  }
  return 0;
}
