#include "rw5_ui_lvgl.h"
#include <math.h>

/* Axial-ring spiral coordinates for Honeycomb Launcher on 432x514 LTALM057 */
static const int8_t HEX_RING_OFFSETS[19][2] = {
  {0, 0},
  {1, 0}, {0, 1}, {-1, 1}, {-1, 0}, {0, -1}, {1, -1},
  {2, 0}, {1, 1}, {0, 2}, {-1, 2}, {-2, 2}, {-2, 1},
  {-2, 0}, {-1, -1}, {0, -2}, {1, -2}, {2, -2}, {2, -1}
};

void rw5_ui_compute_honeycomb_slot(int index, int total, float pan_x,
                                     float pan_y, rw5_hex_slot_t *out_slot) {
  if (!out_slot || index < 0 || index >= total) return;
  int slot = index % 19;
  int q = HEX_RING_OFFSETS[slot][0];
  int r = HEX_RING_OFFSETS[slot][1];

  const float hex_radius = 44.0f;
  float px = hex_radius * (1.73205f * (float)q + 0.866025f * (float)r) + pan_x;
  float py = hex_radius * (1.5f * (float)r) + pan_y;

  float dist = sqrtf(px * px + py * py);
  float norm = dist / 215.0f;
  if (norm > 1.0f) norm = 1.0f;

  float scale = 1.08f - 0.54f * (norm * norm);
  if (scale < 0.45f) scale = 0.45f;

  float opacity = 1.0f - 0.65f * (norm * norm);
  if (opacity < 0.25f) opacity = 0.25f;

  out_slot->x = (int16_t)(RW5_DISP_WIDTH / 2 + (int)lroundf(px));
  out_slot->y = (int16_t)(RW5_DISP_HEIGHT / 2 + (int)lroundf(py));
  out_slot->scale = scale;
  out_slot->opacity = opacity;
}

uint32_t rw5_ui_glass_blend_argb(uint32_t bg_rgb, uint32_t tint_rgb,
                                 uint8_t alpha) {
  uint32_t inv = 255u - alpha;
  uint32_t r = (((bg_rgb >> 16) & 0xFFu) * inv + ((tint_rgb >> 16) & 0xFFu) * alpha) / 255u;
  uint32_t g = (((bg_rgb >> 8) & 0xFFu) * inv + ((tint_rgb >> 8) & 0xFFu) * alpha) / 255u;
  uint32_t b = ((bg_rgb & 0xFFu) * inv + (tint_rgb & 0xFFu) * alpha) / 255u;
  return 0xFF000000u | (r << 16) | (g << 8) | b;
}
