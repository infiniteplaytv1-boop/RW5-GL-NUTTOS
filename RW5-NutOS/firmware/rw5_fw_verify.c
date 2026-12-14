#include "rw5_fw_verify.h"
#include <stdio.h>
#include <string.h>

/* Compact FIPS 180-4 SHA-256 implementation for embedded & host verification */
static inline uint32_t rotr32(uint32_t x, uint32_t n) {
  return (x >> n) | (x << (32 - n));
}

static const uint32_t K256[64] = {
  0x428a2f98u, 0x71374491u, 0xb5c0fbcfu, 0xe9b5dba5u, 0x3956c25bu, 0x59f111f1u, 0x923f82a4u, 0xab1c5ed5u,
  0xd807aa98u, 0x12835b01u, 0x243185beu, 0x550c7dc3u, 0x72be5d74u, 0x80deb1feu, 0x9bdc06a7u, 0xc19bf174u,
  0xe49b69c1u, 0xefbe4786u, 0x0fc19dc6u, 0x240ca1ccu, 0x2de92c6fu, 0x4a7484aau, 0x5cb0a9dcu, 0x76f988dau,
  0x983e5152u, 0xa831c66du, 0xb00327c8u, 0xbf597fc7u, 0xc6e00bf3u, 0xd5a79147u, 0x06ca6351u, 0x14292967u,
  0x27b70a85u, 0x2e1b2138u, 0x4d2c6dfcu, 0x53380d13u, 0x650a7354u, 0x766a0abbu, 0x81c2c92eu, 0x92722c85u,
  0xa2bfe8a1u, 0xa81a664bu, 0xc24b8b70u, 0xc76c51a3u, 0xd192e819u, 0xd6990624u, 0xf40e3585u, 0x106aa070u,
  0x19a4c116u, 0x1e376c08u, 0x2748774cu, 0x34b0bcb5u, 0x391c0cb3u, 0x4ed8aa4au, 0x5b9cca4fu, 0x682e6ff3u,
  0x748f82eeu, 0x78a5636fu, 0x84c87814u, 0x8cc70208u, 0x90befffau, 0xa4506cebu, 0xbef9a3f7u, 0xc67178f2u
};

static void sha256_transform(uint32_t state[8], const uint8_t block[64]) {
  uint32_t w[64];
  for (int i = 0; i < 16; ++i) {
    w[i] = ((uint32_t)block[i * 4] << 24) |
           ((uint32_t)block[i * 4 + 1] << 16) |
           ((uint32_t)block[i * 4 + 2] << 8) |
           ((uint32_t)block[i * 4 + 3]);
  }
  for (int i = 16; i < 64; ++i) {
    uint32_t s0 = rotr32(w[i - 15], 7) ^ rotr32(w[i - 15], 18) ^ (w[i - 15] >> 3);
    uint32_t s1 = rotr32(w[i - 2], 17) ^ rotr32(w[i - 2], 19) ^ (w[i - 2] >> 10);
    w[i] = w[i - 16] + s0 + w[i - 7] + s1;
  }

  uint32_t a = state[0], b = state[1], c = state[2], d = state[3];
  uint32_t e = state[4], f = state[5], g = state[6], h = state[7];

  for (int i = 0; i < 64; ++i) {
    uint32_t S1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25);
    uint32_t ch = (e & f) ^ ((~e) & g);
    uint32_t temp1 = h + S1 + ch + K256[i] + w[i];
    uint32_t S0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22);
    uint32_t maj = (a & b) ^ (a & c) ^ (b & c);
    uint32_t temp2 = S0 + maj;

    h = g; g = f; f = e; e = d + temp1;
    d = c; c = b; b = a; a = temp1 + temp2;
  }

  state[0] += a; state[1] += b; state[2] += c; state[3] += d;
  state[4] += e; state[5] += f; state[6] += g; state[7] += h;
}

