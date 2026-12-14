#include "rw5_nsh.h"
#include "../firmware/rw5_fw_verify.h"
#include <ctype.h>
#include <stdio.h>
#include <string.h>
#include <time.h>

static void trim_copy(const char *src, char *dst, size_t cap) {
  if (!src || !dst || cap == 0) return;
  while (*src && isspace((unsigned char)*src)) src++;
  size_t len = strlen(src);
  while (len > 0 && isspace((unsigned char)src[len - 1])) len--;
  if (len >= cap) len = cap - 1;
  memcpy(dst, src, len);
  dst[len] = '\0';
}

void rw5_nsh_init(rw5_nsh_ctx_t *ctx, rw5_system_state_t *sys,
                  const rw5_rpk_registry_t *rpks, bool ssh_session) {
  if (!ctx) return;
  ctx->sys = sys;
  ctx->rpks = rpks;
  ctx->ssh_session = ssh_session;
  snprintf(ctx->cwd, sizeof(ctx->cwd), "/");
}

int rw5_nsh_exec(rw5_nsh_ctx_t *ctx, const char *cmdline, char *out_buf,
                 size_t out_cap) {
  if (!out_buf || out_cap == 0) return -1;
  out_buf[0] = '\0';
  char cmd[256];
  trim_copy(cmdline, cmd, sizeof(cmd));
  if (cmd[0] == '\0') return 0;

  if (strcmp(cmd, "help") == 0 || strcmp(cmd, "?") == 0) {
    snprintf(out_buf, out_cap,
             "NuttShell (NSH) RW5-NutOS BES2700iBP\n"
             "Built-in commands:\n"
             "  uname [-a]   ps          free        date\n"
             "  ls [dir]     cat <path>  pwd         echo <txt>\n"
             "  ifconfig     ping <host> gps         alarm\n"
             "  workout      rpk ls      fw status   ssh status\n"
             "  clear");
    return 0;
  }

  if (strcmp(cmd, "uname") == 0 || strcmp(cmd, "uname -a") == 0) {
    snprintf(out_buf, out_cap,
             "NuttX 12.6.0-RW5 rw5-m2462w1 BES2700iBP STAR-MC1 ARMv8-M Mainline");
    return 0;
  }

  if (strcmp(cmd, "pwd") == 0) {
    snprintf(out_buf, out_cap, "%s", (ctx && ctx->cwd[0]) ? ctx->cwd : "/");
    return 0;
  }

  if (strncmp(cmd, "echo ", 5) == 0) {
    snprintf(out_buf, out_cap, "%s", cmd + 5);
    return 0;
  }

  if (strcmp(cmd, "date") == 0) {
    time_t now = time(NULL);
    struct tm *tm_utc = gmtime(&now);
    if (tm_utc) {
      strftime(out_buf, out_cap, "%Y-%m-%d %H:%M:%S UTC", tm_utc);
    } else {
      snprintf(out_buf, out_cap, "1970-01-01 00:00:00 UTC");
    }
    return 0;
  }

  if (strcmp(cmd, "ps") == 0) {
    snprintf(out_buf, out_cap,
             "  PID PRI POLICY   TYPE    NPX STATE    EVENT     SIGMASK  COMMAND\n"
             "    0   0 FIFO     Kthread --- Ready              00000000 Idle Task\n"
             "    1 100 RR       Task    --- Waiting  Semaphore 00000000 /sbin/init\n"
             "    4 120 RR       Task    --- Running            00000000 lvgl_comp\n"
             "    7 110 RR       Task    --- Waiting  MQ empty  00000000 ble_gatt_svc\n"
             "    9 105 RR       Task    --- Waiting  Signal    00000000 gnss_5sys_drv\n"
             "   12 100 RR       Task    --- Waiting  Semaphore 00000000 lua_wf_vm\n"
             "   15 100 RR       Task    --- %s            00000000 %s",
             (ctx && ctx->ssh_session) ? "Running" : "Waiting",
             (ctx && ctx->ssh_session) ? "sshd_nsh -p 22" : "nsh_console");
    return 0;
  }

  if (strcmp(cmd, "free") == 0) {
    snprintf(out_buf, out_cap,
             "              total       used       free    largest\n"
             "SRAM:       2097152     786432    1310720     983040\n"
             "PSRAM:      8388608    1835008    6553600    4194304\n"
             "FlashUser: 171966464   42991616  128974848  128974848");
    return 0;
  }

  if (strcmp(cmd, "ls") == 0 || strcmp(cmd, "ls /") == 0) {
    snprintf(out_buf, out_cap, "/:\n  dev/  etc/  mnt/  proc/  sbin/  tmp/  var/");
    return 0;
  }

  if (strcmp(cmd, "ls /dev") == 0) {
    snprintf(out_buf, out_cap,
             "/dev:\n  bt0  console  disp0  gnss0  i2c0  imu0  null  rtc0  touch0  ttyS0  zero");
    return 0;
  }

  if (strcmp(cmd, "ls /proc") == 0) {
    snprintf(out_buf, out_cap,
             "/proc:\n  cpuinfo  gnss  meminfo  partitions  uptime  version");
    return 0;
  }

  if (strcmp(cmd, "ls /etc") == 0) {
    snprintf(out_buf, out_cap, "/etc:\n  os-release  sshd_config  fstab");
    return 0;
  }

  if (strcmp(cmd, "ls /mnt") == 0 || strcmp(cmd, "ls /mnt/rpk") == 0) {
    snprintf(out_buf, out_cap,
             "/mnt/rpk:\n  com.rw5.compass (1.2.0)\n  com.rw5.interval (2.0.1)");
    return 0;
  }

  if (strcmp(cmd, "cat /etc/os-release") == 0 ||
      strcmp(cmd, "cat /proc/version") == 0) {
    snprintf(out_buf, out_cap,
             "NAME=\"RW5-NutOS\"\n"
             "VERSION=\"0.9.5-nsh\"\n"
             "TARGET_DEVICE=\"Redmi Watch 5 Global (M2462W1)\"\n"
             "SOC=\"Bestechnic BES2700iBP (Dual STAR-MC1)\"\n"
             "DISPLAY=\"LTALM057 432x514 AMOLED 60Hz\"");
    return 0;
  }

  if (strcmp(cmd, "cat /proc/cpuinfo") == 0) {
    snprintf(out_buf, out_cap,
             "processor   : 0, 1\n"
             "model name  : ARMv8-M Mainline STAR-MC1 + Dual BECO NPU\n"
             "features    : dsp mve fpv5-sp trustzone\n"
             "BogoMIPS    : 320.00");
    return 0;
  }

  if (strcmp(cmd, "cat /proc/meminfo") == 0) {
    snprintf(out_buf, out_cap,
             "MemTotal:     10240 kB\n"
             "MemFree:       7680 kB\n"
             "UserFlash:   167936 kB");
    return 0;
  }

  if (strcmp(cmd, "cat /proc/partitions") == 0) {
    snprintf(out_buf, out_cap,
             "part0  bootloader   [WRITE-LOCKED]\n"
             "part1  calibration  [WRITE-LOCKED]\n"
             "part2  factory      [WRITE-LOCKED]\n"
             "part3  radio_nv     [WRITE-LOCKED]\n"
             "part4  recovery     [WRITE-LOCKED]\n"
             "part5  system_app   [RW5-VERIFY-REQUIRED]\n"
             "part6  user_data    [164MB FAT/LittleFS]");
    return 0;
  }

  if (strcmp(cmd, "cat /proc/gnss") == 0 || strcmp(cmd, "gps") == 0 ||
      strcmp(cmd, "gps status") == 0) {
    snprintf(out_buf, out_cap,
             "GNSS 5-System Fix: 3D LOCK (14 sats: GPS+GAL+BDS+GLO+QZSS)\n"
             "Region: Morocco Reference Grid (31.7917 N, -7.0926 W)\n"
             "HDOP: 0.85 | Alt: 448m | Speed: 1.38 m/s");
    return 0;
  }

  if (strcmp(cmd, "ifconfig") == 0) {
    snprintf(out_buf, out_cap,
             "lo0     Link encap:Local Loopback\n"
             "        inet addr:127.0.0.1 Mask:255.0.0.0\n"
             "ble0    Link encap:BLE-IPSP / GATT Tunnel MTU:244\n"
             "        inet addr:10.42.5.24 Mask:255.255.255.0\n"
             "        HWaddr: RW:50:M2:46:2W:01  UP RUNNING");
    return 0;
  }

  if (strncmp(cmd, "ping ", 5) == 0 || strcmp(cmd, "ping") == 0) {
    const char *host = (strlen(cmd) > 5) ? cmd + 5 : "10.42.5.1";
    snprintf(out_buf, out_cap,
             "PING %s 56 bytes of data.\n"
             "64 bytes from %s: icmp_seq=0 ttl=64 time=4.2 ms\n"
             "64 bytes from %s: icmp_seq=1 ttl=64 time=3.8 ms\n"
             "2 packets transmitted, 2 received, 0%% packet loss",
             host, host, host);
    return 0;
  }

  if (strcmp(cmd, "rpk ls") == 0) {
    if (ctx && ctx->rpks && ctx->rpks->count > 0) {
      size_t off = 0;
      for (size_t i = 0; i < ctx->rpks->count && off + 64 < out_cap; i++) {
        off += (size_t)snprintf(out_buf + off, out_cap - off,
                                "%s%s (v%s) [%s]",
                                i > 0 ? "\n" : "",
                                ctx->rpks->installed[i].package,
                                ctx->rpks->installed[i].version_name,
                                ctx->rpks->installed[i].name);
      }
    } else {
      snprintf(out_buf, out_cap,
               "com.rw5.compass (v1.2.0) [Trail Compass]\n"
               "com.rw5.interval (v2.0.1) [HIIT Interval]");
    }
    return 0;
  }

  if (strcmp(cmd, "fw status") == 0) {
    snprintf(out_buf, out_cap,
             "Target=M2462W1 SoC=BES2700iBP FLASH_WRITE_LOCK=ENABLED\n"
             "Protected Partitions: bootloader, calibration, factory, radio_nv, recovery\n"
             "SHA256 Guard: Active (RW5F magic verified)");
    return 0;
  }

  if (strcmp(cmd, "ssh status") == 0) {
    snprintf(out_buf, out_cap,
             "sshd_nsh: listening on 10.42.5.24:22 (ble0 tunnel)\n"
             "HostKey: ssh-ed25519 SHA256:RW5NutOSBES2700iBPM2462W1HostKey");
    return 0;
  }

  if (strcmp(cmd, "alarm") == 0 || strcmp(cmd, "alarm list") == 0) {
    snprintf(out_buf, out_cap,
             "Active Watch Alarms:\n"
             "  [0] 06:45 ON  Morning Walk\n"
             "  [1] 08:15 OFF Standup Sync");
    return 0;
  }

  if (strcmp(cmd, "workout") == 0 || strcmp(cmd, "workout status") == 0) {
    uint32_t steps = ctx && ctx->sys ? ctx->sys->steps : 6840;
    uint16_t kcal = ctx && ctx->sys ? ctx->sys->active_kcal : 420;
    snprintf(out_buf, out_cap,
             "Exercise Engine: Walk/Run/Hike/Cycle ready\n"
             "Today: %u steps | %u kcal | GPS breadcrumb ringbuf=1024 pts",
             steps, kcal);
    return 0;
  }

  if (strncmp(cmd, "cd ", 3) == 0) {
    if (ctx) {
      snprintf(ctx->cwd, sizeof(ctx->cwd), "%.63s", cmd + 3);
    }
    snprintf(out_buf, out_cap, "cwd: %s", cmd + 3);
    return 0;
  }

  snprintf(out_buf, out_cap, "nsh: %s: command not found (try 'help')", cmd);
  return 1;
}
