#include "rw5_js_runtime.h"
#include <stdio.h>
#include <string.h>

void rw5_js_vm_init(rw5_js_vm_t *vm, const char *package_id,
                    uint32_t heap_limit_bytes, uint32_t timeout_ms) {
  if (!vm) return;
  memset(vm, 0, sizeof(*vm));
  snprintf(vm->package_id, sizeof(vm->package_id), "%s",
           package_id ? package_id : "unknown");
  vm->state = RW5_JS_STATE_IDLE;
  vm->heap_limit_bytes = (heap_limit_bytes > 0) ? heap_limit_bytes : (256u * 1024u);
  vm->timeout_ms = (timeout_ms > 0) ? timeout_ms : 250u;
}

bool rw5_js_dispatch_lifecycle(rw5_js_vm_t *vm, rw5_js_lifecycle_t next_state) {
  if (!vm || vm->state == RW5_JS_STATE_CRASHED) return false;
  vm->state = next_state;
  return true;
}

bool rw5_js_exec_script(rw5_js_vm_t *vm, rw5_security_ctx_t *sec,
                        const char *js_source, uint32_t simulated_cost_ms) {
  if (!vm || !js_source) return false;
  if (vm->state == RW5_JS_STATE_CRASHED) return false;

  vm->last_exec_ms = simulated_cost_ms;
  if (simulated_cost_ms > vm->timeout_ms) {
    vm->state = RW5_JS_STATE_CRASHED;
    snprintf(vm->last_error, sizeof(vm->last_error),
             "Watchdog timeout: %ums > %ums", simulated_cost_ms, vm->timeout_ms);
    if (sec) rw5_security_mark_crash(sec, vm->package_id);
    return false;
  }

  /* Check for uncaught throw / crash simulation or unsupported private Xiaomi API */
  if (strstr(js_source, "throw ") != NULL) {
    vm->state = RW5_JS_STATE_CRASHED;
    snprintf(vm->last_error, sizeof(vm->last_error), "Uncaught JS exception (isolated)");
    if (sec) rw5_security_mark_crash(sec, vm->package_id);
    return false;
  }

  if (strstr(js_source, "system.storage") != NULL && sec != NULL) {
    if (!rw5_security_check(sec, vm->package_id, RW5_PERM_STORAGE)) {
      snprintf(vm->last_error, sizeof(vm->last_error), "Permission denied: system.storage");
      return false;
    }
  }

  vm->heap_used_bytes = (uint32_t)(strlen(js_source) * 16u + 8192u);
  if (vm->heap_used_bytes > vm->heap_limit_bytes) {
    vm->state = RW5_JS_STATE_CRASHED;
    snprintf(vm->last_error, sizeof(vm->last_error), "Heap OOM isolated");
    if (sec) rw5_security_mark_crash(sec, vm->package_id);
    return false;
  }

  return true;
}

const char *rw5_js_vela_api_status(const char *module_name) {
  if (!module_name) return "unsupported";
  if (strcmp(module_name, "system.router") == 0) return "supported";
  if (strcmp(module_name, "system.device") == 0) return "supported";
  if (strcmp(module_name, "system.vibrator") == 0) return "supported";
  if (strcmp(module_name, "system.storage") == 0) return "supported";
  if (strcmp(module_name, "system.sensor") == 0) return "partial";
  if (strcmp(module_name, "system.fetch") == 0) return "requires_companion_relay";
  if (strcmp(module_name, "service.alipay") == 0) return "unsupported_proprietary";
  if (strcmp(module_name, "service.weixinpay") == 0) return "unsupported_proprietary";
  return "unsupported";
}
