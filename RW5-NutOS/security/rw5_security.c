#include "rw5_security.h"
#include <stdio.h>
#include <string.h>

static void log_audit(rw5_security_ctx_t *ctx, const char *actor,
                      const char *action, bool allowed) {
  if (!ctx) return;
  rw5_audit_entry_t *e = &ctx->audit[ctx->audit_head % RW5_AUDIT_RING_SIZE];
  e->seq = ++ctx->audit_seq;
  snprintf(e->actor, sizeof(e->actor), "%s", actor ? actor : "unknown");
  snprintf(e->action, sizeof(e->action), "%s", action ? action : "op");
  e->allowed = allowed;
  ctx->audit_head = (ctx->audit_head + 1) % RW5_AUDIT_RING_SIZE;
}

static rw5_app_security_t *find_app(rw5_security_ctx_t *ctx, const char *app_id) {
  if (!ctx || !app_id) return NULL;
  for (size_t i = 0; i < ctx->app_count; ++i) {
    if (strcmp(ctx->apps[i].app_id, app_id) == 0) {
      return &ctx->apps[i];
    }
  }
  return NULL;
}

void rw5_security_init(rw5_security_ctx_t *ctx) {
  if (!ctx) return;
  memset(ctx, 0, sizeof(*ctx));
  ctx->admin_unlocked = false;
  log_audit(ctx, "kernel", "security_init", true);
}

bool rw5_security_register_app(rw5_security_ctx_t *ctx, const char *app_id,
                               rw5_role_t role, uint32_t requested_mask) {
  if (!ctx || !app_id || app_id[0] == '\0') return false;
  rw5_app_security_t *existing = find_app(ctx, app_id);
  if (existing) {
    existing->role = role;
    existing->requested_mask = requested_mask;
    return true;
  }
  if (ctx->app_count >= RW5_MAX_APP_GRANTS) return false;

  rw5_app_security_t *entry = &ctx->apps[ctx->app_count++];
  memset(entry, 0, sizeof(*entry));
  snprintf(entry->app_id, sizeof(entry->app_id), "%s", app_id);
  entry->role = role;
  entry->requested_mask = requested_mask;
  /* Non-system third-party apps start with zero privileged grants */
  if (role == RW5_ROLE_SYSTEM) {
    entry->granted_mask = requested_mask & (RW5_PERM_TIME | RW5_PERM_BATTERY |
                                            RW5_PERM_SENSORS | RW5_PERM_NOTIFICATIONS);
  } else {
    entry->granted_mask = 0;
  }
  log_audit(ctx, app_id, "register_app", true);
  return true;
}

bool rw5_security_prompt_grant(rw5_security_ctx_t *ctx, const char *app_id,
                               uint32_t perm_bit, bool user_approved) {
  rw5_app_security_t *app = find_app(ctx, app_id);
  if (!app) return false;

  /* Admin-only permissions require admin_unlocked and explicit approval */
  uint32_t admin_only = RW5_PERM_SYSTEM_REBOOT | RW5_PERM_DEV_TERMINAL;
  if ((perm_bit & admin_only) &&
      (!ctx->admin_unlocked || app->role != RW5_ROLE_ADMIN)) {
    app->violation_count++;
    log_audit(ctx, app_id, "grant_denied_admin_required", false);
    return false;
  }

  if (!user_approved) {
    log_audit(ctx, app_id, "grant_declined_by_user", false);
    return false;
  }

  app->granted_mask |= perm_bit;
  log_audit(ctx, app_id, "grant_approved", true);
  return true;
}

bool rw5_security_revoke(rw5_security_ctx_t *ctx, const char *app_id,
                         uint32_t perm_bit) {
  rw5_app_security_t *app = find_app(ctx, app_id);
  if (!app) return false;
  app->granted_mask &= ~perm_bit;
  log_audit(ctx, app_id, "perm_revoked", true);
  return true;
}

bool rw5_security_check(rw5_security_ctx_t *ctx, const char *app_id,
                        uint32_t perm_bit) {
  rw5_app_security_t *app = find_app(ctx, app_id);
  if (!app) {
    log_audit(ctx, app_id, "check_unknown_app", false);
    return false;
  }
  if (app->isolated_crashed) {
    log_audit(ctx, app_id, "check_blocked_crashed", false);
    return false;
  }
  bool ok = (app->granted_mask & perm_bit) == perm_bit;
  if (!ok) {
    app->violation_count++;
    log_audit(ctx, app_id, "perm_check_denied", false);
  }
  return ok;
}

void rw5_security_set_admin_unlock(rw5_security_ctx_t *ctx, bool unlocked) {
  if (!ctx) return;
  ctx->admin_unlocked = unlocked;
  log_audit(ctx, "user", unlocked ? "admin_unlock" : "admin_lock", true);
}

void rw5_security_mark_crash(rw5_security_ctx_t *ctx, const char *app_id) {
  rw5_app_security_t *app = find_app(ctx, app_id);
  if (!app) return;
  app->isolated_crashed = true;
  log_audit(ctx, app_id, "crash_isolated", true);
}

uint32_t rw5_security_parse_perm_string(const char *perm_name) {
  if (!perm_name) return 0;
  if (strcmp(perm_name, "hapjs.permission.DEVICE_INFO") == 0)
    return RW5_PERM_TIME | RW5_PERM_BATTERY;
  if (strcmp(perm_name, "hapjs.permission.SENSOR") == 0)
    return RW5_PERM_SENSORS;
  if (strcmp(perm_name, "hapjs.permission.STORAGE") == 0)
    return RW5_PERM_STORAGE;
  if (strcmp(perm_name, "hapjs.permission.BLUETOOTH") == 0)
    return RW5_PERM_BLE_TRANSFER;
  if (strcmp(perm_name, "hapjs.permission.NOTIFICATION") == 0)
    return RW5_PERM_NOTIFICATIONS;
  return 0;
}
