# RW5-NutOS Build Instructions

## 1. Host Simulator & C Unit Tests (Linux / macOS / Container)

Requires `gcc` (C11) and `make`:

```bash
make test
```

This compiles all core OS modules (`animation/`, `security/`, `firmware/`, `nuttx/`, `protocol/`, `watchfaces/`, `rpk/`, `runtime/`, `applications/`, `ui/`, `bluetooth/`, `bsp/`, `drivers/`, `recovery/`) with `-Wall -Wextra -Werror` and executes `build/rw5_host_test`, `build/rw5_cli`, `build/rw5_nsh`, and `build/rw5_fw_tool`.

## 2. Target NuttX / ARMv8-M Firmware (BES2700iBP)

Requires `arm-none-eabi-gcc` and Apache NuttX / OpenVela source tree:

```bash
cmake -B build-arm -DCMAKE_TOOLCHAIN_FILE=toolchain/arm-none-eabi-star-mc1.cmake
```

**SAFETY NOTICE**: Physical flashing to `M2462W1` is disabled by default (`CONFIG_RW5_ALLOW_UNVERIFIED_FLASH_WRITE=n`) until the hardware flash partition table and Xiaomi bootloader signature mechanism are verified via hardware dump.

## 3. Android Companion APK (`minSdk = 24`)

Requires JDK 17 and Android SDK (Platform 34, Build-Tools 34.0.0):

```bash
cd android/RW5-Companion
./gradlew assembleDebug lintDebug testDebugUnitTest
```

Release APK signing reads keystore credentials from environment variables (`RW5_KEYSTORE_PATH`, `RW5_KEYSTORE_PASS`, `RW5_KEY_ALIAS`, `RW5_KEY_PASS`) — never commit keystores or passwords.
