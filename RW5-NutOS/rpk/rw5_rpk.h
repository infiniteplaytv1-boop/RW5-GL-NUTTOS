#ifndef RW5_RPK_H
#define RW5_RPK_H

#include "../security/rw5_security.h"
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define RW5_MAX_RPK_APPS 16
#define RW5_MAX_PERMS_PER_APP 8

typedef struct {
  char package[64];
  char name[48];
  char version_name[24];
  int version_code;
  int min_api_level;
  int design_width;
  char entry_page[48];
  char device_types[64];
  char permissions[RW5_MAX_PERMS_PER_APP][48];
  size_t permission_count;
  uint32_t permission_mask;
  char sha256_hex[65];
  uint32_t size_bytes;
  bool valid;
  char validation_error[96];
} rw5_rpk_manifest_t;

typedef struct {
  rw5_rpk_manifest_t installed[RW5_MAX_RPK_APPS];
  size_t count;
} rw5_rpk_registry_t;

bool rw5_rpk_parse_manifest(const char *json_str, const uint8_t *pkg_bytes,
                            size_t pkg_len, rw5_rpk_manifest_t *out_manifest);
void rw5_rpk_registry_init(rw5_rpk_registry_t *reg);
bool rw5_rpk_install(rw5_rpk_registry_t *reg, rw5_security_ctx_t *sec,
                     const rw5_rpk_manifest_t *manifest, bool user_confirmed);
bool rw5_rpk_uninstall(rw5_rpk_registry_t *reg, const char *package_id);
const rw5_rpk_manifest_t *rw5_rpk_find(const rw5_rpk_registry_t *reg,
                                       const char *package_id);

#ifdef __cplusplus
}
#endif

#endif /* RW5_RPK_H */
