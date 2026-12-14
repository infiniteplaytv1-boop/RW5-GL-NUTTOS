#include "../firmware/rw5_fw_verify.h"
#include <stdio.h>

/*
 * RW5-NutOS Recovery Interface
 * Non-destructive diagnostics, log export, RPK cache wipe, and bootloader-safe reboot.
 */

typedef enum {
  RW5_REC_DIAGNOSTICS = 0,
  RW5_REC_WIPE_RPK_CACHE = 1,
  RW5_REC_RESTORE_WATCHFACE_DEFAULTS = 2,
  RW5_REC_BOOT_NORMAL = 3
} rw5_recovery_action_t;

const char *rw5_recovery_describe_action(rw5_recovery_action_t act) {
  switch (act) {
    case RW5_REC_DIAGNOSTICS:
      return "Run display, touch, PSRAM, and SHA-256 self-check";
    case RW5_REC_WIPE_RPK_CACHE:
      return "Clear third-party RPK cache (preserves user & factory partitions)";
    case RW5_REC_RESTORE_WATCHFACE_DEFAULTS:
      return "Reset active watchface to safe built-in digital face";
    case RW5_REC_BOOT_NORMAL:
      return "Exit recovery mode without touching bootloader";
    default:
      return "Unknown action";
  }
}
