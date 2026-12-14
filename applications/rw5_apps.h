#ifndef RW5_APPS_H
#define RW5_APPS_H

#include <stdbool.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef enum {
  RW5_APP_ALARM = 0,
  RW5_APP_TIMER,
  RW5_APP_STOPWATCH,
  RW5_APP_CALENDAR,
  RW5_APP_WEATHER,
  RW5_APP_CALCULATOR,
  RW5_APP_MUSIC,
  RW5_APP_ACTIVITY,
  RW5_APP_EXERCISES,
  RW5_APP_MAPS,
  RW5_APP_SETTINGS,
  RW5_APP_NOTES,
  RW5_APP_FILE_MANAGER,
  RW5_APP_SYSTEM_MONITOR,
  RW5_APP_DEV_TERMINAL,
  RW5_APP_WATCHFACE_MGR,
  RW5_APP_RPK_MGR,
  RW5_APP_FIRMWARE_MGR,
  RW5_APP_BT_MGR,
  RW5_APP_NOTIF_MGR,
  RW5_APP_COUNT
} rw5_native_app_id_t;

typedef struct {
  char name[32];
  char category[20];
  bool requires_admin;
} rw5_app_meta_t;

typedef struct {
  uint8_t hour;
  uint8_t minute;
  char label[32];
  bool enabled;
} rw5_alarm_entry_t;

typedef struct {
  bool active;
  char mode[16]; /* Walk, Run, Hike, Cycle */
  uint32_t elapsed_sec;
  double distance_m;
  double lat;
  double lng;
  uint16_t heart_rate;
} rw5_workout_state_t;

typedef struct {
  uint32_t stopwatch_ms;
  bool stopwatch_running;
  uint32_t timer_remaining_sec;
  bool timer_running;
  double calc_accumulator;
  char calc_display[24];
  uint8_t brightness_pct;
  bool dnd_enabled;
  bool aod_enabled;
  bool battery_saver;
  bool dev_mode;
  uint8_t battery_pct;
  uint32_t steps;
  uint16_t active_kcal;
  uint16_t stand_hours;
  rw5_alarm_entry_t alarms[8];
  uint8_t alarm_count;
  rw5_workout_state_t workout;
} rw5_system_state_t;

void rw5_apps_init_state(rw5_system_state_t *st);
const rw5_app_meta_t *rw5_apps_get_meta(rw5_native_app_id_t id);
void rw5_apps_tick_100ms(rw5_system_state_t *st);
double rw5_calc_eval_binary(double a, char op, double b, bool *ok);
bool rw5_apps_add_alarm(rw5_system_state_t *st, uint8_t hour, uint8_t minute,
                        const char *label);

#ifdef __cplusplus
}
#endif

#endif /* RW5_APPS_H */
