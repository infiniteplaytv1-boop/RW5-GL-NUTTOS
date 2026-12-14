#ifndef RW5_LUA_SANDBOX_H
#define RW5_LUA_SANDBOX_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define RW5_LUA_MAX_STEPS 2048
#define RW5_LUA_MAX_STACK 64

typedef struct {
  int hour;
  int minute;
  int second;
  int battery_pct;
  int steps;
  int heart_rate;
  int temp_c;
  char weather_cond[24];
} rw5_watchface_env_t;

typedef struct {
  bool valid;
  bool sandbox_blocked;
  char error_msg[96];
  uint32_t steps_executed;
  char rendered_primary[64];
  char rendered_sub[64];
  double numeric_result;
} rw5_lua_eval_result_t;

typedef struct {
  char id[40];
  char name[48];
  char kind[16]; /* "digital" | "analog" | "dynamic" | "lua" */
  uint32_t accent_rgb;
  char complication_top[24];
  char complication_bottom[24];
  char lua_script[512];
} rw5_watchface_t;

bool rw5_lua_validate_script(const char *script, char *err_buf, size_t err_len);
rw5_lua_eval_result_t rw5_lua_eval_watchface(const char *script,
                                             const rw5_watchface_env_t *env);
int rw5_watchface_export_json(const rw5_watchface_t *wf, char *out_buf,
                              size_t out_cap);

#ifdef __cplusplus
}
#endif

#endif /* RW5_LUA_SANDBOX_H */
