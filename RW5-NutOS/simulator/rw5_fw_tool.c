#include "../firmware/rw5_fw_verify.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static int pack_fw(const char *in_bin, const char *out_rw5fw, const char *version) {
  FILE *fin = fopen(in_bin, "rb");
  if (!fin) {
    fprintf(stderr, "Cannot open input binary: %s\n", in_bin);
    return 1;
  }
  fseek(fin, 0, SEEK_END);
  long sz = ftell(fin);
  fseek(fin, 0, SEEK_SET);
  if (sz <= 0 || sz > 16 * 1024 * 1024) {
    fclose(fin);
    fprintf(stderr, "Invalid binary size: %ld\n", sz);
    return 1;
  }
  uint8_t *buf = (uint8_t *)malloc((size_t)sz);
  if (!buf) {
    fclose(fin);
    return 1;
  }
  if (fread(buf, 1, (size_t)sz, fin) != (size_t)sz) {
    free(buf);
    fclose(fin);
    return 1;
  }
  fclose(fin);

  rw5_fw_header_t hdr;
  memset(&hdr, 0, sizeof(hdr));
  hdr.magic = RW5_FW_MAGIC;
  snprintf(hdr.model, sizeof(hdr.model), "M2462W1");
  snprintf(hdr.soc, sizeof(hdr.soc), "BES2700iBP");
  snprintf(hdr.version, sizeof(hdr.version), "%.23s", version);
  hdr.payload_size = (uint32_t)sz;
  rw5_sha256(buf, (size_t)sz, hdr.sha256);

  FILE *fout = fopen(out_rw5fw, "wb");
  if (!fout) {
    free(buf);
    fprintf(stderr, "Cannot open output firmware file: %s\n", out_rw5fw);
    return 1;
  }
  fwrite(&hdr, 1, sizeof(hdr), fout);
  fwrite(buf, 1, (size_t)sz, fout);
  fclose(fout);

  char hex[65];
  rw5_sha256_hex(hdr.sha256, hex);
  printf("Packaged %s (%u bytes payload) -> %s\nSHA256=%s\n",
         in_bin, hdr.payload_size, out_rw5fw, hex);
  free(buf);
  return 0;
}

static int verify_fw(const char *rw5fw_path) {
  FILE *f = fopen(rw5fw_path, "rb");
  if (!f) {
    fprintf(stderr, "Cannot open firmware file: %s\n", rw5fw_path);
    return 1;
  }
  rw5_fw_header_t hdr;
  if (fread(&hdr, 1, sizeof(hdr), f) != sizeof(hdr)) {
    fclose(f);
    fprintf(stderr, "Truncated header\n");
    return 1;
  }
  uint8_t *buf = (uint8_t *)malloc(hdr.payload_size > 0 ? hdr.payload_size : 1);
  if (!buf) {
    fclose(f);
    return 1;
  }
  size_t got = fread(buf, 1, hdr.payload_size, f);
  fclose(f);

  rw5_fw_status_t st = rw5_fw_validate_image(&hdr, buf, got);
  char hex[65];
  rw5_sha256_hex(hdr.sha256, hex);
  free(buf);
  if (st != RW5_FW_OK) {
    fprintf(stderr, "Firmware verify FAILED: status=%d\n", (int)st);
    return 2;
  }
  printf("VERIFIED OK: target=%s soc=%s ver=%s bytes=%u sha256=%s\n",
         hdr.model, hdr.soc, hdr.version, hdr.payload_size, hex);
  return 0;
}

int main(int argc, char **argv) {
  if (argc >= 5 && strcmp(argv[1], "--pack") == 0) {
    return pack_fw(argv[2], argv[3], argv[4]);
  }
  if (argc >= 3 && strcmp(argv[1], "--verify") == 0) {
    return verify_fw(argv[2]);
  }
  printf("Usage:\n  rw5_fw_tool --pack <in.bin> <out.rw5fw> <version>\n"
         "  rw5_fw_tool --verify <image.rw5fw>\n");
  return 1;
}
