#include "rw5_spring.h"
#include <math.h>

void rw5_spring_init(rw5_spring_t *s, float initial, float stiffness,
                     float damping, float mass) {
  if (!s) return;
  s->value = initial;
  s->target = initial;
  s->velocity = 0.0f;
  s->params.stiffness = (stiffness > 1.0f) ? stiffness : 220.0f;
  s->params.damping = (damping > 0.1f) ? damping : 22.0f;
  s->params.mass = (mass > 0.05f) ? mass : 1.0f;
  s->settled = true;
}

void rw5_spring_set_target(rw5_spring_t *s, float target) {
  if (!s) return;
  s->target = target;
  if (fabsf(s->target - s->value) > 0.0005f || fabsf(s->velocity) > 0.0005f) {
    s->settled = false;
  }
}

void rw5_spring_impulse(rw5_spring_t *s, float impulse_vel) {
  if (!s) return;
  s->velocity += impulse_vel;
  s->settled = false;
}

/* Semi-implicit Euler integration in clamped substeps for stability up to 60Hz+ */
bool rw5_spring_step(rw5_spring_t *s, float dt_sec) {
  if (!s) return true;
  if (s->settled) return true;

  if (dt_sec <= 0.0f) return s->settled;
  if (dt_sec > 0.05f) dt_sec = 0.05f;

  const int substeps = 4;
  float h = dt_sec / (float)substeps;
  for (int i = 0; i < substeps; ++i) {
    float displacement = s->value - s->target;
    float spring_force = -s->params.stiffness * displacement;
    float damping_force = -s->params.damping * s->velocity;
    float accel = (spring_force + damping_force) / s->params.mass;
    s->velocity += accel * h;
    s->value += s->velocity * h;
  }

  if (fabsf(s->value - s->target) < 0.001f && fabsf(s->velocity) < 0.002f) {
    s->value = s->target;
    s->velocity = 0.0f;
    s->settled = true;
  }
  return s->settled;
}

float rw5_elastic_overscroll(float offset, float max_extent, float coeff) {
  if (max_extent <= 0.0f) return 0.0f;
  float sign = (offset < 0.0f) ? -1.0f : 1.0f;
  float abs_off = fabsf(offset);
  float c = (coeff > 0.0f) ? coeff : 0.55f;
  return sign * (1.0f - (1.0f / ((abs_off * c / max_extent) + 1.0f))) * max_extent;
}

static float bezier_sample(float t, float p1, float p2) {
  float u = 1.0f - t;
  return 3.0f * u * u * t * p1 + 3.0f * u * t * t * p2 + t * t * t;
}

float rw5_cubic_bezier(float t, float p1x, float p1y, float p2x, float p2y) {
  if (t <= 0.0f) return 0.0f;
  if (t >= 1.0f) return 1.0f;
  /* Binary search for parameter u such that Bx(u) == t */
  float lo = 0.0f, hi = 1.0f, u = t;
  for (int i = 0; i < 12; ++i) {
    u = 0.5f * (lo + hi);
    float x = bezier_sample(u, p1x, p2x);
    if (x < t) lo = u;
    else hi = u;
  }
  return bezier_sample(u, p1y, p2y);
}

void rw5_frame_budget_update(rw5_frame_budget_t *fb, float render_ms,
                             bool interacting, bool aod) {
  if (!fb) return;
  fb->last_frame_ms = render_ms;
  fb->frame_count++;
  if (fb->frame_count == 1) {
    fb->avg_frame_ms = render_ms;
  } else {
    fb->avg_frame_ms = fb->avg_frame_ms * 0.9f + render_ms * 0.1f;
  }
  fb->aod_low_power = aod;
  if (aod) {
    fb->target_fps = 1;
  } else if (interacting) {
    fb->target_fps = 60;
  } else if (fb->avg_frame_ms > 16.5f) {
    fb->target_fps = 30;
  } else {
    fb->target_fps = 60;
  }
  if (render_ms > 0.1f) {
    uint32_t measured = (uint32_t)(1000.0f / render_ms);
    fb->active_fps = (measured > fb->target_fps) ? fb->target_fps : measured;
  } else {
    fb->active_fps = fb->target_fps;
  }
}
