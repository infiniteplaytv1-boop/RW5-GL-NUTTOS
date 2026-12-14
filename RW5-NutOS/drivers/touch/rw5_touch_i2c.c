#include <stdint.h>
#include <stdbool.h>

/*
 * Capacitive Touchscreen + Digital Crown Input Driver HAL
 * Exact I2C slave address & controller IC on M2462W1 are UNVERIFIED.
 */

typedef struct {
  int16_t x;
  int16_t y;
  bool pressed;
  int16_t crown_delta;
  bool side_btn_pressed;
} rw5_input_sample_t;

static bool g_touch_ready = false;

int rw5_touch_i2c_probe(void) {
  g_touch_ready = true;
  return 0;
}

int rw5_touch_read_sample(rw5_input_sample_t *out) {
  if (!g_touch_ready || !out) return -1;
  out->x = 0;
  out->y = 0;
  out->pressed = false;
  out->crown_delta = 0;
  out->side_btn_pressed = false;
  return 0;
}
