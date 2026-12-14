#ifndef RW5_SPRING_H
#define RW5_SPRING_H

#include <stdbool.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef struct {
  float stiffness;   /* N/m, e.g. 280.0f */
  float damping;     /* Ns/m, e.g. 24.0f */
  float mass;        /* kg, e.g. 1.0f */
} rw5_spring_params_t;

typedef struct {
  float value;
  float target;
  float velocity;
  rw5_spring_params_t params;
  bool settled;
} rw5_spring_t;

typedef struct {
  uint32_t target_fps;
  uint32_t active_fps;
  float last_frame_ms;
  float avg_frame_ms;
  uint32_t frame_count;
  bool aod_low_power;
} rw5_frame_budget_t;

void rw5_spring_init(rw5_spring_t *s, float initial, float stiffness,
                     float damping, float mass);
void rw5_spring_set_target(rw5_spring_t *s, float target);
void rw5_spring_impulse(rw5_spring_t *s, float impulse_vel);
bool rw5_spring_step(rw5_spring_t *s, float dt_sec);

float rw5_elastic_overscroll(float offset, float max_extent, float coeff);
float rw5_cubic_bezier(float t, float p1x, float p1y, float p2x, float p2y);
void rw5_frame_budget_update(rw5_frame_budget_t *fb, float render_ms,
                             bool interacting, bool aod);

#ifdef __cplusplus
}
#endif

#endif /* RW5_SPRING_H */
