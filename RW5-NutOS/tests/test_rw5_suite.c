#include "../animation/rw5_spring.h"
#include "../applications/rw5_apps.h"
#include "../firmware/rw5_fw_verify.h"
#include "../nuttx/rw5_nsh.h"
#include "../protocol/rw5_ble_protocol.h"
#include "../rpk/rw5_rpk.h"
#include "../runtime/rw5_js_runtime.h"
#include "../security/rw5_security.h"
#include "../ui/rw5_ui_lvgl.h"
#include "../watchfaces/rw5_lua_sandbox.h"

#include <assert.h>
#include <math.h>
#include <stdio.h>
#include <string.h>

extern int rw5_gatt_handle_packet(const uint8_t *rx_buf, size_t rx_len,
                                  rw5_system_state_t *sys,
                                  rw5_security_ctx_t *sec, uint8_t *tx_ack_buf,
                                  size_t tx_cap);

static void test_spring_physics(void) {
  rw5_spring_t s;
  rw5_spring_init(&s, 0.0f, 300.0f, 26.0f, 1.0f);
  rw5_spring_set_target(&s, 100.0f);
  for (int i = 0; i < 180; ++i) {
    rw5_spring_step(&s, 1.0f / 60.0f);
  }
  assert(s.settled);
  assert(fabsf(s.value - 100.0f) < 0.05f);

  float ov = rw5_elastic_overscroll(150.0f, 100.0f, 0.55f);
  assert(ov > 0.0f && ov < 100.0f);

  float bz = rw5_cubic_bezier(0.5f, 0.16f, 1.0f, 0.30f, 1.0f);
  assert(bz > 0.5f && bz <= 1.0f);
  printf("[PASS] test_spring_physics\n");
}

static void test_sha256_and_firmware_guard(void) {
  const char *msg = "abc";
  uint8_t digest[32];
  char hex[65];
  rw5_sha256((const uint8_t *)msg, 3, digest);
  rw5_sha256_hex(digest, hex);
  assert(strcmp(hex,
                "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad") == 0);

  const uint8_t payload[] = {0x01, 0x02, 0x03, 0x04};
  rw5_fw_header_t hdr;
  memset(&hdr, 0, sizeof(hdr));
  hdr.magic = RW5_FW_MAGIC;
  snprintf(hdr.model, sizeof(hdr.model), "M2462W1");
  snprintf(hdr.soc, sizeof(hdr.soc), "BES2700iBP");
  snprintf(hdr.version, sizeof(hdr.version), "0.9.5-sim");
  hdr.payload_size = sizeof(payload);
  rw5_sha256(payload, sizeof(payload), hdr.sha256);

  assert(rw5_fw_validate_image(&hdr, payload, sizeof(payload)) == RW5_FW_OK);
  assert(rw5_fw_request_flash(RW5_PART_BOOTLOADER, &hdr, payload, sizeof(payload),
                              true) == RW5_FW_ERR_PROTECTED_PARTITION);
  assert(rw5_fw_request_flash(RW5_PART_CALIBRATION, &hdr, payload, sizeof(payload),
                              true) == RW5_FW_ERR_PROTECTED_PARTITION);
  assert(rw5_fw_request_flash(RW5_PART_SYSTEM_APP, &hdr, payload, sizeof(payload),
                              false) == RW5_FW_ERR_FLASH_LOCKED_UNVERIFIED);
  printf("[PASS] test_sha256_and_firmware_guard\n");
}

static void test_ble_protocol_codec_and_gatt(void) {
  rw5_ble_frame_t tx;
  memset(&tx, 0, sizeof(tx));
  tx.seq = 7;
  tx.cmd = RW5_CMD_SET_BRIGHTNESS;
  tx.flags = 0x01;
  tx.chunk_index = 0;
  tx.chunk_total = 1;
  tx.payload_len = 1;
  tx.payload[0] = 92;

  uint8_t wire[300];
  int len = rw5_ble_encode_frame(&tx, wire, sizeof(wire));
  assert(len == 15);

  rw5_ble_frame_t rx;
  assert(rw5_ble_decode_frame(wire, (size_t)len, &rx) == 0);
  assert(rx.seq == 7 && rx.cmd == RW5_CMD_SET_BRIGHTNESS && rx.payload[0] == 92);

  wire[len - 1] ^= 0xFF;
  assert(rw5_ble_decode_frame(wire, (size_t)len, &rx) == -RW5_ERR_BAD_CRC);

  wire[len - 1] ^= 0xFF;
  rw5_system_state_t sys;
  rw5_security_ctx_t sec;
  rw5_apps_init_state(&sys);
  rw5_security_init(&sec);

  uint8_t ack_wire[64];
  int ack_len = rw5_gatt_handle_packet(wire, (size_t)len, &sys, &sec,
                                       ack_wire, sizeof(ack_wire));
  assert(ack_len > 0);
  assert(sys.brightness_pct == 92);
  assert(rw5_ble_decode_frame(ack_wire, (size_t)ack_len, &rx) == 0);
  assert(rx.cmd == RW5_CMD_ACK && rx.payload[1] == RW5_ERR_OK);
  printf("[PASS] test_ble_protocol_codec_and_gatt\n");
}

static void test_lua_watchface_sandbox(void) {
  rw5_watchface_env_t env = {
    .hour = 10, .minute = 24, .second = 35,
    .battery_pct = 88, .steps = 7500, .heart_rate = 68, .temp_c = 22,
    .weather_cond = "Clear"
  };

  rw5_lua_eval_result_t ok_res = rw5_lua_eval_watchface(
      "sub=\"ring_pct\" calc(steps / 100)", &env);
  assert(ok_res.valid && !ok_res.sandbox_blocked);
  assert(fabs(ok_res.numeric_result - 75.0) < 0.01);

  rw5_lua_eval_result_t bad_os = rw5_lua_eval_watchface("os.execute('rm -rf /')", &env);
  assert(!bad_os.valid && bad_os.sandbox_blocked);

  rw5_lua_eval_result_t bad_loop = rw5_lua_eval_watchface("while true do end", &env);
  assert(!bad_loop.valid && bad_loop.sandbox_blocked);
  printf("[PASS] test_lua_watchface_sandbox\n");
}

