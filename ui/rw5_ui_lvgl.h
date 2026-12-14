#ifndef RW5_UI_LVGL_H
#define RW5_UI_LVGL_H

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define RW5_DISP_WIDTH 432
#define RW5_DISP_HEIGHT 514

typedef enum {
  RW5_SCREEN_BOOT = 0,
  RW5_SCREEN_LOCK,
  RW5_SCREEN_WATCHFACE,
  RW5_SCREEN_HONEYCOMB,
  RW5_SCREEN_LIST_LAUNCHER,
  RW5_SCREEN_CONTROL_CENTER,
  RW5_SCREEN_NOTIFICATIONS,
  RW5_SCREEN_SMART_STACK,
  RW5_SCREEN_APP,
  RW5_SCREEN_RECOVERY
} rw5_screen_id_t;

typedef struct {
  int16_t x;
  int16_t y;
  float scale;
  float opacity;
} rw5_hex_slot_t;

void rw5_ui_compute_honeycomb_slot(int index, int total, float pan_x,
                                     float pan_y, rw5_hex_slot_t *out_slot);
uint32_t rw5_ui_glass_blend_argb(uint32_t bg_rgb, uint32_t tint_rgb,
                                 uint8_t alpha);

#ifdef __cplusplus
}
#endif

#endif /* RW5_UI_LVGL_H */
