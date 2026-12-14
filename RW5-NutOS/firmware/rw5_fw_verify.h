#ifndef RW5_FW_VERIFY_H
#define RW5_FW_VERIFY_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define RW5_FW_MAGIC 0x52573546u /* "RW5F" */

typedef enum {
  RW5_PART_BOOTLOADER = 0,
  RW5_PART_CALIBRATION = 1,
  RW5_PART_FACTORY = 2,
  RW5_PART_RADIO_NV = 3,
  RW5_PART_RECOVERY = 4,
  RW5_PART_SYSTEM_APP = 5,
  RW5_PART_USER_DATA = 6
} rw5_partition_id_t;

typedef enum {
  RW5_FW_OK = 0,
  RW5_FW_ERR_BAD_MAGIC = -1,
  RW5_FW_ERR_WRONG_TARGET = -2,
  RW5_FW_ERR_SHA256_MISMATCH = -3,
  RW5_FW_ERR_PROTECTED_PARTITION = -4,
  RW5_FW_ERR_FLASH_LOCKED_UNVERIFIED = -5
} rw5_fw_status_t;

typedef struct {
  uint32_t magic;
  char model[16];      /* Must match "M2462W1" */
  char soc[16];        /* Must match "BES2700iBP" */
  char version[24];
  uint32_t payload_size;
  uint8_t sha256[32];
} rw5_fw_header_t;

void rw5_sha256(const uint8_t *data, size_t len, uint8_t out_hash[32]);
void rw5_sha256_hex(const uint8_t hash[32], char out_hex[65]);

bool rw5_fw_is_partition_protected(rw5_partition_id_t part);
rw5_fw_status_t rw5_fw_validate_image(const rw5_fw_header_t *hdr,
                                      const uint8_t *payload,
                                      size_t payload_len);
rw5_fw_status_t rw5_fw_request_flash(rw5_partition_id_t target_part,
                                     const rw5_fw_header_t *hdr,
                                     const uint8_t *payload,
                                     size_t payload_len,
                                     bool verified_hardware_protocol);

#ifdef __cplusplus
}
#endif

#endif /* RW5_FW_VERIFY_H */