static void test_rpk_js_and_security(void) {
  const char *manifest_json =
      "{\"package\":\"com.rw5.compass\",\"name\":\"Trail Compass\","
      "\"versionName\":\"1.2.0\",\"versionCode\":12,\"minAPILevel\":1,"
      "\"deviceTypeList\":[\"watch\"],\"config\":{\"designWidth\":432},"
      "\"router\":{\"entry\":\"pages/index\"},"
      "\"permissions\":[{\"name\":\"hapjs.permission.SENSOR\"},"
      "{\"name\":\"hapjs.permission.STORAGE\"}]}";

  rw5_rpk_manifest_t man;
  assert(rw5_rpk_parse_manifest(manifest_json, NULL, 0, &man));
  assert(strcmp(man.package, "com.rw5.compass") == 0);
  assert(man.permission_count == 2);
  assert(strlen(man.sha256_hex) == 64);

  rw5_security_ctx_t sec;
  rw5_security_init(&sec);
  rw5_rpk_registry_t reg;
  rw5_rpk_registry_init(&reg);

  assert(!rw5_rpk_install(&reg, &sec, &man, false));
  assert(rw5_rpk_install(&reg, &sec, &man, true));
  assert(reg.count == 1);

  assert(!rw5_security_check(&sec, "com.rw5.compass", RW5_PERM_STORAGE));

  rw5_js_vm_t vm;
  rw5_js_vm_init(&vm, "com.rw5.compass", 256 * 1024, 250);
  assert(rw5_js_dispatch_lifecycle(&vm, RW5_JS_STATE_INIT));
  assert(!rw5_js_exec_script(&vm, &sec, "system.storage.get('k')", 12));

  assert(rw5_security_prompt_grant(&sec, "com.rw5.compass", RW5_PERM_STORAGE, true));
  assert(rw5_js_exec_script(&vm, &sec, "system.storage.get('k')", 12));

  assert(!rw5_js_exec_script(&vm, &sec, "heavyLoop()", 500));
  assert(vm.state == RW5_JS_STATE_CRASHED);
  assert(strcmp(rw5_js_vela_api_status("service.alipay"), "unsupported_proprietary") == 0);
  printf("[PASS] test_rpk_js_and_security\n");
}

static void test_native_apps_and_honeycomb(void) {
  rw5_system_state_t sys;
  rw5_apps_init_state(&sys);
  sys.stopwatch_running = true;
  sys.timer_running = true;
  for (int i = 0; i < 10; ++i) {
    rw5_apps_tick_100ms(&sys);
  }
  assert(sys.stopwatch_ms == 1000);
  assert(sys.timer_remaining_sec == 299);
  assert(rw5_apps_add_alarm(&sys, 7, 30, "Atlas Walk"));
  assert(sys.alarm_count == 3);

  bool ok = false;
  assert(fabs(rw5_calc_eval_binary(14.0, '*', 3.0, &ok) - 42.0) < 0.001 && ok);
  rw5_calc_eval_binary(10.0, '/', 0.0, &ok);
  assert(!ok);

  assert(strcmp(rw5_apps_get_meta(RW5_APP_ALARM)->name, "Alarm") == 0);
  assert(strcmp(rw5_apps_get_meta(RW5_APP_EXERCISES)->name, "Exercises") == 0);
  assert(strcmp(rw5_apps_get_meta(RW5_APP_MAPS)->name, "Maps") == 0);

  rw5_hex_slot_t center, ring1;
  rw5_ui_compute_honeycomb_slot(0, 20, 0.0f, 0.0f, &center);
  rw5_ui_compute_honeycomb_slot(1, 20, 0.0f, 0.0f, &ring1);
  assert(center.x == 216 && center.y == 257);
  assert(center.scale > ring1.scale);
  printf("[PASS] test_native_apps_and_honeycomb\n");
}

static void test_nuttx_nsh_shell(void) {
  rw5_system_state_t sys;
  rw5_apps_init_state(&sys);
  rw5_rpk_registry_t reg;
  rw5_rpk_registry_init(&reg);

  rw5_nsh_ctx_t nsh;
  rw5_nsh_init(&nsh, &sys, &reg, true);
  char buf[1024];
  assert(rw5_nsh_exec(&nsh, "uname -a", buf, sizeof(buf)) == 0);
  assert(strstr(buf, "NuttX") != NULL && strstr(buf, "BES2700iBP") != NULL);
  assert(rw5_nsh_exec(&nsh, "ps", buf, sizeof(buf)) == 0);
  assert(strstr(buf, "sshd_nsh") != NULL);
  assert(rw5_nsh_exec(&nsh, "gps status", buf, sizeof(buf)) == 0);
  assert(strstr(buf, "Morocco") != NULL);
  assert(rw5_nsh_exec(&nsh, "nonexistent_cmd", buf, sizeof(buf)) == 1);
  printf("[PASS] test_nuttx_nsh_shell\n");
}

int main(void) {
  test_spring_physics();
  test_sha256_and_firmware_guard();
  test_ble_protocol_codec_and_gatt();
  test_lua_watchface_sandbox();
  test_rpk_js_and_security();
  test_native_apps_and_honeycomb();
  test_nuttx_nsh_shell();
  printf("ALL 7 RW5-NutOS C TEST SUITES PASSED.\n");
  return 0;
}