void rw5_sha256(const uint8_t *data, size_t len, uint8_t out_hash[32]) {
  uint32_t state[8] = {
    0x6a09e667u, 0xbb67ae85u, 0x3c6ef372u, 0xa54ff53au,
    0x510e527fu, 0x9b05688cu, 0x1f83d9abu, 0x5be0cd19u
  };
  uint8_t block[64];
  size_t i = 0;
  while (i + 64 <= len) {
    sha256_transform(state, data + i);
    i += 64;
  }
  size_t rem = len - i;
  memset(block, 0, sizeof(block));
  if (rem > 0 && data != NULL) {
    memcpy(block, data + i, rem);
  }
  block[rem] = 0x80;
  if (rem >= 56) {
    sha256_transform(state, block);
    memset(block, 0, sizeof(block));
  }
  uint64_t bit_len = (uint64_t)len * 8ULL;
  for (int b = 0; b < 8; ++b) {
    block[63 - b] = (uint8_t)((bit_len >> (b * 8)) & 0xFFu);
  }
  sha256_transform(state, block);

  for (int j = 0; j < 8; ++j) {
    out_hash[j * 4] = (uint8_t)(state[j] >> 24);
    out_hash[j * 4 + 1] = (uint8_t)(state[j] >> 16);
    out_hash[j * 4 + 2] = (uint8_t)(state[j] >> 8);
    out_hash[j * 4 + 3] = (uint8_t)(state[j]);
  }
}

void rw5_sha256_hex(const uint8_t hash[32], char out_hex[65]) {
  static const char hex[] = "0123456789abcdef";
  for (int i = 0; i < 32; ++i) {
    out_hex[i * 2] = hex[(hash[i] >> 4) & 0xF];
    out_hex[i * 2 + 1] = hex[hash[i] & 0xF];
  }
  out_hex[64] = '\0';
}

bool rw5_fw_is_partition_protected(rw5_partition_id_t part) {
  switch (part) {
    case RW5_PART_BOOTLOADER:
    case RW5_PART_CALIBRATION:
    case RW5_PART_FACTORY:
    case RW5_PART_RADIO_NV:
    case RW5_PART_RECOVERY:
      return true;
    default:
      return false;
  }
}

rw5_fw_status_t rw5_fw_validate_image(const rw5_fw_header_t *hdr,
                                      const uint8_t *payload,
                                      size_t payload_len) {
  if (!hdr || hdr->magic != RW5_FW_MAGIC) {
    return RW5_FW_ERR_BAD_MAGIC;
  }
  if (strcmp(hdr->model, "M2462W1") != 0 || strcmp(hdr->soc, "BES2700iBP") != 0) {
    return RW5_FW_ERR_WRONG_TARGET;
  }
  if (hdr->payload_size != payload_len || (payload_len > 0 && payload == NULL)) {
    return RW5_FW_ERR_SHA256_MISMATCH;
  }
  uint8_t digest[32];
  rw5_sha256(payload, payload_len, digest);
  if (memcmp(digest, hdr->sha256, 32) != 0) {
    return RW5_FW_ERR_SHA256_MISMATCH;
  }
  return RW5_FW_OK;
}

rw5_fw_status_t rw5_fw_request_flash(rw5_partition_id_t target_part,
                                     const rw5_fw_header_t *hdr,
                                     const uint8_t *payload,
                                     size_t payload_len,
                                     bool verified_hardware_protocol) {
  if (rw5_fw_is_partition_protected(target_part)) {
    return RW5_FW_ERR_PROTECTED_PARTITION;
  }
  rw5_fw_status_t v = rw5_fw_validate_image(hdr, payload, payload_len);
  if (v != RW5_FW_OK) return v;

  /* Safety interlock: flashing remains disabled until hardware update protocol is verified */
  if (!verified_hardware_protocol) {
    return RW5_FW_ERR_FLASH_LOCKED_UNVERIFIED;
  }
  return RW5_FW_ERR_FLASH_LOCKED_UNVERIFIED;
}
