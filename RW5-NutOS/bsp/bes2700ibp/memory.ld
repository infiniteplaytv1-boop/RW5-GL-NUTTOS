/*
 * RW5-NutOS Linker Script — Bestechnic BES2700iBP (M2462W1)
 * WARNING: Exact SIP Flash / PSRAM partition offsets on M2462W1 are UNVERIFIED.
 * Do NOT flash binaries generated with this layout onto physical hardware until
 * the device flash table is dumped and verified.
 */

MEMORY
{
  /* Conservative ARMv8-M Mainline layout (PLACEHOLDER OFFSETS - UNVERIFIED) */
  FLASH_APP (rx) : ORIGIN = 0x2C100000, LENGTH = 4M
  SRAM_MAIN (rwx): ORIGIN = 0x20000000, LENGTH = 768K
  PSRAM_FB  (rwx): ORIGIN = 0x38000000, LENGTH = 4M
}

ENTRY(rw5_reset_handler)

SECTIONS
{
  .text :
  {
    KEEP(*(.isr_vector))
    *(.text*)
    *(.rodata*)
    . = ALIGN(4);
  } > FLASH_APP

  .data :
  {
    _sdata = .;
    *(.data*)
    . = ALIGN(4);
    _edata = .;
  } > SRAM_MAIN AT > FLASH_APP

  .bss :
  {
    _sbss = .;
    *(.bss*)
    *(COMMON)
    . = ALIGN(4);
    _ebss = .;
  } > SRAM_MAIN

  .framebuffer (NOLOAD) :
  {
    *(.rw5_fb*)
  } > PSRAM_FB
}
