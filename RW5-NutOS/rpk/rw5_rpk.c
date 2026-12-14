#include "rw5_rpk.h"
#include "../firmware/rw5_fw_verify.h"
#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static bool extract_json_string(const char *json, const char *key, char *out,
                                size_t cap) {
  char pat[64];
  snprintf(pat, sizeof(pat), "\"%s\"", key);
  const char *p = strstr(json, pat);
  if (!p) return false;
  p += strlen(pat);
  while (*p && (*p == ' ' || *p == '\t' || *p == ':' || *p == '\n' || *p == '\r')) p++;
  if (*p != '"') return false;
  p++;
  size_t i = 0;
  while (*p && *p != '"' && i + 1 < cap) {
    out[i++] = *p++;
  }
  out[i] = '\0';
  return i > 0;
}

static int extract_json_int(const char *json, const char *key, int fallback) {
  char pat[64];
  snprintf(pat, sizeof(pat), "\"%s\"", key);
  const char *p = strstr(json, pat);
  if (!p) return fallback;
  p += strlen(pat);
  while (*p && (*p == ' ' || *p == '\t' || *p == ':' || *p == '\n' || *p == '\r')) p++;
  if (!isdigit((unsigned char)*p) && *p != '-') return fallback;
  return atoi(p);
}

bool rw5_rpk_parse_manifest(const char *json_str, const uint8_t *pkg_bytes,
                            size_t pkg_len, rw5_rpk_manifest_t *out) {
  if (!out) return false;
  memset(out, 0, sizeof(*out));
  if (!json_str || json_str[0] == '\0') {
    snprintf(out->validation_error, sizeof(out->validation_error), "Empty manifest.json");
    return false;
  }

  if (!extract_json_string(json_str, "package", out->package, sizeof(out->package))) {
    snprintf(out->validation_error, sizeof(out->validation_error), "Missing 'package' field");
    return false;
  }
  if (!extract_json_string(json_str, "name", out->name, sizeof(out->name))) {
    snprintf(out->validation_error, sizeof(out->validation_error), "Missing 'name' field");
    return false;
  }
  if (!extract_json_string(json_str, "versionName", out->version_name,
                           sizeof(out->version_name))) {
    snprintf(out->version_name, sizeof(out->version_name), "1.0.0");
  }
  out->version_code = extract_json_int(json_str, "versionCode", 1);
  out->min_api_level = extract_json_int(json_str, "minAPILevel", 1);
  out->design_width = extract_json_int(json_str, "designWidth", 432);

  if (!extract_json_string(json_str, "entry", out->entry_page, sizeof(out->entry_page))) {
    snprintf(out->entry_page, sizeof(out->entry_page), "pages/index");
  }

  /* Verify target compatibility (watch deviceType or generic Vela) */
  if (strstr(json_str, "deviceTypeList") != NULL &&
      strstr(json_str, "\"watch\"") == NULL &&
      strstr(json_str, "\"band\"") == NULL) {
    snprintf(out->validation_error, sizeof(out->validation_error),
             "Unsupported deviceTypeList (requires watch)");
    return false;
  }
  snprintf(out->device_types, sizeof(out->device_types), "watch");

  /* Parse permissions array entries */
  const char *known_perms[] = {
    "hapjs.permission.DEVICE_INFO",
    "hapjs.permission.SENSOR",
    "hapjs.permission.STORAGE",
    "hapjs.permission.BLUETOOTH",
    "hapjs.permission.NOTIFICATION",
    NULL
  };
  for (int i = 0; known_perms[i] != NULL; ++i) {
    if (strstr(json_str, known_perms[i]) != NULL &&
        out->permission_count < RW5_MAX_PERMS_PER_APP) {
      snprintf(out->permissions[out->permission_count++], 48, "%s", known_perms[i]);
      out->permission_mask |= rw5_security_parse_perm_string(known_perms[i]);
    }
  }

  /* Compute SHA-256 over package bytes (or manifest string if host manifest-only) */
  uint8_t hash[32];
  if (pkg_bytes && pkg_len > 0) {
    rw5_sha256(pkg_bytes, pkg_len, hash);
    out->size_bytes = (uint32_t)pkg_len;
  } else {
    size_t jlen = strlen(json_str);
    rw5_sha256((const uint8_t *)json_str, jlen, hash);
    out->size_bytes = (uint32_t)jlen;
  }
  rw5_sha256_hex(hash, out->sha256_hex);

  out->valid = true;
  return true;
}

void rw5_rpk_registry_init(rw5_rpk_registry_t *reg) {
  if (!reg) return;
  memset(reg, 0, sizeof(*reg));
}

bool rw5_rpk_install(rw5_rpk_registry_t *reg, rw5_security_ctx_t *sec,
                     const rw5_rpk_manifest_t *manifest, bool user_confirmed) {
  if (!reg || !manifest || !manifest->valid) return false;
  if (!user_confirmed) return false;

  /* Update in place if package already exists */
  for (size_t i = 0; i < reg->count; ++i) {
    if (strcmp(reg->installed[i].package, manifest->package) == 0) {
      reg->installed[i] = *manifest;
      if (sec) {
        rw5_security_register_app(sec, manifest->package, RW5_ROLE_USER,
                                  manifest->permission_mask);
      }
      return true;
    }
  }
  if (reg->count >= RW5_MAX_RPK_APPS) return false;
  reg->installed[reg->count++] = *manifest;
  if (sec) {
    rw5_security_register_app(sec, manifest->package, RW5_ROLE_USER,
                              manifest->permission_mask);
    if (manifest->permission_mask != 0) {
      rw5_security_prompt_grant(sec, manifest->package,
                                manifest->permission_mask &
                                    (RW5_PERM_TIME | RW5_PERM_BATTERY | RW5_PERM_SENSORS),
                                true);
    }
  }
  return true;
}

bool rw5_rpk_uninstall(rw5_rpk_registry_t *reg, const char *package_id) {
  if (!reg || !package_id) return false;
  for (size_t i = 0; i < reg->count; ++i) {
    if (strcmp(reg->installed[i].package, package_id) == 0) {
      for (size_t j = i + 1; j < reg->count; ++j) {
        reg->installed[j - 1] = reg->installed[j];
      }
      reg->count--;
      return true;
    }
  }
  return false;
}

const rw5_rpk_manifest_t *rw5_rpk_find(const rw5_rpk_registry_t *reg,
                                       const char *package_id) {
  if (!reg || !package_id) return NULL;
  for (size_t i = 0; i < reg->count; ++i) {
    if (strcmp(reg->installed[i].package, package_id) == 0) {
      return &reg->installed[i];
    }
  }
  return NULL;
}
