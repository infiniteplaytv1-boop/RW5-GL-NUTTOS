# Hardware Research & Verification — Redmi Watch 5 Global (M2462W1)

## 1. Confirmed Public Specifications

| Subsystem | Confirmed Value | Verification Source | Confidence |
| :--- | :--- | :--- | :--- |
| Product / Model | Redmi Watch 5 Global (`M2462W1`) | Official Xiaomi product spec | Confirmed |
| Display Panel | `LTALM057` · 2.07" AMOLED | Prompt hardware identifier & Xiaomi spec | Confirmed |
| Display Resolution | `432 × 514` px (~324 PPI) | Official Xiaomi spec | Confirmed |
| Refresh & Brightness | `60 Hz` · up to 1500 nits HBM | Official Xiaomi spec | Confirmed |
| SoC | Bestechnic `BES2700iBP` | Prompt hardware identifier & Bestechnic brief | Confirmed |
| Main CPU Cores | Dual-core `STAR-MC1` (ARMv8-M Mainline) | Bestechnic BES2700iBP brief | Confirmed |
| Coprocessors | Dual-core `BECO NPU` + Sensor Hub `STAR-MC1` | Bestechnic BES2700iBP brief | Confirmed |
| Display Pipeline | Integrated 2.5D GPU, alpha-blending LCD/AMOLED ctrl, MIPI DSI | Bestechnic BES2700iBP brief | Confirmed |
| Connectivity | Bluetooth 5.3 (Dual-mode + BLE), Speaker + Dual Mic | Official Xiaomi spec | Confirmed |
| GNSS | 5-system (GPS, Galileo, GLONASS, BeiDou, QZSS) | Official Xiaomi spec | Confirmed |
| Battery | 550 mAh Li-ion (up to 24 days typical) | Official Xiaomi spec | Confirmed |
| User Storage | 164 MB locally available flash storage | Official Xiaomi spec | Confirmed |
| Stock OS Base | Xiaomi HyperOS (derived from Xiaomi Vela / Apache NuttX architecture) | Official Xiaomi spec & OpenVela docs | Confirmed |

## 2. Unverified / Target-Dependent Specifications (Do Not Assume)

The following low-level parameters cannot be confirmed without inspecting an actual `M2462W1` firmware dump, board schematic, or UART/SWD debug capture:

| Parameter | Status | Placeholder / Guardrail Used in `RW5-NutOS` |
| :--- | :--- | :--- |
| Exact SIP Flash total capacity & QSPI base address | `UNVERIFIED` | Guarded via `RW5_ADDR_UNVERIFIED` in `bsp/bes2700ibp/memory.ld`; flashing disabled |
| Exact SIP PSRAM / internal SRAM capacity | `UNVERIFIED` | Conservative simulation budget (4 MB PSRAM / 1 MB SRAM target profile) |
| Exact Flash partition table offsets (`bl`, `calib`, `nv`, `app`, `rpk`) | `UNVERIFIED` | Read-only safety lock; protected partition overwrite prohibited |
| `LTALM057` MIPI DSI init DCS sequence & TE pin GPIO | `UNVERIFIED` | Abstracted behind `drivers/display/ltalm057_mipi_dsi.c` HAL |
| Touchscreen controller IC & I2C slave address | `UNVERIFIED` | Abstracted behind `drivers/touch/rw5_touch_i2c.c` HAL |
| IMU / PPG / Barometer / Ambient Light I2C/SPI addresses | `UNVERIFIED` | Sensor HAL interface with simulated deterministic feed on host |
| Stock Xiaomi bootloader unlock / signature format (RSA/ECDSA) | `UNVERIFIED` | Bootloader preservation mandated; stock OTA commands never spoofed |
| Stock Mi Fitness proprietary BLE GATT UUIDs & auth crypto | `UNVERIFIED` | Custom `RW5-NutOS` GATT UUIDs (`0x72570001-...`) defined for custom OS |

## 3. Compiler & ABI Determination

- **Architecture**: `ARMv8-M Mainline` (`STAR-MC1` is Arm China's Cortex-M33-class core implementing ARMv8-M Mainline + TrustZone-M + DSP + FPv5 single-precision FPU).
- **Recommended GCC Flags**: `-mcpu=star-mc1 -mthumb -mfpu=fpv5-sp-d16 -mfloat-abi=hard` (or `-mcpu=cortex-m33` when `star-mc1` is unavailable in older binutils).
- **Executable Format**: ELF32 little-endian relocatable / NuttX flat or XIP binary image (`arm-none-eabi-objcopy -O binary`).
