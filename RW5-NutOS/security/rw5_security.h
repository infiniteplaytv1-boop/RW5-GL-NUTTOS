#ifndef RW5_SECURITY_H
#define RW5_SECURITY_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef enum {
  RW5_ROLE_USER = 0,
  RW5_ROLE_SYSTEM = 1,
  RW5_ROLE_ADMIN = 2
} rw5_role_t;

typedef enum {
  RW5_PERM_TIME = 1 << 0,
  RW5_PERM_BATTERY = 1 << 1,
  RW5_PERM_SENSORS = 1 << 2,
  RW5_PERM_STORAGE = 1 << 3,
  RW5_PERM_BLE_TRANSFER = 1 << 4,
  RW5_PERM_NOTIFICATIONS = 1 << 5,
  RW5_PERM_SETTINGS_WRITE = 1 << 6,
  RW5_PERM_SYSTEM_REBOOT = 1 << 7,
  RW5_PERM_DEV_TERMINAL = 1 << 8
} rw5_permission_bit_t;

#define RW5_MAX_APP_GRANTS 32
#define RW5_AUDIT_RING_SIZE 64

typedef struct {
  char app_id[64];
  rw5_role_t role;
  uint32_t granted_mask;
  uint32_t requested_mask;
  bool isolated_crashed;
  uint32_t violation_count;
} rw5_app_security_t;

typedef struct {
  uint32_t seq;
  char actor[32];
  char action[48];
  bool allowed;
} rw5_audit_entry_t;

typedef struct {
  rw5_app_security_t apps[RW5_MAX_APP_GRANTS];
  size_t app_count;
  rw5_audit_entry_t audit[RW5_AUDIT_RING_SIZE];
  size_t audit_head;
  uint32_t audit_seq;
  bool admin_unlocked;
} rw5_security_ctx_t;

void rw5_security_init(rw5_security_ctx_t *ctx);
bool rw5_security_register_app(rw5_security_ctx_t *ctx, const char *app_id,
                               rw5_role_t role, uint32_t requested_mask);
bool rw5_security_prompt_grant(rw5_security_ctx_t *ctx, const char *app_id,
                               uint32_t perm_bit, bool user_approved);
bool rw5_security_revoke(rw5_security_ctx_t *ctx, const char *app_id,
                         uint32_t perm_bit);
bool rw5_security_check(rw5_security_ctx_t *ctx, const char *app_id,
                        uint32_t perm_bit);
void rw5_security_set_admin_unlock(rw5_security_ctx_t *ctx, bool unlocked);
void rw5_security_mark_crash(rw5_security_ctx_t *ctx, const char *app_id);
uint32_t rw5_security_parse_perm_string(const char *perm_name);

#ifdef __cplusplus
}
#endif

#endif /* RW5_SECURITY_H */
