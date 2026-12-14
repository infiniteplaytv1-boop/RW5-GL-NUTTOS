#include "../nuttx/rw5_nsh.h"
#include <stdio.h>
#include <string.h>

int main(int argc, char **argv) {
  rw5_system_state_t sys;
  rw5_apps_init_state(&sys);
  rw5_rpk_registry_t reg;
  rw5_rpk_registry_init(&reg);

  bool ssh_mode = false;
  const char *single_cmd = NULL;

  for (int i = 1; i < argc; i++) {
    if (strcmp(argv[i], "--ssh") == 0) {
      ssh_mode = true;
    } else if (strcmp(argv[i], "-c") == 0 && i + 1 < argc) {
      single_cmd = argv[++i];
    }
  }

  rw5_nsh_ctx_t ctx;
  rw5_nsh_init(&ctx, &sys, &reg, ssh_mode);
  char out[2048];

  if (single_cmd) {
    rw5_nsh_exec(&ctx, single_cmd, out, sizeof(out));
    if (out[0]) printf("%s\n", out);
    return 0;
  }

  printf("NuttShell (NSH) RW5-NutOS v0.9.5 (BES2700iBP)\n");
  char line[256];
  while (1) {
    printf("nsh> ");
    fflush(stdout);
    if (!fgets(line, sizeof(line), stdin)) break;
    if (strncmp(line, "exit", 4) == 0 || strncmp(line, "quit", 4) == 0) break;
    rw5_nsh_exec(&ctx, line, out, sizeof(out));
    if (out[0]) printf("%s\n", out);
  }
  return 0;
}
