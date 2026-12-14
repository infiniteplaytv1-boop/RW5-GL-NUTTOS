# Recovery, Bootloader Preservation & Firmware Safety Policy

1. **Original Xiaomi Bootloader Preservation**: `RW5-NutOS` never modifies, erases, or overwrites `RW5_PART_BOOTLOADER`, `RW5_PART_CALIBRATION`, `RW5_PART_FACTORY`, `RW5_PART_RADIO_NV`, or `RW5_PART_RECOVERY`.
2. **Firmware Flashing Interlock**: Both `rw5_fw_request_flash()` in C (`RW5-NutOS/firmware/rw5_fw_verify.c`) and `FirmwareManagerFragment.kt` in Android enforce an explicit software lock (`RW5_FW_ERR_FLASH_LOCKED_UNVERIFIED`) until a verified M2462W1 update mechanism is established.
3. **Safe Recovery Actions**: Recovery mode exposes diagnostics, non-destructive RPK cache wipe, watchface reset, and normal reboot without modifying factory partitions.
