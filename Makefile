CC := gcc
OBJCOPY := objcopy
CFLAGS := -std=c11 -Wall -Wextra -Werror -O2 -I.
LDFLAGS := -lm

CORE_SRCS := \
	animation/rw5_spring.c \
	security/rw5_security.c \
	firmware/rw5_fw_verify.c \
	nuttx/rw5_nsh.c \
	protocol/rw5_ble_protocol.c \
	watchfaces/rw5_lua_sandbox.c \
	rpk/rw5_rpk.c \
	runtime/rw5_js_runtime.c \
	applications/rw5_apps.c \
	ui/rw5_ui_lvgl.c \
	bluetooth/rw5_gatt_service.c \
	bsp/bes2700ibp/rw5_board_init.c \
	drivers/display/ltalm057_mipi_dsi.c \
	drivers/touch/rw5_touch_i2c.c \
	recovery/rw5_recovery.c

BUILD_DIR := build
DIST_BIN := dist-bin

.PHONY: all binaries test cli clean

all: $(BUILD_DIR)/rw5_host_test $(BUILD_DIR)/rw5_cli $(BUILD_DIR)/rw5_nsh $(BUILD_DIR)/rw5_fw_tool binaries

$(BUILD_DIR):
	mkdir -p $(BUILD_DIR)

$(DIST_BIN):
	mkdir -p $(DIST_BIN)

$(BUILD_DIR)/rw5_host_test: $(CORE_SRCS) tests/test_rw5_suite.c | $(BUILD_DIR)
	$(CC) $(CFLAGS) $(CORE_SRCS) tests/test_rw5_suite.c -o $@ $(LDFLAGS)

$(BUILD_DIR)/rw5_cli: $(CORE_SRCS) simulator/rw5_host_cli.c | $(BUILD_DIR)
	$(CC) $(CFLAGS) $(CORE_SRCS) simulator/rw5_host_cli.c -o $@ $(LDFLAGS)

$(BUILD_DIR)/rw5_nsh: $(CORE_SRCS) simulator/rw5_nsh_main.c | $(BUILD_DIR)
	$(CC) $(CFLAGS) $(CORE_SRCS) simulator/rw5_nsh_main.c -o $@ $(LDFLAGS)

$(BUILD_DIR)/rw5_fw_tool: firmware/rw5_fw_verify.c simulator/rw5_fw_tool.c | $(BUILD_DIR)
	$(CC) $(CFLAGS) firmware/rw5_fw_verify.c simulator/rw5_fw_tool.c -o $@ $(LDFLAGS)

$(BUILD_DIR)/rw5_nutos_m2462w1_sim.bin: $(BUILD_DIR)/rw5_cli | $(BUILD_DIR)
	$(OBJCOPY) -O binary $(BUILD_DIR)/rw5_cli $@

$(BUILD_DIR)/rw5_nutos_m2462w1_sim.rw5fw: $(BUILD_DIR)/rw5_nutos_m2462w1_sim.bin $(BUILD_DIR)/rw5_fw_tool | $(BUILD_DIR)
	./$(BUILD_DIR)/rw5_fw_tool --pack $(BUILD_DIR)/rw5_nutos_m2462w1_sim.bin $@ 0.9.5-sim
	./$(BUILD_DIR)/rw5_fw_tool --verify $@

binaries: $(BUILD_DIR)/rw5_host_test $(BUILD_DIR)/rw5_cli $(BUILD_DIR)/rw5_nsh $(BUILD_DIR)/rw5_fw_tool $(BUILD_DIR)/rw5_nutos_m2462w1_sim.bin $(BUILD_DIR)/rw5_nutos_m2462w1_sim.rw5fw | $(DIST_BIN)
	python3 scripts/build_sample_rpk.py
	cp -f $(BUILD_DIR)/rw5_cli $(DIST_BIN)/rw5_watch_sim.elf
	cp -f $(BUILD_DIR)/rw5_nsh $(DIST_BIN)/rw5_nsh.elf
	cp -f $(BUILD_DIR)/rw5_fw_tool $(DIST_BIN)/rw5_fw_tool.elf
	cp -f $(BUILD_DIR)/rw5_nutos_m2462w1_sim.bin $(DIST_BIN)/rw5_nutos_m2462w1_sim.bin
	cp -f $(BUILD_DIR)/rw5_nutos_m2462w1_sim.rw5fw $(DIST_BIN)/rw5_nutos_m2462w1_sim.rw5fw
	cp -f rpk/samples/*.rpk $(DIST_BIN)/

test: all
	./$(BUILD_DIR)/rw5_host_test
	./$(BUILD_DIR)/rw5_cli --info
	./$(BUILD_DIR)/rw5_nsh -c "uname -a"
	./$(BUILD_DIR)/rw5_fw_tool --verify $(BUILD_DIR)/rw5_nutos_m2462w1_sim.rw5fw

clean:
	rm -rf $(BUILD_DIR) $(DIST_BIN)
