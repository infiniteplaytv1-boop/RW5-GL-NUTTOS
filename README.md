# RW5-NutOS & RW5 Companion

Custom NuttX + LVGL smartwatch operating system, host simulator, Android 7.0+ (`minSdk = 24`) Kotlin companion app, and interactive web workbench for the **Redmi Watch 5 Global** (`M2462W1`, Display `LTALM057` 432×514 AMOLED, SoC Bestechnic `BES2700iBP`).

## Repository Layout

- `nuttx/`, `bsp/`, `drivers/`, `ui/`, `animation/`, `applications/`, `watchfaces/`, `rpk/`, `runtime/`, `bluetooth/`, `protocol/`, `firmware/`, `security/`, `recovery/` — Modular C11 OS subsystems, NuttX NSH shell, LVGL engine, Lua watchface sandbox, QuickJS RPK runtime, and BLE GATT protocol
- `simulator/`, `tests/`, `Makefile` — Host C11 compiler build, firmware image packer (`rw5_fw_tool`), NuttShell (`rw5_nsh`), and 7 automated C11 unit test suites
- `dist-bin/` — Pre-built host ELF tools, raw `objcopy` `.bin`, signed/SHA-256 `.rw5fw` image, and `.rpk` QuickApp sample packages
- `android/RW5-Companion/` — Kotlin + Material Views Android companion project (`minSdk = 24`, API 24–35 BLE permissions)
- `toolchain/` — CMake ARMv8-M Mainline (`STAR-MC1` / Cortex-M33) cross-compile toolchain config
- `.github/workflows/` — GitHub Actions CI for Host C11 tests, ARMv8-M object builds, and Android API 24 APK debug/lint/test
- `docs/`, `hardware/`, `research/` — Hardware verification matrix, build instructions, and bootloader safety policy
- `src/`, `server.ts` — Interactive React + Express workbench (`WatchSimulator`, `MoroccoMapsPanel`, `SshTerminalPanel`, `CompanionSimulator`)

## Quick Start

### 1. Build & Test C11 OS + Firmware Artifacts
```bash
make clean test
```

### 2. Run Web Workbench
```bash
npm install
npm run dev
```

### 3. Build Android Companion (requires JDK 17 & Android SDK)
```bash
cd android/RW5-Companion
./gradlew assembleDebug lintDebug testDebugUnitTest
```

## Bootloader & Flash Safety Policy
`RW5-NutOS` preserves Xiaomi stock bootloader, calibration, factory, radio NV, and recovery partitions (`CONFIG_RW5_ALLOW_UNVERIFIED_FLASH_WRITE=n` by default). See `docs/RECOVERY_AND_SAFETY.md` for details.
