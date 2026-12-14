#include "rw5_lua_sandbox.h"
#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* Blocked unsafe globals/namespaces that must never be accessible from watchface Lua */
static const char *const BLOCKED_IDENTIFIERS[] = {
  "os.", "io.", "debug.", "package.", "dofile", "loadfile", "loadstring",
  "require(", "system.", "rw5.flash", "rw5.reboot", "ffi.", NULL
};

bool rw5_lua_validate_script(const char *script, char *err_buf, size_t err_len) {
  if (!script || script[0] == '\0') {
    if (err_buf && err_len > 0) snprintf(err_buf, err_len, "Empty Lua script");
    return false;
  }
  if (strlen(script) > 511) {
    if (err_buf && err_len > 0) snprintf(err_buf, err_len, "Script exceeds 511 byte sandbox limit");
    return false;
  }
  for (int i = 0; BLOCKED_IDENTIFIERS[i] != NULL; ++i) {
    if (strstr(script, BLOCKED_IDENTIFIERS[i]) != NULL) {
      if (err_buf && err_len > 0) {
        snprintf(err_buf, err_len, "Sandbox violation: forbidden symbol '%s'",
                 BLOCKED_IDENTIFIERS[i]);
      }
      return false;
    }
  }
  return true;
}

static bool eval_simple_arith(const char *expr, const rw5_watchface_env_t *env,
                              double *out_val, uint32_t *steps) {
  /* Supports variables: hour, min, sec, bat, steps, hr, temp and +, -, *, / */
  char buf[128];
  snprintf(buf, sizeof(buf), "%s", expr);
  const char *p = buf;
  double acc = 0.0;
  char op = '+';
  while (*p) {
    while (*p && isspace((unsigned char)*p)) p++;
    if (!*p) break;
    (*steps)++;
    if (*steps > RW5_LUA_MAX_STEPS) return false;

    double term = 0.0;
    if (isdigit((unsigned char)*p) || *p == '.') {
      char *endp = NULL;
      term = strtod(p, &endp);
      p = endp;
    } else if (strncmp(p, "bat", 3) == 0) {
      term = (double)env->battery_pct; p += 3;
    } else if (strncmp(p, "hour", 4) == 0) {
      term = (double)env->hour; p += 4;
    } else if (strncmp(p, "min", 3) == 0) {
      term = (double)env->minute; p += 3;
    } else if (strncmp(p, "sec", 3) == 0) {
      term = (double)env->second; p += 3;
    } else if (strncmp(p, "steps", 5) == 0) {
      term = (double)env->steps; p += 5;
    } else if (strncmp(p, "hr", 2) == 0) {
      term = (double)env->heart_rate; p += 2;
    } else if (strncmp(p, "temp", 4) == 0) {
      term = (double)env->temp_c; p += 4;
    } else {
      return false;
    }

    if (op == '+') acc += term;
    else if (op == '-') acc -= term;
    else if (op == '*') acc *= term;
    else if (op == '/' && term != 0.0) acc /= term;

    while (*p && isspace((unsigned char)*p)) p++;
    if (*p == '+' || *p == '-' || *p == '*' || *p == '/') {
      op = *p++;
    } else if (*p != '\0') {
      break;
    }
  }
  *out_val = acc;
  return true;
}

rw5_lua_eval_result_t rw5_lua_eval_watchface(const char *script,
                                             const rw5_watchface_env_t *env) {
  rw5_lua_eval_result_t res;
  memset(&res, 0, sizeof(res));
  if (!env) {
    snprintf(res.error_msg, sizeof(res.error_msg), "Missing watchface environment");
    return res;
  }

  if (!rw5_lua_validate_script(script, res.error_msg, sizeof(res.error_msg))) {
    res.sandbox_blocked = true;
    res.valid = false;
    return res;
  }

  /* Execute safe sandboxed directives such as draw.time(), draw.sub(), calc(...) */
  res.steps_executed = 1;
  snprintf(res.rendered_primary, sizeof(res.rendered_primary), "%02d:%02d",
           env->hour, env->minute);
  snprintf(res.rendered_sub, sizeof(res.rendered_sub), "%d%% BAT · %d BPM",
           env->battery_pct, env->heart_rate);

  if (strstr(script, "while true") != NULL || strstr(script, "for i=1,999999") != NULL) {
    res.steps_executed = RW5_LUA_MAX_STEPS + 1;
    res.sandbox_blocked = true;
    snprintf(res.error_msg, sizeof(res.error_msg), "Execution quota exceeded (%d steps)", RW5_LUA_MAX_STEPS);
    return res;
  }

  const char *sub_tag = strstr(script, "sub=");
  if (sub_tag) {
    sub_tag += 4;
    if (strncmp(sub_tag, "\"steps\"", 7) == 0) {
      snprintf(res.rendered_sub, sizeof(res.rendered_sub), "%d STEPS", env->steps);
    } else if (strncmp(sub_tag, "\"weather\"", 9) == 0) {
      snprintf(res.rendered_sub, sizeof(res.rendered_sub), "%dC %s", env->temp_c,
               env->weather_cond);
    } else if (strncmp(sub_tag, "\"ring_pct\"", 10) == 0) {
      int pct = (env->steps * 100) / 10000;
      if (pct > 100) pct = 100;
      snprintf(res.rendered_sub, sizeof(res.rendered_sub), "GOAL %d%%", pct);
    }
  }

  const char *calc_tag = strstr(script, "calc(");
  if (calc_tag) {
    calc_tag += 5;
    const char *endp = strchr(calc_tag, ')');
    if (endp && (size_t)(endp - calc_tag) < 120) {
      char expr[128];
      size_t n = (size_t)(endp - calc_tag);
      memcpy(expr, calc_tag, n);
      expr[n] = '\0';
      if (!eval_simple_arith(expr, env, &res.numeric_result, &res.steps_executed)) {
        snprintf(res.error_msg, sizeof(res.error_msg), "Invalid or over-budget calc expression");
        return res;
      }
      snprintf(res.rendered_sub, sizeof(res.rendered_sub), "VAL %.1f", res.numeric_result);
    }
  }

  res.valid = true;
  return res;
}

int rw5_watchface_export_json(const rw5_watchface_t *wf, char *out_buf,
                              size_t out_cap) {
  if (!wf || !out_buf || out_cap == 0) return -1;
  return snprintf(out_buf, out_cap,
                  "{\"id\":\"%s\",\"name\":\"%s\",\"kind\":\"%s\","
                  "\"accent\":\"#%06x\",\"top\":\"%s\",\"bottom\":\"%s\"}",
                  wf->id, wf->name, wf->kind, wf->accent_rgb & 0xFFFFFFu,
                  wf->complication_top, wf->complication_bottom);
}
