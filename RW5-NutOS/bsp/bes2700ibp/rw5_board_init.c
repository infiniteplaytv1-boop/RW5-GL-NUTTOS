#include <stdint.h>
#include <stdbool.h>

/*
 * BES2700iBP Board Support Initialization for Redmi Watch 5 Global (M2462W1)
 * Preserves Xiaomi factory bootloader, calibration, radio NV, and recovery regions.
 */

typedef struct {
  const char *model;
  const char *soc;
  uint16_t disp_w;
  uint16_t disp_h;
  bool dsi_verified;
  bool flash_layout_verified;
} rw5_bsp_info_t;

static const rw5_bsp_info_t RW5_BSP_INFO = {
  .model = "M2462W1",
  .soc = "BES2700iBP",
  .disp_w = 432,
  .disp_h = 514,
  .dsi_verified = false,
  .flash_layout_verified = false
};

extern int ltalm057_dsi_probe(void);
extern int rw5_touch_i2c_probe(void);

const rw5_bsp_info_t *rw5_bsp_get_info(void) {
  return &RW5_BSP_INFO;
}

int rw5_board_early_init(void) {
  /* Clocks, STAR-MC1 MPU regions, and PSRAM init depend on verified BES2700iBP OTP/flash config */
  int disp_rc = ltalm057_dsi_probe();
  int touch_rc = rw5_touch_i2c_probe();
  if (disp_rc != 0 || touch_rc != 0) {
    return -1;
  }
  return 0;
}
