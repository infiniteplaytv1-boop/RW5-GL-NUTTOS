#ifndef RW5_JS_RUNTIME_H
#define RW5_JS_RUNTIME_H

#include "../security/rw5_security.h"
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef enum {
  RW5_JS_STATE_IDLE = 0,
  RW5_JS_STATE_INIT = 1,
  RW5_JS_STATE_READY = 2,
  RW5_JS_STATE_SHOWN = 3,
  RW5_JS_STATE_HIDDEN = 4,
  RW5_JS_STATE_DESTROYED = 5,
  RW5_JS_STATE_CRASHED = 6
} rw5_js_lifecycle_t;

typedef struct {
  char package_id[64];
  rw5_js_lifecycle_t state;
  uint32_t heap_limit_bytes;
  uint32_t heap_used_bytes;
  uint32_t timeout_ms;
  uint32_t last_exec_ms;
  char last_error[96];
} rw5_js_vm_t;

void rw5_js_vm_init(rw5_js_vm_t *vm, const char *package_id,
                    uint32_t heap_limit_bytes, uint32_t timeout_ms);
bool rw5_js_dispatch_lifecycle(rw5_js_vm_t *vm, rw5_js_lifecycle_t next_state);
bool rw5_js_exec_script(rw5_js_vm_t *vm, rw5_security_ctx_t *sec,
                        const char *js_source, uint32_t simulated_cost_ms);
const char *rw5_js_vela_api_status(const char *module_name);

#ifdef __cplusplus
}
#endif

#endif /* RW5_JS_RUNTIME_H */
