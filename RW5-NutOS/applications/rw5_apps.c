#include "rw5_apps.h"
#include <stdio.h>
#include <string.h>

static const rw5_app_meta_t NATIVE_APPS[RW5_APP_COUNT] = {
  {"Alarm", "Time", false},
  {"Timer", "Time", false},
  {"Stopwatch", "Time", false},
  {"Calendar", "Productivity", false},
  {"Weather", "Lifestyle", false},
  {"Calculator", "Utilities", false},
  {"Music", "Media", false},
  {"Activity", "Health", false},
  {"Exercises", "Fitness", false},
  {"Maps", "Navigation", false},
  {"Settings", "System", false},
  {"Notes", "Productivity", false},
  {"Files", "System", false},
  {"SysMonitor", "Diagnostics", false},
  {"Terminal", "Developer", true},
  {"Watchfaces", "Personalize", false},
  {"RPK Manager", "Ecosystem", false},
  {"Firmware", "System", true},
  {"Bluetooth", "Connectivity", false},
  {"Notifications", "Comms", false}
};

void rw5_apps_init_state(rw5_system_state_t *st) {
  if (!st) return;
  memset(st, 0, sizeof(*st));
  st->timer_remaining_sec = 300;
  snprintf(st->calc_display, sizeof(st->calc_display), "0");
  st->brightness_pct = 75;
  st->battery_pct = 86;
  st->steps = 6840;
  st->active_kcal = 420;
  st->stand_hours = 9;
  st->alarms[0] = (rw5_alarm_entry_t){6, 45, "Morning Walk", true};
  st->alarms[1] = (rw5_alarm_entry_t){8, 15, "Standup", false};
  st->alarm_count = 2;
  snprintf(st->workout.mode, sizeof(st->workout.mode), "Walk");
  st->workout.lat = 31.6295;
  st->workout.lng = -7.9811;
  st->workout.heart_rate = 72;
}

const rw5_app_meta_t *rw5_apps_get_meta(rw5_native_app_id_t id) {
  if (id < 0 || id >= RW5_APP_COUNT) return NULL;
  return &NATIVE_APPS[id];
}

void rw5_apps_tick_100ms(rw5_system_state_t *st) {
  if (!st) return;
  if (st->stopwatch_running) {
    st->stopwatch_ms += 100;
  }
  static uint8_t sub_sec = 0;
  if (st->timer_running && st->timer_remaining_sec > 0) {
    sub_sec++;
    if (sub_sec >= 10) {
      sub_sec = 0;
      st->timer_remaining_sec--;
      if (st->timer_remaining_sec == 0) {
        st->timer_running = false;
      }
    }
  } else {
    sub_sec = 0;
  }
}

double rw5_calc_eval_binary(double a, char op, double b, bool *ok) {
  if (ok) *ok = true;
  switch (op) {
    case '+': return a + b;
    case '-': return a - b;
    case '*': return a * b;
    case '/':
      if (b == 0.0) {
        if (ok) *ok = false;
        return 0.0;
      }
      return a / b;
    default:
      if (ok) *ok = false;
      return 0.0;
  }
}

bool rw5_apps_add_alarm(rw5_system_state_t *st, uint8_t hour, uint8_t minute,
                        const char *label) {
  if (!st || hour > 23 || minute > 59 || st->alarm_count >= 8) return false;
  rw5_alarm_entry_t *e = &st->alarms[st->alarm_count++];
  e->hour = hour;
  e->minute = minute;
  snprintf(e->label, sizeof(e->label), "%.31s", label && label[0] ? label : "Watch Alarm");
  e->enabled = true;
  return true;
}
