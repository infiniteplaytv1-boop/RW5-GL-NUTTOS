#ifndef RW5_NSH_H
#define RW5_NSH_H

#include "../applications/rw5_apps.h"
#include "../rpk/rw5_rpk.h"
#include <stddef.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef struct {
  rw5_system_state_t *sys;
  const rw5_rpk_registry_t *rpks;
  bool ssh_session;
  char cwd[64];
} rw5_nsh_ctx_t;

void rw5_nsh_init(rw5_nsh_ctx_t *ctx, rw5_system_state_t *sys,
                  const rw5_rpk_registry_t *rpks, bool ssh_session);
int rw5_nsh_exec(rw5_nsh_ctx_t *ctx, const char *cmdline, char *out_buf,
                 size_t out_cap);

#ifdef __cplusplus
}
#endif

#endif /* RW5_NSH_H */
