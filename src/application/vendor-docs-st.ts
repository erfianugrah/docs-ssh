/**
 * ST documents kept only as binaries in the private vendor-binaries repo (no
 * `source`: not mirrored as text). Fetched 2026-12-12.
 */
import type { VendorDoc } from "./vendor-docs.js";

const ST = "https://www.st.com/resource/en";
const row = (doc: string, rev: string, path: string, vendorRepo: string, title: string): VendorDoc => ({
  vendor: "st",
  doc,
  title,
  rev,
  url: `${ST}/${path}`,
  vendorRepo: `st/${vendorRepo}`,
});

export const ST_BINARY_DOCS: readonly VendorDoc[] = [
  row("DS13867", "Rev 4", "datasheet/stm32c031c6.pdf", "stm32c0/ds13867-stm32c031-rev4.pdf", "STM32C031x4/x6 Arm Cortex-M0+ 32-bit MCU, 32 KB Flash, 12 KB RAM, 2 x USART, timers, ADC, comm. I/Fs, 2-3.6 V"),
  row("DS14693", "Rev 2", "datasheet/stm32c071rb.pdf", "stm32c0/ds14693-stm32c071-rev2.pdf", "STM32C071x8/xB Arm Cortex-M0+ 32-bit MCU, 128 KB flash, 24 KB RAM, 2 x USART, timers, ADC, USB FS, comm. I/Fs, 2-3.6 V"),
  row("DS9773", "Rev 5", "datasheet/stm32f030c8.pdf", "stm32f0/ds9773-stm32f030-rev5.pdf", "STM32F030x4 STM32F030x6 STM32F030x8 STM32F030xC Value-line Arm-based 32-bit MCU with up to 256 KB Flash, timers, ADC, communication interfaces, 2.4-3.6 V operation"),
  row("DS5319", "Rev 20", "datasheet/stm32f103c8.pdf", "stm32f1/ds5319-stm32f103-rev20.pdf", "STM32F103x8 STM32F103xB Medium-density performance line Arm-based 32-bit MCU with 64 or 128 KB Flash, USB, CAN, 7 timers, 2 ADCs, 9 com. interfaces"),
  row("DS9994", "Rev 9", "datasheet/stm32f334r8.pdf", "stm32f3/ds9994-stm32f334-rev9.pdf", "STM32F334 Arm Cortex-M4 32b MCU+FPU,up to 64KB Flash,16KB SRAM, 2 ADCs,3 DACs,3 comp.,op-amp, 217ps 10-ch (HRTIM1)"),
  row("DS8626", "Rev 12", "datasheet/stm32f405rg.pdf", "stm32f4/ds8626-stm32f405-rev12.pdf", "STM32F405xx STM32F407xx Arm Cortex-M4 32b MCU+FPU, 210DMIPS, up to 1MB flash/192+4KB RAM, USB OTG HS/FS, Ethernet, 17 TIMs, 3 ADCs, 15 comm. interfaces, and camera"),
  row("DS10314", "Rev 8", "datasheet/stm32f411ce.pdf", "stm32f4/ds10314-stm32f411-rev8.pdf", "STM32F411xC STM32F411xE Arm Cortex-M4 32b MCU+FPU, 125 DMIPS, 512KB Flash, 128KB RAM, USB OTG FS, 11 TIMs, 1 ADC, 13 comm. interfaces"),
  row("DS9405", "Rev 14", "datasheet/stm32f429zi.pdf", "stm32f4/ds9405-stm32f429-rev14.pdf", "STM32F427xx STM32F429xx 32b Arm Cortex-M4 MCU+FPU, 225DMIPS, up to 2MB flash/256+4KB RAM, USB OTG HS/FS, Ethernet, 17 TIMs, 3 ADCs, 20 com. interfaces, camera and LCD-TFT"),
  row("DS11532", "Rev 9", "datasheet/stm32f767zi.pdf", "stm32f7/ds11532-stm32f767-rev9.pdf", "STM32F765xx STM32F767xx STM32F768Ax STM32F769xx Arm Cortex-M7 32-bit MCU+FPU, 462 DMIPS, up to 2 MB flash, 512+16+4 KB RAM, USB OTG HS/FS, 28 comm. int., LCD, DSI"),
  row("DS12232", "Rev 5", "datasheet/stm32g071rb.pdf", "stm32g0/ds12232-stm32g071-rev5.pdf", "STM32G071x8/xB Arm Cortex-M0+ 32-bit MCU, up to 128 KB Flash, 36 KB RAM, 4x USART, timers, ADC, DAC, comm. I/Fs, 1.7-3.6 V"),
  row("DS13560", "Rev 6", "datasheet/stm32g0b1ve.pdf", "stm32g0/ds13560-stm32g0b1-rev6.pdf", "STM32G0B1xB/xC/xE Arm Cortex-M0+ 32-bit MCU, up to 512KB Flash, 144KB RAM, 6x USART, timers, ADC, DAC, comm. I/Fs, 1.7-3.6 V"),
  row("DS12589", "Rev 6", "datasheet/stm32g431rb.pdf", "stm32g4/ds12589-stm32g431-rev6.pdf", "STM32G431x6 STM32G431x8 STM32G431xB Arm Cortex-M4 32-bit MCU+FPU, 170 MHz /213 DMIPS, up to 128 KB Flash, 32 KB SRAM, rich analog, math accelerator"),
  row("DS12288", "Rev 6", "datasheet/stm32g474re.pdf", "stm32g4/ds12288-stm32g474-rev6.pdf", "STM32G474xB STM32G474xC STM32G474xE Arm Cortex-M4 32-bit MCU+FPU, 170 MHz / 213 DMIPS, 128 KB SRAM, rich analog, math acc, 184 ps 12 chan Hi-res timer"),
  row("DS14053", "Rev 4", "datasheet/stm32h503cb.pdf", "stm32h5/ds14053-stm32h503-rev4.pdf", "STM32H503xx Arm Cortex-M33 32-bit MCU+FPU, 375 DMIPS, 250 MHz, 128 Kbytes flash memory, 32 Kbytes RAM, I3C"),
  row("DS13313", "Rev 5", "datasheet/stm32h723zg.pdf", "stm32h7/ds13313-stm32h723-rev5.pdf", "STM32H723VE STM32H723VG STM32H723ZE STM32H723ZG Arm Cortex-M7 32-bit 550 MHz MCU, up to 1 MB flash, 564 KB RAM, Ethernet, USB, 3x FDCAN, Graphics, 2x 16-bit ADCs"),
  row("DS12923", "Rev 3", "datasheet/stm32h745zi.pdf", "stm32h7/ds12923-stm32h745-rev3.pdf", "STM32H745xI/G Dual 32-bit Arm Cortex-M7 up to 480MHz and -M4 MCUs, up to 2MB flash, 1MB RAM, 46 com. and analog interfaces, SMPS"),
  row("DS12556", "Rev 8", "datasheet/stm32h750ib.pdf", "stm32h7/ds12556-stm32h750-rev8.pdf", "STM32H750VB STM32H750ZB STM32H750IB STM32H750XB 32-bit Arm Cortex-M7 480MHz MCUs, 128 Kbyte flash, 1 Mbyte RAM, 46 com. and analog interfaces, crypto"),
  row("DS13195", "Rev 8", "datasheet/stm32h7a3ag.pdf", "stm32h7/ds13195-stm32h7a3-rev8.pdf", "STM32H7A3xI/G 32-bit Arm Cortex-M7 280 MHz MCUs, up to 2-Mbyte Flash memory, 1.4-Mbyte RAM, 46 com. and analog interfaces, SMPS"),
  row("DS13139", "Rev 8", "datasheet/stm32h7b3ai.pdf", "stm32h7/ds13139-stm32h7b3-rev8.pdf", "STM32H7B3xI 32-bit Arm Cortex-M7 280 MHz MCUs, 2-Mbyte flash memory, 1.4-Mbyte RAM, 46 com. and analog interfaces, SMPS, crypto"),
  row("DS10152", "Rev 10", "datasheet/stm32l053r8.pdf", "stm32l0/ds10152-stm32l053-rev10.pdf", "STM32L053C6 STM32L053C8 STM32L053R6 STM32L053R8 Ultra-low-power 32-bit MCU Arm-based Cortex-M0+, up to 64KB Flash, 8KB SRAM, 2KB EEPROM, LCD, USB, ADC, DAC"),
  row("DS10002", "Rev 10", "datasheet/stm32l152re.pdf", "stm32l1/ds10002-stm32l152-rev10.pdf", "STM32L152 Ultra-low-power 32-bit MCU Arm-based Cortex-M3 with 512KB Flash, 80KB SRAM, 16KB EEPROM, LCD, USB, ADC, DAC"),
  row("DS10198", "Rev 11", "datasheet/stm32l476rg.pdf", "stm32l4/ds10198-stm32l476-rev11.pdf", "STM32L476xx Ultra-low-power Arm Cortex-M4 32-bit MCU+FPU, 100DMIPS, up to 1MB flash, 128 KB SRAM, USB OTG FS, LCD, ext. SMPS"),
  row("DS12903", "Rev 3", "datasheet/stm32l4p5ag.pdf", "stm32l4/ds12903-stm32l4p5-rev3.pdf", "STM32L4P5xx Ultra-low-power Arm Cortex-M4 32-bit MCU+FPU, 150 DMIPS, 1-MB Flash memory, 320-KB SRAM, LCD-TFT, ext. SMPS"),
  row("DS12023", "Rev 5", "datasheet/stm32l4r9ai.pdf", "stm32l4/ds12023-stm32l4r9-rev5.pdf", "STM32L4S5xx STM32L4S7xx STM32L4S9xx Ultra-low-power Arm Cortex-M4 32-bit MCU+FPU, 150DMIPS, up to 2MB Flash, 640KB SRAM, LCD-TFT & MIPI DSI, AES+HASH"),
  row("DS12737", "Rev 6", "datasheet/stm32l552ce.pdf", "stm32l5/ds12737-stm32l552-rev6.pdf", "STM32L552xx Ultra-low-power Arm Cortex-M33 32-bit MCU+TrustZone+FPU, 165 DMIPS, up to 512 KB Flash memory, 256 KB SRAM, SMPS"),
  row("DS13483", "Rev 7", "datasheet/stm32mp135c.pdf", "stm32mp1/ds13483-stm32mp135-rev7.pdf", "STM32MP135C STM32MP135F Arm Cortex-A7 up to 1 GHz, LCD-TFT, camera interface, 2 ETH, 2 CAN FD, 2 ADC, 24 timers, audio, crypto and adv. security"),
  row("DS12500", "Rev 9", "datasheet/stm32mp151a.pdf", "stm32mp1/ds12500-stm32mp151-rev9.pdf", "STM32MP151A/D Arm Cortex-A7 800 MHz + Cortex-M4 MPU, TFT, 35 comm. interfaces, 25 timers, adv. analog"),
  row("DS14548", "Rev 2", "datasheet/stm32u073c8.pdf", "stm32u0/ds14548-stm32u073-rev2.pdf", "STM32U073x8/B/C Ultra-low-power Arm Cortex-M0+ 32-bit MCU, up to 256-Kbyte flash memory, 40-Kbyte SRAM, USB, LCD"),
  row("DS14861", "Rev 4", "datasheet/stm32u375re.pdf", "stm32u3/ds14861-stm32u375-rev4.pdf", "STM32U375xx Ultra-low-power Arm Cortex-M33 32-bit MCU+TrustZone+FPU, 395 CoreMark, 1 MB flash memory, 256 KB SRAM, SMPS"),
  row("DS14830", "Rev 4", "datasheet/stm32u385rg.pdf", "stm32u3/ds14830-stm32u385-rev4.pdf", "STM32U385xx Ultra-low-power Arm Cortex-M33 32-bit MCU+TrustZone+FPU, 395 CoreMark, 1 MB flash memory, 256 KB SRAM, SMPS, crypto"),
  row("DS13737", "Rev 10", "datasheet/stm32u575ci.pdf", "stm32u5/ds13737-stm32u575-rev10.pdf", "STM32U575xx Ultra-low-power Arm Cortex-M33 32-bit MCU+TrustZone+FPU, 240 DMIPS, up to 2 MB Flash memory, 786 KB SRAM"),
  row("DS13086", "Rev 10", "datasheet/stm32u585ai.pdf", "stm32u5/ds13086-stm32u585-rev10.pdf", "STM32U585xx Ultra-low-power Arm Cortex-M33 32-bit MCU+TrustZone+FPU, 240 DMIPS, up to 2 MB Flash memory, 786 KB SRAM, crypto"),
  row("DS14591", "Rev 6", "datasheet/stm32wb05tz.pdf", "stm32wb0/ds14591-stm32wb05-rev6.pdf", "STM32WB05xZ Ultra-low-power wireless 32-bit MCU Arm-based Cortex-M0+ with Bluetooth LE and 2.4 GHz radio solution"),
  row("DS14676", "Rev 6", "datasheet/stm32wb06cc.pdf", "stm32wb0/ds14676-stm32wb06-wb07-rev6.pdf", "STM32WB06xC STM32WB07xC Ultra-low-power wireless 32-bit MCUs Arm-based Cortex-M0+ with Bluetooth LE and 2.4 GHz radio solution"),
  row("DS14210", "Rev 7", "datasheet/stm32wb09ke.pdf", "stm32wb0/ds14210-stm32wb09-rev7.pdf", "STM32WB09xE Ultra-low power wireless 32-bit MCU Arm-based Cortex-M0+ with Bluetooth LE and 2.4 GHz radio solution"),
  row("DS13258", "Rev 10", "datasheet/stm32wb15cc.pdf", "stm32wb/ds13258-stm32wb15-rev10.pdf", "STM32WB15CC Multiprotocol wireless 32-bit MCU Arm-based Cortex-M4 with FPU, Bluetooth 5.4 radio solution"),
  row("DS11929", "Rev 18", "datasheet/stm32wb35ce.pdf", "stm32wb/ds11929-stm32wb55-wb35-rev18.pdf", "STM32WB55xx STM32WB35xx Multiprotocol wireless 32-bit MCU Arm-based Cortex-M4 with FPU, Bluetooth 5.4 and 802.15.4 radio solution"),
  row("DS14127", "Rev 10", "datasheet/stm32wba52ce.pdf", "stm32wba/ds14127-stm32wba5xxx-rev10.pdf", "STM32WBA5xxx Multiprotocol wireless 32-bit MCU Arm-based Cortex-M33 with TrustZone, FPU, Bluetooth LE and IEEE 802.15.4 radio solution"),
  row("DS14221", "Rev 7", "datasheet/stm32wl33cc.pdf", "stm32wl/ds14221-stm32wl33-rev7.pdf", "STM32WL33xx Multiprotocol LPWAN 32-bit MCU Arm Cortex-M0+ 2(G)FSK, 4(G)FSK, ASK, D-BPSK, up to 256KB flash, 32KB SRAM"),
  row("DS13293", "Rev 5", "datasheet/stm32wl55jc.pdf", "stm32wl/ds13293-stm32wl55-rev5.pdf", "STM32WL55xx STM32WL54xx Multiprotocol LPWAN dual core 32-bit Arm Cortex-M4/M0+ LoRa, (G)FSK, (G)MSK, BPSK, up to 256KB flash, 64KB SRAM"),
  row("DS13105", "Rev 12", "datasheet/stm32wle5jc.pdf", "stm32wl/ds13105-stm32wle5-rev12.pdf", "STM32WLE5xx STM32WLE4xx Multiprotocol LPWAN 32-bit Arm Cortex-M4 MCUs, LoRa, (G)FSK, (G)MSK, BPSK, up to 256KB flash, 64KB SRAM"),
  row("DS9118", "Rev 14", "datasheet/stm32f303vc.pdf", "stm32f3/ds9118-stm32f303-rev14.pdf", "STM32F303xB STM32F303xC Arm-based Cortex-M4 32b MCU+FPU, up to 256KB Flash+ 48KB SRAM, 4 ADCs, 2 DAC ch., 7 comp, 4 PGA, timers, 2.0-3.6 V"),
  row("UM1718", "Rev 51", "user_manual/um1718-stm32cubemx-for-stm32-configuration-and-initialization-c-code-generation-stmicroelectronics.pdf", "um1718-stm32cubemx-rev51.pdf", "STM32CubeMX for STM32 configuration and initialization C code generation"),
  row("UM2407", "Rev 6", "user_manual/um2407-stm32h7-nucleo144-boards-mb1364-stmicroelectronics.pdf", "boards/um2407-stm32h7-nucleo144-boards-mb1364-stmicroelectronics.pdf", "STM32H7 Nucleo-144 boards (MB1364)"),
  row("UM2411", "Rev 8", "user_manual/um2411-discovery-kits-with-stm32h747xi-mcus-stmicroelectronics.pdf", "boards/um2411-discovery-kits-with-stm32h747xi-mcus-stmicroelectronics.pdf", "Discovery kit with STM32H747XI MCU"),
  row("DB3171", "Rev 21", "data_brief/nucleo-h7s3l8.pdf", "boards/db3171-stm32-nucleo144-boards-rev21.pdf", "STM32 Nucleo-144 boards"),
];
