#include "../animation/rw5_spring.h"
#include "../applications/rw5_apps.h"
#include "../firmware/rw5_fw_verify.h"
#include "../protocol/rw5_ble_protocol.h"
#include "../rpk/rw5_rpk.h"
#include "../runtime/rw5_js_runtime.h"
#include "../security/rw5_security.h"
#include "../ui/rw5_ui_lvgl.h"
#include "../watchfaces/rw5_lua_sandbox.h"

#include <stdio.h>
#include <string.h>

int main(int argc, char **argv) {
  if (argc >= 2 && strcmp(argv[1], "--info") == 0) {
    printf("RW5-NutOS Host Simulator CLI\n");
    printf("Target: Redmi Watch 5 Global (M2462W1) · SoC: BES2700iBP · Display: LTALM057 432x514\n");
    printf("Native Apps Registered: %d\n", RW5_APP_COUNT);
    for (int i = 0; i < RW5_APP_COUNT; ++i) {
      const rw5_app_meta_t *m = rw5_apps_get_meta((rw5_native_app_id_t)i);
      printf("  [%02d] %-14s (%s)%s\n", i + 1, m->name, m->category,
             m->requires_admin ? " [ADMIN]" : "");
    }
    return 0;
  }

  rw5_system_state_t sys;
  rw5_apps_init_state(&sys);
  rw5_frame_budget_t fb;
  memset(&fb, 0, sizeof(fb));
  rw5_frame_budget_update(&fb, 8.4f, true, false);
  printf("Host Simulator Ready | Active FPS Budget: %u Hz (avg %.2f ms/frame)\n",
         fb.active_fps, fb.avg_frame_ms);
  return 0;
}
