/**
 * Vendor document manifest: one row per vendor PDF (datasheet, reference
 * manual, errata, app note, spec) that we hold anywhere - mirrored as text on
 * docs.erfi.io, kept as a binary in the owner's private vendor-binaries repo,
 * or both.
 *
 * Before this (2026-11-22) the same documents were found twice: the binaries
 * repo fetched ST PDFs through Wayback captures and recorded no capture URL,
 * and it held newer Artery revisions than docs.erfi.io mirrored. Now the URL
 * research lands here once:
 *
 * - `pdf` sources take their URL list and per-document titles from this file
 *   (`...vendorPdfFields("<source>")` in sources.ts), so the manifest cannot
 *   drift from what the build fetches;
 * - the binaries repo keeps the files and their sha256/pages and points here
 *   for where each document came from (its `vendorRepo` path).
 *
 * Rules (tests/unit/application/vendor-docs.test.ts): `url` is the vendor's
 * own URL and what docs cite; when its host is blocked or challenged in
 * UPSTREAM_ACCESS (upstream-access.ts), `fetch` must hold a pinned Wayback raw
 * capture of exactly `url` (`https://web.archive.org/web/<14 digits>id_/<url>`)
 * or a mirror on another host. A row with `source` must belong to a `pdf`
 * source whose discoveryUrl is generated from this file.
 *
 * Copyright: vendor PDFs are mirrored as text only where the vendor publishes
 * them for free download (at32f405, wch-ch32v30x and usb-hid-usage-tables set
 * the precedent); rows without `source` are not mirrored, and the binaries
 * repo itself must never be made public.
 */

import { ST_BINARY_DOCS } from "./vendor-docs-st.js";

export interface VendorDoc {
  /** Short vendor key: st, artery, wch, usb-if, nordic, nuvoton, rpi, ... */
  readonly vendor: string;
  /** Vendor document number (DS14359, RM0477, AN4879, UM2502), else the filename stem. */
  readonly doc: string;
  /** Document title as the vendor gives it; the H1 of every section page. */
  readonly title: string;
  /** Revision as printed on the document (Rev 4, V2.03). */
  readonly rev?: string;
  /** Where the vendor publishes it; what docs cite. */
  readonly url: string;
  /** What the build downloads when `url`'s host is blocked: a pinned capture of `url` or a mirror. */
  readonly fetch?: string;
  /** docs-ssh source that mirrors it as text. */
  readonly source?: string;
  /** Path of the binary in the private vendor-binaries repo (vendor dir included). */
  readonly vendorRepo?: string;
}

export const VENDOR_DOCS: readonly VendorDoc[] = [
  // ── Artery ─────────────────────────────────────────────────────
  {
    vendor: "artery",
    doc: "DS_AT32F405_402",
    title: "AT32F402/405 Datasheet",
    rev: "V2.03",
    url: "https://www.arterychip.com/download/DS/DS_AT32F405_402_V2.03_EN.pdf",
    source: "at32f405",
    vendorRepo: "artery/at32f405/DS_AT32F405_402_V2.03_EN.pdf",
  },
  {
    vendor: "artery",
    doc: "RM_AT32F402_405",
    title: "AT32F402/405 Reference Manual",
    rev: "V2.02",
    url: "https://www.arterychip.com/download/RM/RM_AT32F402_405_EN_V2.02.pdf",
    source: "at32f405",
    vendorRepo: "artery/at32f405/RM_AT32F402_405_EN_V2.02.pdf",
  },
  {
    vendor: "artery",
    doc: "AN0185",
    title: "AT32 MCU OTGHS Application Note",
    rev: "V2.0.0",
    url: "https://www.arterytek.com/download/APNOTE/AN0185_AT32_MCU_OTGHS_Application_Note_EN_V2.0.0.pdf",
    source: "at32f405",
    vendorRepo: "artery/at32f405/AN0185_OTGHS_EN.pdf",
  },
  {
    vendor: "artery",
    doc: "AN0185-ZH",
    title: "AT32 MCU OTGHS Application Note (Chinese)",
    rev: "V2.0.0",
    url: "https://www.arterytek.com/download/APNOTE/AN0185_AT32_MCU_OTGHS_Application_Note_ZH_V2.0.0.pdf",
    source: "at32f405",
    vendorRepo: "artery/at32f405/AN0185_OTGHS_CN_V2.0.0.pdf",
  },
  {
    vendor: "artery",
    doc: "ES0011",
    title: "AT32F402/405 Errata Sheet",
    rev: "V2.0.2",
    url: "https://www.arterychip.com/download/Errata/ES0011_AT32F402_405_Errata_Sheet_V2.0.2_EN.pdf",
    source: "at32f405",
  },
  {
    vendor: "artery",
    doc: "ES0020",
    title: "AT32F406/408 Errata Sheet",
    rev: "V2.0.0",
    url: "https://www.arterychip.com/download/Errata/ES0020_AT32F406_408_Errata_Sheet_V2.0.0_EN.pdf",
    vendorRepo: "artery/at32f408/ES0020_AT32F406_408_Errata_Sheet_V2.0.0_EN.pdf",
  },
  {
    vendor: "artery",
    doc: "DS_AT32F455_456_457",
    title: "AT32F455/456/457 Series Datasheet",
    rev: "V2.01",
    url: "https://www.arterychip.com/download/DS/DS_AT32F455_456_457_V2.01_EN.pdf",
    vendorRepo: "artery/at32f455/DS_AT32F455_456_457_V2.01_EN.pdf",
  },
  {
    vendor: "artery",
    doc: "PSG_AT202601",
    title: "ARTERY AT32 MCU Product Selection Guide",
    rev: "2026-01",
    url: "https://www.arterychip.com/download/ARTERY_AT32_MCU_PSG_AT202601_EN.pdf",
    vendorRepo: "artery/guides/PSG_AT202601_EN.pdf",
  },

  // ── WCH (wch.cn product pages are JS SPAs with no direct PDF URLs) ──
  {
    vendor: "wch",
    doc: "CH32FV2x_V3xRM",
    title: "CH32FV2x/V3x Reference Manual",
    url: "https://raw.githubusercontent.com/wuxx/nanoCH32V203/master/doc/CH32FV2x_V3xRM_en.PDF",
    source: "wch-ch32v30x",
  },
  {
    vendor: "wch",
    doc: "CH32V307DS0",
    title: "CH32V30x Datasheet",
    url: "https://arvidtek.com/wp-content/uploads/2025/01/CH32V307DS0.pdf",
    source: "wch-ch32v30x",
  },

  // ── STMicroelectronics ─────────────────────────────────────────
  // Provenance only, not mirrored: ST's site terms (capture 20261020105546 of
  // /content/st_com/en/about/terms-of-use.html) forbid reproducing or
  // distributing its Materials without written permission. www.st.com and
  // www.st.com.cn are blocked for us, so every row needs a pinned capture;
  // ST's CDN gzip-encodes PDFs and Wayback replays that (undici decodes it).
  // Check a capture with pdfinfo before pinning it: the 2024-09-10 UM2502
  // capture is cut at 1 MiB.
  {
    vendor: "st",
    doc: "DS4260",
    title: "USBLC6-2 Very low capacitance ESD protection",
    rev: "Rev 7",
    url: "https://www.st.com/resource/en/datasheet/usblc6-2.pdf",
    fetch: "https://web.archive.org/web/20261117191058id_/https://www.st.com/resource/en/datasheet/usblc6-2.pdf",
  },
  {
    vendor: "st",
    doc: "AN4879",
    title: "Introduction to USB hardware and PCB guidelines using STM32 MCUs",
    rev: "Rev 12",
    url: "https://www.st.com/resource/en/application_note/an4879-introduction-to-usb-hardware-and-pcb-guidelines-using-stm32-mcus-stmicroelectronics.pdf",
    fetch:
      "https://web.archive.org/web/20261001185309id_/https://www.st.com/resource/en/application_note/an4879-introduction-to-usb-hardware-and-pcb-guidelines-using-stm32-mcus-stmicroelectronics.pdf",
  },
  {
    vendor: "st",
    doc: "UM2502",
    title: "STLINK-V3MODS and STLINK-V3MINI debugger/programmer tiny probes for STM32 microcontrollers",
    rev: "Rev 2",
    url: "https://www.st.com/resource/en/user_manual/um2502-stlinkv3mods-and-stlinkv3mini-debuggerprogrammer-tiny-probes-for-stm32-microcontrollers-stmicroelectronics.pdf",
    fetch:
      "https://web.archive.org/web/20231216150458id_/https://www.st.com/resource/en/user_manual/um2502-stlinkv3mods-and-stlinkv3mini-debuggerprogrammer-tiny-probes-for-stm32-microcontrollers-stmicroelectronics.pdf",
  },

  // Keyboard controller rev 2 (2026-11-24): STM32H743ZI MCU + USB3320
  // ULPI PHY + external SPI ADCs + DRV5056 Hall sensors. Provenance only,
  // not mirrored; captures re-verified byte-identical to the private
  // vendor-binaries repo's st/FILES.tsv (gunzipped sha256, 2026-11-24).
  {
    vendor: "st",
    doc: "DS12110",
    title: "STM32H742xI/G, STM32H743xI/G 32-bit Arm Cortex-M7 480MHz MCUs, up to 2MB flash, up to 1MB RAM, 46 com. and analog interfaces",
    rev: "Rev 10",
    url: "https://www.st.com/resource/en/datasheet/stm32h743zi.pdf",
    fetch: "https://web.archive.org/web/20250530154524id_/https://www.st.com/resource/en/datasheet/stm32h743zi.pdf",
    vendorRepo: "st/stm32h743/ds12110-stm32h743zi.pdf",
  },
  {
    vendor: "st",
    doc: "ES0392",
    title: "STM32H742xI/G, STM32H743xI/G, STM32H750xB, STM32H753xI device errata",
    rev: "Rev 15",
    url: "https://www.st.com/resource/en/errata_sheet/es0392-stm32h742xig-stm32h743xig-and-stm32h753xi-device-errata-stmicroelectronics.pdf",
    fetch:
      "https://web.archive.org/web/20260526205148id_/https://www.st.com/resource/en/errata_sheet/es0392-stm32h742xig-stm32h743xig-and-stm32h753xi-device-errata-stmicroelectronics.pdf",
    vendorRepo: "st/stm32h743/es0392-stm32h742xig-and-stm32h743xig-device-errata-stmicroelectronics.pdf",
  },
  {
    vendor: "st",
    doc: "RM0433",
    title: "STM32H742, STM32H743/753 and STM32H750 Value line advanced Arm-based 32-bit MCUs",
    rev: "Rev 8",
    url: "https://www.st.com/resource/en/reference_manual/rm0433-stm32h742-stm32h743-753-and-stm32h750-value-line-advanced-armbased-32bit-mcus-stmicroelectronics.pdf",
    fetch:
      "https://web.archive.org/web/20260626122438id_/https://www.st.com/resource/en/reference_manual/rm0433-stm32h742-stm32h743-753-and-stm32h750-value-line-advanced-armbased-32bit-mcus-stmicroelectronics.pdf",
    vendorRepo:
      "st/stm32h743/rm0433-stm32h742-stm32h743-753-and-stm32h750-value-line-advanced-armbased-32bit-mcus-stmicroelectronics.pdf",
  },
  // Griddle rev 2c MCU (STM32H7R3V8T6) eval-board manuals (2026-12-09):
  // ST powers VDDXSPI at 1.8 V on both boards, read for the 3.3 V
  // supply-current question. Fetched direct from st.com (unblocked
  // 2026-12-01, upstream-access.ts), so no pinned capture.
  {
    vendor: "st",
    doc: "UM3289",
    title: "Discovery kit with STM32H7S7L8 MCU",
    rev: "Rev 4",
    url: "https://www.st.com/resource/en/user_manual/um3289-discovery-kit-with-stm32h7s7l8-mcu-stmicroelectronics.pdf",
    vendorRepo: "st/boards/um3289-discovery-kit-with-stm32h7s7l8-mcu-stmicroelectronics.pdf",
  },
  // Keyboard controller rev 2c SPI signal integrity (2026-12-09): the H7 IBIS
  // package (a zip of .ibs files, the H7R3V8 LQFP-100 among them) for the GPIO
  // driver corners. st.com did not answer from the build host that day, so the
  // pinned capture below.
  {
    vendor: "st",
    doc: "stm32h7_ibis",
    title: "STM32H7 IBIS models",
    rev: "V5.0",
    url: "https://www.st.com/resource/en/ibis_model/stm32h7_ibis.zip",
    fetch: "https://web.archive.org/web/20250911224858id_/https://www.st.com/resource/en/ibis_model/stm32h7_ibis.zip",
    vendorRepo: "st/stm32h7rs/stm32h7-ibis-v5.0.zip",
  },
  // Keyboard controller rev 2 follow-up (2026-11-25): boot-mode and USB-C
  // application notes plus the H7 SVD package (a zip, not a PDF; provenance
  // only). Captures are the newest of each st.com URL, gunzipped sha256
  // recorded in the private vendor-binaries repo's st/FILES.tsv.
  {
    vendor: "st",
    doc: "AN2606",
    title: "Introduction to system memory boot mode on STM32 MCUs",
    rev: "Rev 71",
    url: "https://www.st.com/resource/en/application_note/an2606-introduction-to-system-memory-boot-mode-on-stm32-mcus-stmicroelectronics.pdf",
    fetch:
      "https://web.archive.org/web/20261103193843id_/https://www.st.com/resource/en/application_note/an2606-introduction-to-system-memory-boot-mode-on-stm32-mcus-stmicroelectronics.pdf",
    vendorRepo: "st/stm32h743/an2606-introduction-to-system-memory-boot-mode-on-stm32-mcus-stmicroelectronics.pdf",
  },
  {
    vendor: "st",
    doc: "AN5225",
    title: "Introduction to USB Type-C Power Delivery for STM32 MCUs and MPUs",
    rev: "Rev 7",
    url: "https://www.st.com/resource/en/application_note/an5225-introduction-to-usb-type-c-power-delivery-for-stm32-mcus-and-mpus-stmicroelectronics.pdf",
    fetch:
      "https://web.archive.org/web/20261030110052id_/https://www.st.com/resource/en/application_note/an5225-introduction-to-usb-type-c-power-delivery-for-stm32-mcus-and-mpus-stmicroelectronics.pdf",
    vendorRepo:
      "st/stm32h743/an5225-introduction-to-usb-type-c-power-delivery-for-stm32-mcus-and-mpus-stmicroelectronics.pdf",
  },
  {
    vendor: "st",
    doc: "STM32H7_svd",
    title: "STM32H7 SVD package (STM32H743.svd and the other STM32H7 system view descriptions)",
    rev: "V2.8",
    url: "https://www.st.com/resource/en/svd/stm32h7-svd.zip",
    fetch: "https://web.archive.org/web/20261006213403id_/https://www.st.com/resource/en/svd/stm32h7-svd.zip",
    vendorRepo: "st/stm32h743/stm32h7-svd.zip",
  },
  {
    vendor: "st",
    doc: "DS14581",
    title: "STM32U031x4/6/8 ultra-low-power Arm Cortex-M0+ MCU, up to 64 KB flash and 12 KB SRAM",
    rev: "Rev 2",
    url: "https://www.st.com/resource/en/datasheet/stm32u031c8.pdf",
    vendorRepo: "st/stm32u0/stm32u031c8.pdf",
    source: "mcu-datasheets",
  },
  {
    vendor: "st",
    doc: "DS14395",
    title: "STM32U5Fxxx 2.5D and vector graphics, JPEG codec, LTDC, MIPI DSI, 160 MHz ULP Cortex-M33 MCU, up to 4 MB flash, 3 MB SRAM",
    rev: "Rev 4",
    url: "https://www.st.com/resource/en/datasheet/stm32u5f9vj.pdf",
    vendorRepo: "st/stm32u5/stm32u5f9vj.pdf",
  },
  {
    vendor: "st",
    doc: "DS14102",
    title: "STM32U5Gxxx 2.5D and vector graphics, JPEG codec, LTDC, MIPI DSI, 160 MHz ULP Cortex-M33 MCU, 4 MB flash, 3 MB SRAM, crypto",
    rev: "Rev 5",
    url: "https://www.st.com/resource/en/datasheet/stm32u5g9vj.pdf",
    vendorRepo: "st/stm32u5/stm32u5g9vj.pdf",
  },
  ...ST_BINARY_DOCS,

  // ── Microchip (USB3320/USB3320C ULPI PHY) ──────────────────────
  // www.microchip.com is not blocked, but only the aemDocuments path
  // serves the PDF: the content/dam/mchp and downloads/en/DeviceDoc
  // spellings serve a ~500-byte HTML page (checked 2026-11-24).
  {
    vendor: "microchip",
    doc: "DS00001792E",
    title: "USB3320 Highly Integrated Full Featured Hi-Speed USB 2.0 ULPI Transceiver",
    rev: "E",
    url: "https://ww1.microchip.com/downloads/en/DeviceDoc/00001792E.pdf",
    source: "interface-ic-datasheets",
    vendorRepo: "microchip/usb3320/usb3320-ds00001792e.pdf",
  },
  {
    vendor: "microchip",
    doc: "DS00005796A",
    title: "USB3320C Highly Integrated Full Featured Hi-Speed USB 2.0 ULPI Transceiver",
    rev: "A",
    url: "https://ww1.microchip.com/downloads/aemDocuments/documents/UNG/ProductDocuments/DataSheets/USB3320C-Data-Sheet-DS00005796.pdf",
    source: "interface-ic-datasheets",
    vendorRepo: "microchip/usb3320/usb3320c-ds00005796.pdf",
  },

  // ── Texas Instruments (ADS7953 ADCs, DRV5055/DRV5056 Hall sensors,
  //    REF50xx reference) ──────────────────────────────────────────
  // lit/ds/symlink serves ADS/DRV PDFs to a browser UA, but served HTML
  // error pages for ref5025 (2026-11-24), so REF50xx carries a pinned
  // capture; waybackOriginal needs the same scheme as `url`.
  {
    vendor: "ti",
    doc: "SLVRBH5",
    title: "TPS25947 Design Calculator",
    rev: "01.00.00.00",
    url: "https://www.ti.com/tool/download/SLVRBH5",
    fetch: "https://dr-download.ti.com/design-tools-simulation/calculation-tool/MD-GCpk7Isybb/01.00.00.00/slvrbh5.zip",
    vendorRepo: "ti/calculators/slvrbh5.zip",
  },
  {
    vendor: "ti",
    doc: "SCES942",
    title: "TXU0202 Dual-Bit Fixed Direction Voltage-Level Translator with Schmitt-Trigger Inputs and 3-State Outputs",
    rev: "A",
    url: "https://www.ti.com/lit/ds/symlink/txu0202.pdf",
    vendorRepo: "ti/txu0202.pdf",
  },
  {
    vendor: "ti",
    doc: "SBVM571",
    title: "TPS70933 Unencrypted PSpice Transient Model",
    rev: "A",
    url: "https://www.ti.com/lit/zip/SBVM571A",
    vendorRepo: "ti/models/tps70933/SBVM571A.zip",
  },
  {
    vendor: "ti",
    doc: "SLAS605",
    title: "ADS79xx Pin Compatible, 12-, 10-, 8-Bit, 1-MSPS, 16-, 12-, 8-, 4-Channel, Single-Ended, Serial Interface ADCs",
    rev: "C",
    url: "https://www.ti.com/lit/ds/symlink/ads7953.pdf",
    source: "analog-ic-datasheets",
    vendorRepo: "ti/ads7953.pdf",
  },
  {
    vendor: "ti",
    doc: "SBAS441C",
    title: "ADS7865 dual, 12-bit, 3+3 or 2+2 channel, simultaneous sampling ADC",
    rev: "Rev C",
    url: "https://www.ti.com/lit/ds/symlink/ads7865.pdf",
    vendorRepo: "ti/ads7865.pdf",
  },
  {
    vendor: "ti",
    doc: "SBAS640",
    title: "DRV5055 Ratiometric Linear Hall Effect Sensor",
    rev: "C",
    url: "https://www.ti.com/lit/ds/symlink/drv5055.pdf",
    source: "sensor-datasheets",
    vendorRepo: "ti/drv5055.pdf",
  },
  {
    vendor: "ti",
    doc: "SBAS644",
    title: "DRV5056 Unipolar Ratiometric Linear Hall-Effect Sensor",
    rev: "C",
    url: "https://www.ti.com/lit/ds/symlink/drv5056.pdf",
    source: "sensor-datasheets",
    vendorRepo: "ti/drv5056.pdf",
  },
  {
    vendor: "ti",
    doc: "SBOS410",
    title: "REF50xx Low-Noise, Very Low Drift, Wide VIN Precision Voltage Reference",
    rev: "M",
    url: "https://www.ti.com/lit/ds/symlink/ref5025.pdf",
    fetch: "https://web.archive.org/web/20250211025050id_/https://www.ti.com/lit/ds/symlink/ref5025.pdf",
    source: "analog-ic-datasheets",
    vendorRepo: "ti/ref5025.pdf",
  },

  // ── 3PEAK (TPC512x SPI ADC) ─────────────────────────────────────
  {
    vendor: "3peak",
    doc: "BA20241107A1",
    title: "TPC512x 12-Bit 1-MHz SAR ADC",
    rev: "A1",
    url: "https://static.3peak.com/res/doc/ds/Datasheet_TPC512x.pdf",
    source: "analog-ic-datasheets",
    vendorRepo: "3peak/tpc512x-ds-ba20241107a1.pdf",
  },

  // ── LUTE (1206L resettable PPTC fuses) ──────────────────────────
  {
    vendor: "lute",
    doc: "LUTE_PTC_Datasheet-for-1206L_26_7_2",
    title: "1206L Series Surface Mount Resettable PPTC Devices",
    url: "https://www.lutefuse.com/wp-content/uploads/2026/07/LUTE_PTC_Datasheet-for-1206L_26_7_2.pdf",
    vendorRepo: "lute/1206l.pdf",
  },

  // ── USB-IF ─────────────────────────────────────────────────────
  {
    vendor: "usb-if",
    doc: "HUT 1.5",
    title: "HID Usage Tables 1.5",
    url: "https://www.usb.org/sites/default/files/hut1_5.pdf",
    source: "usb-hid-usage-tables",
  },
  {
    vendor: "usb-if",
    doc: "HID 1.11",
    title: "Device Class Definition for HID 1.11",
    url: "https://www.usb.org/sites/default/files/hid1_11.pdf",
    source: "usb-hid-usage-tables",
  },
  // ── sensor-datasheets (docs-ssh#63, 2026-12-01) ─────────────────────────────────
  // allegro
  {
    vendor: "allegro",
    doc: "A1304-DS",
    title: "A1304 Linear Hall-Effect Sensor IC with Analog Output, Available in a Miniature, Low-Profile Surface Mount Package",
    rev: "Rev. 4",
    url: "https://www.allegromicro.com/-/media/files/datasheets/a1304-datasheet.pdf",
    source: "sensor-datasheets",
  },
  // azoteq
  {
    vendor: "azoteq",
    doc: "iqs318_datasheet",
    title: "IQS318 Datasheet",
    rev: "v1.8",
    url: "https://www.azoteq.com/images/stories/pdf/iqs318_datasheet.pdf",
    source: "sensor-datasheets",
  },
  // gochip
  {
    vendor: "gochip",
    doc: "GH39F",
    title: "GH39F series linear Hall circuit (GH39F 系列线性霍尔电路 产品规格书)",
    rev: "V1.0",
    // golden-chip.com serves the same V1.0 sheet over plain http only, at
    // ~10 KB/s (5.4 MB): the LCSC copy is the url.
    url: "https://datasheet.lcsc.com/datasheet/pdf/327e0c21698a9eb8b2bf3e81e0e0fcc6.pdf",
    source: "sensor-datasheets",
  },
  // hallwee
  {
    vendor: "hallwee",
    doc: "HAL9303",
    title: "HAL9303 线性霍尔传感器 (linear Hall-effect sensor)",
    rev: "V1.2",
    url: "https://datasheet.lcsc.com/datasheet/pdf/73c69f7d49df063508ec839f47154af3.pdf?productCode=C19089525",
    source: "sensor-datasheets",
  },
  {
    vendor: "hallwee",
    doc: "TMR2301A",
    title: "TMR2301A 全极性低功耗磁阻开关 (omnipolar low-power TMR switch)",
    rev: "V3.1",
    url: "https://datasheet.lcsc.com/datasheet/pdf/d23f1706e122becfb62629efa8c3504d.pdf?productCode=C22466036",
    source: "sensor-datasheets",
  },
  // honeywell
  {
    vendor: "honeywell",
    doc: "005850-4-EN",
    title: "SS39ET/SS49E/SS59ET Linear Hall-Effect Sensor ICs",
    rev: "Issue 4 (February 2015)",
    url: "https://prod-edam.honeywell.com/content/dam/honeywell-edam/sps/siot/en-us/products/sensors/magnetic-sensors/linear-and-angle-sensor-ics/common/documents/sps-siot-ss39et-ss49e-ss59et-product-sheet-005850-3-en-ciid-50359.pdf",
    source: "sensor-datasheets",
  },
  // magntek
  {
    vendor: "magntek",
    doc: "MT910X",
    title: "MT910X Ratiometric Linear Hall-Effect IC, Analog Output",
    rev: "Rev 2.1",
    url: "https://www.novosns.com/en/datasheet/MT9102ET/MT9102.pdf",
    source: "sensor-datasheets",
  },
  {
    vendor: "magntek",
    doc: "MT910XDT-1616",
    title: "MT910XDT-1616 Ratiometric Linear Hall-Effect IC, Analog Output",
    rev: "Rev 1.0",
    url: "https://www.novosns.com/datasheet/MT9102DT-1616/MT9102.pdf",
    source: "sensor-datasheets",
  },
  // multidimension
  {
    vendor: "multidimension",
    doc: "TMR2617S-AAC",
    title: "TMR2617S-AAC Low Power Large Range TMR Linear Magnetic Sensor",
    rev: "Version 1.1.3",
    url: "https://www.dowaytech.com/en/res/202408/21/dd53d68876041b0f.pdf",
    source: "sensor-datasheets",
  },
  // semiment
  {
    vendor: "semiment",
    doc: "SC4391_EN",
    title: "SC4391 Configurable Digital Output High-speed Linear Hall",
    rev: "Rev.A1.0",
    url: "https://www.semiment.com/en/UploadFiles/6704/SC4391_EN.pdf",
    source: "sensor-datasheets",
  },
  {
    vendor: "semiment",
    doc: "SC4702_CN",
    title: "SC470X 超低功耗高速线性霍尔传感器 (SC4702/SC4703 ultra-low-power high-speed linear Hall sensor)",
    rev: "Rev.A1.3",
    url: "https://www.semiment.com/UploadFiles/6747/SC4702_CN.pdf",
    source: "sensor-datasheets",
  },
  {
    vendor: "semiment",
    doc: "SC4823_CN",
    title: "SC4823 带休眠及唤醒功能的低功耗高速线性霍尔 (low-power high-speed linear Hall with sleep and wake-up)",
    rev: "Rev.A1.1",
    url: "https://www.semiment.com/UploadFiles/6752/SC4823_CN.pdf",
    source: "sensor-datasheets",
  },
  // tdk
  {
    vendor: "tdk",
    doc: "sensor_angle-tmr-angle_tas_en",
    title: "TAS Series High-Precision TMR Angle Sensors with Analog Output (product catalog)",
    rev: "Oct/2020",
    url: "https://product.tdk.com/system/files/dam/doc/product/sensor/angle/tmr-angle/catalog/sensor_angle-tmr-angle_tas_en.pdf",
    fetch: "https://web.archive.org/web/20250909062352id_/https://product.tdk.com/system/files/dam/doc/product/sensor/angle/tmr-angle/catalog/sensor_angle-tmr-angle_tas_en.pdf",
    source: "sensor-datasheets",
  },
  // ti
  {
    vendor: "ti",
    doc: "SBOS929",
    title: "OPT3004 Ambient Light Sensor (ALS) With Excellent Angular IR Rejection",
    rev: "A",
    url: "https://www.ti.com/lit/ds/symlink/opt3004.pdf",
    source: "sensor-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLYS030",
    title: "TMAG5123 In-Plane, High-Precision, High-Voltage, Hall-Effect Switch",
    rev: "SLYS030 (May 2021, no revision letter)",
    url: "https://www.ti.com/lit/ds/symlink/tmag5123.pdf",
    source: "sensor-datasheets",
  },
  // vishay
  {
    vendor: "vishay",
    doc: "81147",
    title: "TCST2103, TCST2202, TCST2300 Transmissive Optical Sensor with Phototransistor Output",
    rev: "Rev. 1.0, 17-Aug-09",
    url: "https://www.vishay.com/docs/81147/tcst2103.pdf",
    source: "sensor-datasheets",
  },
  {
    vendor: "vishay",
    doc: "83765",
    title: "TCST1230 Transmissive Optical Sensor with Phototransistor Output",
    rev: "Rev. 2.0, 21-Sep-12",
    url: "https://www.vishay.com/docs/83765/tcst1230.pdf",
    source: "sensor-datasheets",
  },
  // ── analog-ic-datasheets (docs-ssh#63, 2026-12-01) ──────────────────────────────
  // adi
  {
    vendor: "adi",
    doc: "AD7490",
    title: "AD7490 16-Channel, 1 MSPS, 12-Bit ADC with Sequencer",
    rev: "E",
    url: "https://www.analog.com/media/en/technical-documentation/data-sheets/AD7490.pdf",
    fetch: "https://web.archive.org/web/20251017123706id_/https://www.analog.com/media/en/technical-documentation/data-sheets/AD7490.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "adi",
    doc: "AD7606",
    title: "AD7606/AD7606-6/AD7606-4 8-/6-/4-Channel DAS with 16-Bit, Bipolar Input, Simultaneous Sampling ADC",
    rev: "G",
    url: "https://www.analog.com/media/en/technical-documentation/data-sheets/ad7606_7606-6_7606-4.pdf",
    fetch: "https://web.archive.org/web/20261031064551id_/https://www.analog.com/media/en/technical-documentation/data-sheets/ad7606_7606-6_7606-4.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "adi",
    doc: "AD7949",
    title: "AD7949 14-Bit, 8-Channel, 250 kSPS PulSAR ADC",
    rev: "F",
    url: "https://www.analog.com/media/en/technical-documentation/data-sheets/AD7949.pdf",
    fetch: "https://web.archive.org/web/20260921124350id_/https://www.analog.com/media/en/technical-documentation/data-sheets/AD7949.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "adi",
    doc: "LTC2358-16",
    title: "LTC2358-16 Buffered Octal, 16-Bit, 200ksps/Ch Differential +/-10.24V ADC with 30VP-P Common Mode Range",
    rev: "A",
    url: "https://www.analog.com/media/en/technical-documentation/data-sheets/ltc2358-16.pdf",
    fetch: "https://web.archive.org/web/20261022234130id_/https://www.analog.com/media/en/technical-documentation/data-sheets/ltc2358-16.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "adi",
    doc: "MT-101",
    title: "MT-101 Tutorial: Decoupling Techniques",
    url: "https://www.analog.com/media/en/training-seminars/tutorials/MT-101.pdf",
    fetch: "https://web.archive.org/web/20261126113342id_/https://www.analog.com/media/en/training-seminars/tutorials/MT-101.pdf",
    source: "analog-ic-datasheets",
  },
  // microchip
  {
    vendor: "microchip",
    doc: "DS20002039",
    title: "MCP4725 12-Bit Digital-to-Analog Converter with EEPROM Memory",
    rev: "E",
    url: "https://ww1.microchip.com/downloads/en/DeviceDoc/MCP4725-Data-Sheet-20002039E.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "microchip",
    doc: "DS20006539",
    title: "PAC195X Single/Multi-Channel Power Monitor with Accumulator, 32V Full-Scale Range",
    rev: "B",
    url: "https://ww1.microchip.com/downloads/en/DeviceDoc/PAC195X-Family-Data-Sheet-20006539B.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "microchip",
    doc: "DS21298",
    title: "MCP3204/3208 2.7V 4-Channel/8-Channel 12-Bit A/D Converters with SPI Serial Interface",
    rev: "E",
    url: "https://ww1.microchip.com/downloads/en/DeviceDoc/21298e.pdf",
    source: "analog-ic-datasheets",
  },
  // nexperia
  {
    vendor: "nexperia",
    doc: "74HC_HCT4051",
    title: "74HC4051; 74HCT4051 8-channel analog multiplexer/demultiplexer",
    rev: "v.12",
    url: "https://assets.nexperia.com/documents/data-sheet/74HC_HCT4051.pdf",
    fetch: "https://web.archive.org/web/20260310155316id_/https://assets.nexperia.com/documents/data-sheet/74HC_HCT4051.pdf",
    source: "analog-ic-datasheets",
  },
  // renesas
  {
    vendor: "renesas",
    doc: "FN3316",
    title: "CD4051BMS, CD4052BMS, CD4053BMS CMOS Analog Multiplexers/Demultiplexers",
    rev: "Rev 0.00",
    url: "https://www.renesas.com/en/document/dst/cd4051bms-cd4052bms-cd4053bms-datasheet",
    source: "analog-ic-datasheets",
  },
  // ti
  {
    vendor: "ti",
    doc: "SBAS582",
    title: "ADS868x 16-Bit, 500-kSPS, 4- and 8-Channel, Single-Supply, SAR ADCs with Bipolar Input Ranges",
    rev: "C",
    url: "https://www.ti.com/lit/ds/symlink/ads8688.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SBAS817",
    title: "ADS816x 8-Channel, 16-Bit, 1MSPS, SAR ADC With Direct Sensor Interface",
    rev: "D",
    url: "https://www.ti.com/lit/ds/symlink/ads8166.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SBAS950",
    title: "ADS131M08 8-Channel, Simultaneously-Sampling, 24-Bit, Delta-Sigma ADC",
    rev: "B",
    url: "https://www.ti.com/lit/ds/symlink/ads131m08.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SBOS448",
    title: "INA219 Zero-Drift, Bidirectional Current/Power Monitor With I2C Interface",
    rev: "G",
    url: "https://www.ti.com/lit/ds/symlink/ina219.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SBOS547",
    title: "INA226 36V, 16-Bit, Ultra-Precise I2C Output Current, Voltage, and Power Monitor With Alert",
    rev: "C",
    url: "https://www.ti.com/lit/ds/symlink/ina226.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SBOS561",
    title: "TLV320x 40ns, microPOWER, Push-Pull Output Comparators",
    rev: "C",
    url: "https://www.ti.com/lit/ds/symlink/tlv3201.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SBOS741",
    title: "INAx180 Low- and High-Side Voltage Output, Current-Sense Amplifiers",
    rev: "H",
    url: "https://www.ti.com/lit/ds/symlink/ina180.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SBOS833",
    title: "TLV900x Low-Power, RRIO, 1-MHz Operational Amplifier for Cost-Sensitive Systems",
    rev: "R",
    url: "https://www.ti.com/lit/ds/symlink/tlv9002.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCAS291",
    title: "SN74LVC138A 3-Line to 8-Line Decoders/Demultiplexers",
    rev: "W",
    url: "https://www.ti.com/lit/ds/symlink/sn74lvc138a.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCDS019",
    title: "SN74CBT3251 1-of-8 FET Multiplexer and Demultiplexer",
    rev: "M",
    url: "https://www.ti.com/lit/ds/symlink/sn74cbt3251.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCDS039",
    title: "SN74CBTLV3253 Low-Voltage Dual 1-of-4 FET Multiplexer/Demultiplexer",
    rev: "K",
    url: "https://www.ti.com/lit/ds/symlink/sn74cbtlv3253.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCDS054",
    title: "SN74CBTLV3251 Low-Voltage 1-of-8 FET Multiplexer/Demultiplexer",
    rev: "J",
    url: "https://www.ti.com/lit/ds/symlink/sn74cbtlv3251.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCDS145",
    title: "SN74CB3Q3253 Dual 1-of-4 FET Multiplexer/Demultiplexer 2.5V-3.3V Low-Voltage High-Bandwidth Bus Switch",
    rev: "D",
    url: "https://www.ti.com/lit/ds/symlink/sn74cb3q3253.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCDS173",
    title: "SN74CB3Q3251 1-of-8 FET Multiplexer/Demultiplexer 2.5V-3.3V Low-voltage High-bandwidth BUS Switch",
    rev: "B",
    url: "https://www.ti.com/lit/ds/symlink/sn74cb3q3251.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCDS174",
    title: "TS5A3159 1-Ohm SPDT Analog Switch",
    rev: "D",
    url: "https://www.ti.com/lit/ds/symlink/ts5a3159.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCDS188",
    title: "TS3A5017 Dual SP4T Analog Switch / Multiplexer / Demultiplexer",
    rev: "G",
    url: "https://www.ti.com/lit/ds/symlink/ts3a5017.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCDS388",
    title: "TMUX1108 5V / +/-2.5V, Low-Leakage-Current, 8:1 Precision Multiplexer",
    rev: "B",
    url: "https://www.ti.com/lit/ds/symlink/tmux1108.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCDS389",
    title: "TMUX1208 5-V Bidirectional 8:1, 1-Channel Multiplexer; TMUX1209 5-V Bidirectional 4:1, 2-Channel Multiplexer",
    rev: "C",
    url: "https://www.ti.com/lit/ds/symlink/tmux1208.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCDS391",
    title: "TMUX1574 Low-Capacitance, 2:1 (SPDT) 4-Channel, Powered-Off Protected Switch with 1.8 V Logic",
    rev: "C",
    url: "https://www.ti.com/lit/ds/symlink/tmux1574.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCDS393",
    title: "TMUX1204 5-V, 4:1, General Purpose Analog Multiplexer",
    rev: "A",
    url: "https://www.ti.com/lit/ds/symlink/tmux1204.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCDS406",
    title: "TMUX1109 5V, +/-2.5V, Low-Leakage-Current, 4:1, 2-Channel Precision Multiplexer",
    rev: "A",
    url: "https://www.ti.com/lit/ds/symlink/tmux1109.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCDS426",
    title: "TMUX13xx 5-V, Bidirectional 8:1, 1-Channel and 4:1, 2-Channel Multiplexers with Injection Current Control",
    rev: "E",
    url: "https://www.ti.com/lit/ds/symlink/tmux1308.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCEA035",
    title: "Selecting the Right Level-Translation Solution",
    rev: "A",
    url: "https://www.ti.com/lit/an/scea035a/scea035a.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCES219",
    title: "SN74LVC1G32 Single 2-Input Positive-OR Gate",
    rev: "W",
    url: "https://www.ti.com/lit/ds/symlink/sn74lvc1g32.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCHS047",
    title: "CD405xB CMOS Single 8-Channel Analog Multiplexer or Demultiplexer With Logic-Level Conversion",
    rev: "O",
    url: "https://www.ti.com/lit/ds/symlink/cd4051b.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCHS122",
    title: "CDx4HC405x, CD4HCT405x High-Speed CMOS Logic Analog Multiplexer and Demultiplexer",
    rev: "O",
    url: "https://www.ti.com/lit/ds/symlink/cd74hc4051.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCHS209",
    title: "CD74HCx4067 High-Speed CMOS Logic 16-Channel Analog Multiplexer and Demultiplexer",
    rev: "D",
    url: "https://www.ti.com/lit/ds/symlink/cd74hc4067.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCLS428",
    title: "SN74LV4051A 8-Channel Analog Multiplexers and Demultiplexers",
    rev: "K",
    url: "https://www.ti.com/lit/ds/symlink/sn74lv4051a.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLAS708",
    title: "ADS794x Ultra-Low Power, 12-, 10-, and 8-Bit, Dual-Channel, SAR ADCs",
    rev: "A",
    url: "https://www.ti.com/lit/ds/symlink/ads7947.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLASET8",
    title: "TAS2110 6.1-W Digital Input Audio Class-D Amplifier With Integrated 11-V Class-H Boost",
    url: "https://www.ti.com/lit/ds/symlink/tas2110.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLAU514",
    title: "18 bit, 10kSPS Data Acquisition (DAQ) Block Optimized for Ultra Low Power < 1 mW",
    url: "https://www.ti.com/lit/ug/slau514/slau514.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLVSE13",
    title: "TLV703x and TLV704x Small-Size, Nanopower, Low-Voltage Comparators",
    rev: "J",
    url: "https://www.ti.com/lit/ds/symlink/tlv7031.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SNAS298",
    title: "ADC128S102 8-Channel, 500-ksps to 1-Msps, 12-Bit A/D Converter",
    rev: "G",
    url: "https://www.ti.com/lit/ds/symlink/adc128s102.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SNOSDK9",
    title: "TLV321x and TLV322x 40ns High-Speed Comparators with Rail-to-Rail Input",
    rev: "C",
    url: "https://www.ti.com/lit/ds/symlink/tlv3211.pdf",
    source: "analog-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "TIDUAD9",
    title: "Fast Settling 16-bit 1MSPS Multiplexed Data Acquisition Reference Design",
    url: "https://www.ti.com/lit/ug/tiduad9/tiduad9.pdf",
    source: "analog-ic-datasheets",
  },
  // ── interface-ic-datasheets (docs-ssh#63, 2026-12-01) ───────────────────────────
  // awinic
  {
    vendor: "awinic",
    doc: "AW20108",
    title: "AW20108 9x12 Matrix LED Driver with Auto Breath",
    rev: "V1.5",
    url: "https://doc.awinic.com/doc/202311/4136666f-9506-4ad2-9309-0e08afdd2778.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "awinic",
    doc: "AW20216S",
    title: "AW20216S 18x12 Matrix LED Driver with Auto Breath",
    rev: "V2.0",
    url: "https://doc.awinic.com/doc/202412/a055779b-49c0-4d09-8f04-73029f44b72b.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "awinic",
    doc: "AW88082QNR",
    title: "AW88082QNR 3.1 W Digital Input Mono Digital Smart K Audio Amplifier with I2C Control Interface",
    rev: "V1.1",
    url: "https://doc.awinic.com/doc/202508/b683d7b2-bd55-44bc-858d-f672b693ebc9.pdf",
    source: "interface-ic-datasheets",
  },
  // broadcom
  {
    vendor: "broadcom",
    doc: "AV02-0940EN",
    title: "6N137, HCNW137, HCNW2601, HCNW2611, HCPL-0600, HCPL-0601, HCPL-0611, HCPL-0630, HCPL-0631, HCPL-0661, HCPL-2601, HCPL-2611, HCPL-2630, HCPL-2631, HCPL-4661 High CMR, High Speed TTL Compatible Optocouplers",
    rev: "March 9, 2021",
    url: "https://docs.broadcom.com/doc/6N137-HCNW137-2601-2611-HCPL-0600-0601-0611-0630-0631-0661-2601-2611-2630-2631-4661-High-CMR-High-Speed-TTL-Compatible-Optocouplers-DS",
    source: "interface-ic-datasheets",
  },
  // diodes
  {
    vendor: "diodes",
    doc: "DS41285",
    title: "PI3USB102G USB 2.0 High-Speed (480 Mbps) Switch with 5V Protection with Improved Ioff Voltage Range",
    rev: "Rev 1-2",
    url: "https://www.diodes.com/assets/Datasheets/PI3USB102G.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "diodes",
    doc: "DS44731",
    title: "PI3USB102E USB 2.0 High-Speed (480 Mbps) Switch with 5V Protection",
    rev: "Rev 2-2",
    url: "https://www.diodes.com/assets/Datasheets/PI3USB102E.pdf",
    source: "interface-ic-datasheets",
  },
  // infineon
  {
    vendor: "infineon",
    doc: "AN91445",
    title: "AN91445 Antenna Design and RF Layout Guidelines",
    rev: "Rev. *H",
    url: "https://www.infineon.com/assets/row/public/documents/cross-divisions/42/infineon-an91445-antenna-design-and-rf-layout-guidelines-applicationnotes-en.pdf",
    source: "interface-ic-datasheets",
  },
  // intel
  {
    vendor: "intel",
    doc: "UTMI",
    title: "USB 2.0 Transceiver Macrocell Interface (UTMI) Specification",
    rev: "Version 1.05",
    url: "https://www.intel.com/content/dam/www/public/us/en/documents/technical-specifications/usb2-transceiver-macrocell-interface-specification.pdf",
    source: "interface-ic-datasheets",
  },
  // johanson
  {
    vendor: "johanson",
    doc: "2450AT18D0100001E",
    title: "2.45 GHz RF Chip Antenna 2450AT18D0100001E",
    rev: "Rev 5.0",
    url: "https://www.johansontechnology.com/docs/3791/Antenna-2450AT18D0100001E-Rev5.0.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "johanson",
    doc: "johanson-understanding-chip-antennas-handbook",
    title: "Understanding Chip Antennas Handbook",
    url: "https://www.johansontechnology.com/docs/4469/johanson-understanding-chip-antennas-handbook.pdf",
    source: "interface-ic-datasheets",
  },
  // lumissil
  {
    vendor: "lumissil",
    doc: "IS31FL3741A",
    title: "IS31FL3741A 39x9 Dots Matrix LED Driver",
    rev: "Rev. D",
    url: "https://www.lumissil.com/assets/pdf/core/IS31FL3741A_DS.pdf",
    source: "interface-ic-datasheets",
  },
  // microchip
  {
    vendor: "microchip",
    doc: "doc8388",
    title: "AVR1017: XMEGA - USB Hardware Design Recommendations",
    rev: "8388A",
    url: "https://ww1.microchip.com/downloads/en/Appnotes/doc8388.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "microchip",
    doc: "DS00001970A",
    title: "AN1970 USB Hub Configuration Guide",
    rev: "A",
    url: "https://ww1.microchip.com/downloads/aemDocuments/documents/OTH/ApplicationNotes/ApplicationNotes/00001970A.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "microchip",
    doc: "DS00002153A",
    title: "AN2153 USB Commands for the USB57xx Hub Feature Controller",
    rev: "A",
    url: "https://ww1.microchip.com/downloads/en/AppNotes/00002153A.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "microchip",
    doc: "DS00002164B",
    title: "LAN8710A/LAN8710Ai Small Footprint MII/RMII 10/100 Ethernet Transceiver with HP Auto-MDIX and flexPWR Technology",
    rev: "B",
    url: "https://ww1.microchip.com/downloads/en/DeviceDoc/00002164B.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "microchip",
    doc: "DS00002646A",
    title: "USB334x Enhanced Single Supply Hi-Speed USB ULPI Transceiver",
    rev: "A",
    url: "https://ww1.microchip.com/downloads/en/DeviceDoc/USB334x-Data-Sheet-DS00002646A.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "microchip",
    doc: "DS00002954A",
    title: "AN 20.2 USB 2.0 High Speed Interface Design",
    rev: "A",
    url: "https://ww1.microchip.com/downloads/en/AppNotes/AN20.2-Application-Note-DS00002954A.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "microchip",
    doc: "DS00003003A",
    title: "USB3320 Hardware Design Checklist",
    rev: "A",
    url: "https://ww1.microchip.com/downloads/en/DeviceDoc/USB3320-Hardware-Design-Checklist-00003003A.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "microchip",
    doc: "dwusb83db",
    title: "DWUSB83 Complete USB2.0 Digital Wireless Audio Dongle Data Brief",
    rev: "Revision 0.8 (06-02-11)",
    url: "https://ww1.microchip.com/downloads/en/DeviceDoc/dwusb83db.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "microchip",
    doc: "evb3320user",
    title: "EVB-USB3320 USB Transceiver Evaluation Board User Manual",
    rev: "Revision 1.0 (02-09-10)",
    url: "https://ww1.microchip.com/downloads/en/DeviceDoc/evb3320user.pdf",
    source: "interface-ic-datasheets",
  },
  // msksemi
  {
    vendor: "msksemi",
    doc: "FSUSB42MUX-MS",
    title: "FSUSB42MUX-MS/FSUSB42UMX-MS Product specification",
    url: "https://atta.szlcsc.com/upload/public/pdf/source/20250904/D5F326C63EA45701F8212790054BE9D2.pdf",
    source: "interface-ic-datasheets",
  },
  // nexperia
  {
    vendor: "nexperia",
    doc: "BAT54-Q",
    title: "BAT54-Q Schottky barrier diode",
    rev: "15 June 2021",
    url: "https://assets.nexperia.com/documents/data-sheet/BAT54-Q.pdf",
    fetch: "https://web.archive.org/web/20260606193809id_/https://assets.nexperia.com/documents/data-sheet/BAT54-Q.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "nexperia",
    doc: "BAV70_SER",
    title: "BAV70 series High-speed switching diodes",
    rev: "Rev. 8",
    url: "https://assets.nexperia.com/documents/data-sheet/BAV70_SER.pdf",
    fetch: "https://web.archive.org/web/20260811191811id_/https://assets.nexperia.com/documents/data-sheet/BAV70_SER.pdf",
    source: "interface-ic-datasheets",
  },
  // nxp
  {
    vendor: "nxp",
    doc: "NX3DV221",
    title: "NX3DV221 High-speed USB 2.0 switch with enable",
    rev: "Rev. 4",
    url: "https://www.nxp.com/docs/en/data-sheet/NX3DV221.pdf",
    source: "interface-ic-datasheets",
  },
  // onsemi
  {
    vendor: "onsemi",
    doc: "FSUSB42/D",
    title: "FSUSB42 Low-Power, Two-Port, High-Speed, USB2.0 (480 Mbps) UART Switch",
    rev: "Rev. 3",
    url: "https://www.onsemi.com/pdf/datasheet/fsusb42-d.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "onsemi",
    doc: "FSUSB43/D",
    title: "FSUSB43 Low-Power, Two-Port, High-Speed, USB2.0 (480 Mbps) Switch",
    rev: "Rev. 5",
    url: "https://www.onsemi.com/pdf/datasheet/fsusb43-d.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "onsemi",
    doc: "FUSB301A/D",
    title: "FUSB301A Autonomous USB Type-C Controller with Configurable I2C Address",
    rev: "Rev. 1",
    url: "https://www.onsemi.com/download/data-sheet/pdf/fusb301a-d.pdf",
    source: "interface-ic-datasheets",
  },
  // rohm
  {
    vendor: "rohm",
    doc: "66AN067E",
    title: "PCB Layout for TVS Diodes",
    rev: "Rev.001",
    url: "https://fscdn.rohm.com/en/products/databook/applinote/discrete/diodes/pcb_layout_for_tvs_diodes_an-e.pdf",
    source: "interface-ic-datasheets",
  },
  // sgmicro
  {
    vendor: "sgmicro",
    doc: "SGM7227",
    title: "SGM7227 High Speed USB 2.0 (480Mbps) DPDT Analog Switch",
    rev: "REV.B.2",
    url: "https://www.sg-micro.com/rect/assets/7f51690b-df0a-469d-bc9e-611fa03c70c2/SGM7227.pdf",
    source: "interface-ic-datasheets",
  },
  // sharp
  {
    vendor: "sharp",
    doc: "OP18002EN",
    title: "PC817XxNSZ1B Series DIP 4pin Photocoupler",
    rev: "Jan.15.2018",
    url: "https://global.sharp/products/device/lineup/data/pdf/datasheet/PC817XxNSZ1B_e.pdf",
    source: "interface-ic-datasheets",
  },
  // silabs
  {
    vendor: "silabs",
    doc: "AN895",
    title: "AN895: IEC 61000-4-2 ESD System Level Protection",
    rev: "Rev. 0.3",
    url: "https://www.silabs.com/documents/public/application-notes/AN895.pdf",
    fetch: "https://web.archive.org/web/20250910090757id_/https://www.silabs.com/documents/public/application-notes/AN895.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "silabs",
    doc: "UG103.17",
    title: "UG103.17: Wi-Fi Coexistence Fundamentals",
    rev: "Rev. 0.4",
    url: "https://www.silabs.com/documents/public/user-guides/ug103-17-wi-fi-coexistence-fundamentals.pdf",
    fetch: "https://web.archive.org/web/20261009232446id_/https://www.silabs.com/documents/public/user-guides/ug103-17-wi-fi-coexistence-fundamentals.pdf",
    source: "interface-ic-datasheets",
  },
  // ti
  {
    vendor: "ti",
    doc: "SCDS220",
    title: "TS3USB221 High-Speed USB 2.0 (480Mbps) 1:2 Multiplexer or Demultiplexer Switch with Single Enable",
    rev: "M",
    url: "https://www.ti.com/lit/ds/symlink/ts3usb221.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCDS255",
    title: "TS3USB30E ESD-Protected, High-Speed USB 2.0 (480Mbps) 1:2 Multiplexer/Demultiplexer Switch With Single Enable",
    rev: "H",
    url: "https://www.ti.com/lit/ds/symlink/ts3usb30e.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCDS263",
    title: "TS3USB221E High-Speed USB 2.0 (480Mbps) 1:2 Multiplexer - Demultiplexer Switch With Single Enable and IEC Level 3 ESD Protection",
    rev: "E",
    url: "https://www.ti.com/lit/ds/symlink/ts3usb221e.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCDS277",
    title: "TS3USB221A ESD Protected, High-Speed USB 2.0 (480Mbps) 1:2 Multiplexer and Demultiplexer Switch With Single Enable",
    rev: "C",
    url: "https://www.ti.com/lit/ds/symlink/ts3usb221a.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCDS337",
    title: "TS3USB3000 DPDT USB 2.0 High-Speed and Mobile High-Definition Link (MHL) 6.1-GHz Switch",
    rev: "F",
    url: "https://www.ti.com/lit/ds/symlink/ts3usb3000.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCES639",
    title: "TXB0101 1-Bit Bidirectional Level-Shifting and Voltage Translator With Auto Direction-Sensing and +-15kV ESD Protection",
    rev: "F",
    url: "https://www.ti.com/lit/ds/symlink/txb0101.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SCPS206",
    title: "TCA9543A Low Voltage 2-Channel I2C Bus Switch With Interrupt Logic And Reset",
    rev: "B",
    url: "https://www.ti.com/lit/ds/symlink/tca9543a.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLASF52",
    title: "TMUXHS221 USB 2.0 480 Mbps 2:1/1:2 Multiplexer/Demultiplexer Switch",
    rev: "A",
    url: "https://www.ti.com/lit/ds/symlink/tmuxhs221.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLLA414",
    title: "High-Speed Layout Guidelines for Signal Conditioners and USB Hubs",
    rev: "A",
    url: "https://www.ti.com/lit/an/slla414a/slla414a.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLLA432",
    title: "USB System Design Considerations: Switches and Redrivers",
    url: "https://www.ti.com/lit/wp/slla432/slla432.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLVSBQ9",
    title: "TPD4E1U06 Quad-Channel, High-Speed ESD Protection Device",
    rev: "E",
    url: "https://www.ti.com/lit/ds/symlink/tpd4e1u06.pdf",
    source: "interface-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SPRAAR7",
    title: "High-Speed Interface Layout Guidelines",
    rev: "J",
    url: "https://www.ti.com/lit/an/spraar7j/spraar7j.pdf",
    source: "interface-ic-datasheets",
  },
  // toradex
  {
    vendor: "toradex",
    doc: "102492",
    title: "Layout Design Guide",
    rev: "V1.0",
    url: "https://docs.toradex.com/102492-layout-design-guide.pdf",
    source: "interface-ic-datasheets",
  },
  // ulpi
  {
    vendor: "ulpi",
    doc: "ULPI",
    title: "UTMI+ Low Pin Interface (ULPI) Specification",
    rev: "Revision 1.1",
    url: "https://www.sparkfun.com/datasheets/Components/SMD/ULPI_v1_1.pdf",
    source: "interface-ic-datasheets",
  },
  // usb-if
  {
    vendor: "usb-if",
    doc: "USB2-ECS",
    title: "USB 2.0 Electrical Compliance Test Specification",
    rev: "Version 1.08",
    url: "https://usb.org/sites/default/files/USB2%20Electrical%20Compliance%20Specification%20v1.08.pdf",
    source: "interface-ic-datasheets",
  },
  // vishay
  {
    vendor: "vishay",
    doc: "86455",
    title: "1N4148WS Small Signal Fast Switching Diode",
    rev: "Rev. 1.2, 03-Mar-2026",
    url: "https://www.vishay.com/docs/86455/1n4148ws.pdf",
    source: "interface-ic-datasheets",
  },
  // winbond
  {
    vendor: "winbond",
    doc: "W25Q128JV",
    title: "W25Q128JV 3V 128M-Bit Serial Flash Memory with Dual/Quad SPI",
    rev: "Revision I",
    url: "https://www.winbond.com/resource-files/W25Q128JV%20RevI%2008232021%20Plus.pdf",
    source: "interface-ic-datasheets",
  },
  // worldsemi
  {
    vendor: "worldsemi",
    doc: "WS2812B-4020",
    title: "WS2812B-4020 Intelligent control LED integrated light source",
    rev: "V1.2",
    url: "https://www.peace-corp.co.jp/data/WS2812B-4020_V1.2_EN.pdf",
    source: "interface-ic-datasheets",
  },
  // ── power-ic-datasheets (docs-ssh#63, 2026-12-01) ───────────────────────────────
  // adi
  {
    vendor: "adi",
    doc: "LT1965",
    title: "LT1965 - 1.1A, Low Noise, Low Dropout Linear Regulator",
    rev: "B",
    url: "https://www.analog.com/media/en/technical-documentation/data-sheets/1965fb.pdf",
    fetch: "https://web.archive.org/web/20250906035449id_/https://www.analog.com/media/en/technical-documentation/data-sheets/1965fb.pdf",
    vendorRepo: "adi/lt1965.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "adi",
    doc: "AD7938_7939",
    title: "AD7938/AD7939 8-channel, 1.5 MSPS, 12-bit and 10-bit parallel ADCs with a sequencer",
    rev: "Rev F",
    url: "https://www.analog.com/media/en/technical-documentation/data-sheets/AD7938_7939.pdf",
    fetch: "https://web.archive.org/web/20240717025217id_/https://www.analog.com/media/en/technical-documentation/data-sheets/AD7938_7939.pdf",
    vendorRepo: "adi/ad7938-ad7939-revf.pdf",
  },
  {
    vendor: "adi",
    doc: "LT3065",
    title: "LT3065 Series 45V VIN, 500mA Low Noise, Linear Regulator with Programmable Current Limit and Power Good",
    rev: "F",
    url: "https://www.analog.com/media/en/technical-documentation/data-sheets/lt3065.pdf",
    fetch: "https://web.archive.org/web/20250911221646id_/https://www.analog.com/media/en/technical-documentation/data-sheets/lt3065.pdf",
    vendorRepo: "adi/lt3065.pdf",
    source: "power-ic-datasheets",
  },
  // analog
  {
    vendor: "analog",
    doc: "3256fb",
    title: "LTC3256 Wide VIN Range Dual Output 350mA Step-Down Charge Pump with Watchdog Timer",
    rev: "B",
    url: "https://www.analog.com/media/en/technical-documentation/data-sheets/3256fb.pdf",
    fetch: "https://web.archive.org/web/20260212095256id_/https://www.analog.com/media/en/technical-documentation/data-sheets/3256fb.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "analog",
    doc: "LTC3245",
    title: "LTC3245 Wide VIN Range, Low Noise, 250mA Buck-Boost Charge Pump",
    rev: "C",
    url: "https://www.analog.com/media/en/technical-documentation/data-sheets/ltc3245.pdf",
    fetch: "https://web.archive.org/web/20240805074129id_/https://www.analog.com/media/en/technical-documentation/data-sheets/ltc3245.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "analog",
    doc: "MAX17048-MAX17049",
    title: "MAX17048/MAX17049 3uA 1-Cell/2-Cell Fuel Gauge with ModelGauge",
    rev: "Rev 7",
    url: "https://www.analog.com/media/en/technical-documentation/data-sheets/max17048-max17049.pdf",
    fetch: "https://web.archive.org/web/20261111094039id_/https://www.analog.com/media/en/technical-documentation/data-sheets/max17048-max17049.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "analog",
    doc: "MAX77757",
    title: "MAX77757 3.15A USB Type-C Autonomous Charger with JEITA for 1-Cell Li-ion/LiFePO4 Batteries",
    rev: "Rev 2",
    url: "https://www.analog.com/media/en/technical-documentation/data-sheets/MAX77757.pdf",
    fetch: "https://web.archive.org/web/20260117162428id_/https://www.analog.com/media/en/technical-documentation/data-sheets/MAX77757.pdf",
    source: "power-ic-datasheets",
  },
  // bourns
  {
    vendor: "bourns",
    doc: "SRP7028A",
    title: "SRP7028A Series - Shielded Power Inductors",
    rev: "11/26",
    url: "https://www.bourns.com/docs/product-datasheets/srp7028a.pdf",
    source: "power-ic-datasheets",
  },
  // coilcraft
  {
    vendor: "coilcraft",
    doc: "1529",
    title: "Shielded Power Inductors - XGL4020",
    rev: "1529-1 (02/19/26)",
    url: "https://www.coilcraft.com/getmedia/76c9c081-4945-4c85-9129-9356e1ad6734/xgl4020.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "coilcraft",
    doc: "1575",
    title: "Shielded Power Inductors - XGL4030",
    rev: "1575-1 (02/19/26)",
    url: "https://www.coilcraft.com/getmedia/032d9c73-4222-482f-b6bc-7808590e27c9/xgl4030.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "coilcraft",
    doc: "373",
    title: "XGL/XEL/XAL Lowest DCR and high current (XAL, XFL, XEL, XGL selector)",
    rev: "373X-1/-2 (02/25/26)",
    url: "https://www.coilcraft.com/getmedia/dd85cc33-5daa-4745-94b6-68a8e6ac99cb/Doc373-XAL_XFL_XEL_XGL_Selector.pdf",
    source: "power-ic-datasheets",
  },
  // diodes
  {
    vendor: "diodes",
    doc: "DMG2302UK",
    title: "DMG2302UK N-Channel Enhancement Mode MOSFET",
    rev: "Rev. 2",
    url: "https://www.diodes.com/assets/Datasheets/DMG2302UK.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "diodes",
    doc: "DMP1022UFDF",
    title: "DMP1022UFDF 12V P-Channel Enhancement Mode MOSFET",
    rev: "Rev. 6",
    url: "https://www.diodes.com/assets/Datasheets/DMP1022UFDF.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "diodes",
    doc: "U-DFN2020-6-Type-F",
    title: "U-DFN2020-6 (Type F) Package Information",
    rev: "2024-08-27",
    url: "https://www.diodes.com/assets/Package-Files/U-DFN2020-6-Type-F.pdf",
    source: "power-ic-datasheets",
  },
  // fortune
  {
    vendor: "fortune",
    doc: "DW01x-DS",
    title: "DW01x One Cell Lithium-ion/Polymer Battery Protection IC",
    rev: "1.7",
    url: "https://datasheet.lcsc.com/datasheet/pdf/4337bed4215d48fabf2b81d65cba2241.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "fortune",
    doc: "FS8205-DS",
    title: "FS8205 Dual N-Channel Enhancement Mode Power MOSFET",
    rev: "1.7",
    url: "https://datasheet.lcsc.com/datasheet/pdf/9fd6f63a944a4af292aa16a1df46fb15.pdf",
    source: "power-ic-datasheets",
  },
  // microchip
  {
    vendor: "microchip",
    doc: "DS20005415",
    title: "MCP1711 150 mA Ultra-Low Quiescent Current, Capacitorless LDO Regulator",
    rev: "D",
    url: "https://ww1.microchip.com/downloads/aemDocuments/documents/OTH/ProductDocuments/DataSheets/20005415D.pdf",
    source: "power-ic-datasheets",
  },
  // mps
  {
    vendor: "mps",
    doc: "AN139",
    title: "AN139 MP5416 Optimizing Output Voltage Selection",
    rev: "1.0",
    url: "https://www.monolithicpower.com/media/document/AN139_r1.0.pdf",
    fetch: "https://www.monolithicpower.cn/media/document/AN139_r1.0.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "mps",
    doc: "MPM3833C",
    title: "MPM3833C 2.75 - 6V, 3A, Ultra-Small and Ultra-Low Noise Power Module",
    rev: "1.0",
    url: "https://www.monolithicpower.com/en/documentview/productdocument/index/version/2/document_type/Datasheet/lang/en/sku/MPM3833CGRH-Z/document_id/4426",
    fetch: "https://www.monolithicpower.cn/cn/documentview/productdocument/index/version/2/document_type/Datasheet/lang/en/sku/MPM3833CGRH-Z/document_id/4426",
    source: "power-ic-datasheets",
  },
  {
    vendor: "mps",
    doc: "power_inductor_emi",
    title: "Theory and Design of Switching Power Inductors for Electromagnetic Interference Assessment and Suppression in Power Electronics Systems",
    rev: "Aug. 2023",
    url: "https://media.monolithicpower.cn/mps_cms_document/s/h/shuowang--power_inductor_emi.pdf",
    source: "power-ic-datasheets",
  },
  // murata
  {
    vendor: "murata",
    doc: "BLE18PS080SN1D",
    title: "BLE18PS080SN1D Chip Power Bead Reference Specification (JENF243A-0080E-01)",
    url: "https://pdf.digi-electronics.com/pdf/2617/BLE18PS080SN1D-datasheet.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "murata",
    doc: "DFE252012F-1R0M",
    title: "DFE252012F-1R0M=P2 Datasheet (Product Search Data Sheet, chip power inductor)",
    url: "https://pdf.digi-electronics.com/pdf/2617/DFE252012F1R0MP2-datasheet.pdf",
    source: "power-ic-datasheets",
  },
  // onsemi
  {
    vendor: "onsemi",
    doc: "BSS138LT1/D",
    title: "BSS138L, BVSS138L N-channel MOSFET, SOT-23, 200 mA, 50 V",
    rev: "15",
    url: "https://www.onsemi.com/download/data-sheet/pdf/bss138lt1-d.pdf",
    vendorRepo: "onsemi/bss138lt1-ds.pdf",
  },
  {
    vendor: "onsemi",
    doc: "MB8S-D",
    title: "MB1S-MB8S Bridge Rectifiers, 0.5 A",
    rev: "5",
    url: "https://www.onsemi.com/pdf/datasheet/mb8s-d.pdf",
    source: "power-ic-datasheets",
  },
  // rohm
  {
    vendor: "rohm",
    doc: "60AN066E",
    title: "PCB Layout Techniques of Buck Converter",
    rev: "004",
    url: "https://fscdn.rohm.com/en/products/databook/applinote/ic/power/switching_regulator/converter_pcb_layout_appli-e.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "rohm",
    doc: "62AN097E",
    title: "Polarity of coils for DC-DC converters: Considerations for Power Inductors, How Flux Orientation Can Reduce Radiated Emission",
    rev: "002",
    url: "https://fscdn.rohm.com/en/products/databook/applinote/ic/power/switching_regulator/polarity_of_%20power_inductor_an-e.pdf",
    source: "power-ic-datasheets",
  },
  // silergy
  {
    vendor: "silergy",
    doc: "AN_SY8089",
    title: "AN_SY8089/SY8089A High Efficiency 5.5V, 2A continuous, 3A peak, 1MHz Synchronous Step Down Regulator",
    rev: "0.9A",
    url: "https://www.olimex.com/Products/Components/IC/SY8009A/resources/SY8089AAAC.pdf",
    source: "power-ic-datasheets",
  },
  // ti
  {
    vendor: "ti",
    doc: "SBVS204",
    title: "TPS7A470x 36V, 1A, 4uVRMS, RF LDO Voltage Regulator",
    rev: "G",
    url: "https://www.ti.com/lit/ds/symlink/tps7a47.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SBVS322",
    title: "TLV757P 1A, Low IQ, Small-Size, Low-Dropout Regulator",
    rev: "C",
    url: "https://www.ti.com/lit/ds/symlink/tlv757p.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SBVU019",
    title: "TPS75005EVM-023 EVM User Guide",
    rev: "A",
    url: "https://www.ti.com/lit/ug/sbvu019/sbvu019.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SBVU023",
    title: "TPS3847085EVM-577 Evaluation Module",
    url: "https://www.ti.com/lit/ug/sbvu023/sbvu023.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLUP409",
    title: "Low-Noise and Low-Ripple Techniques for a Supply Without an LDO",
    rev: "C",
    url: "https://www.ti.com/lit/ml/slup409c/slup409c.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLUSDN6",
    title: "TPSM8281x 2.75V to 6V Input, 1A to 4A Step-Down Power Modules With Integrated Inductor and Frequency Synchronization in MicroSiP and MagPack Package",
    rev: "D",
    url: "https://www.ti.com/lit/ds/symlink/tpsm82810.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLUSEA4",
    title: "TPS6293x 3.8-V to 30-V, 2-A, 3-A Synchronous Buck Converters in a SOT583 Package",
    rev: "D",
    url: "https://www.ti.com/lit/ds/symlink/tps62933.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLUSEB5",
    title: "BQ27427 System-Side Impedance Track Fuel Gauge With Integrated Sense Resistor",
    rev: "B",
    url: "https://www.ti.com/lit/ds/symlink/bq27427.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLUSEG4",
    title: "BQ25628 / BQ25629 I2 C Controlled 1-Cell, 2A, Maximum 18V Input, Buck Battery Charger with NVDC Power Path Management and OTG Output",
    rev: "C",
    url: "https://www.ti.com/lit/ds/symlink/bq25628.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLUSEG9",
    title: "TPS62A0x, TPS62A0xA, and TPS62A02Nx 1A, 2A, High-Efficiency, Synchronous Buck Converters in a SOT-563 and a SOT-23 Package",
    rev: "E",
    url: "https://www.ti.com/lit/ds/symlink/tps62a02.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLUSET0",
    title: "TPS62A06x, 6-A, High-Efficiency, Synchronous Buck Converter in a SOT563 Package",
    rev: "A",
    url: "https://www.ti.com/lit/ds/symlink/tps62a06.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLVA494",
    title: "Understanding the Absolute Maximum Ratings of the SW Node",
    rev: "A",
    url: "https://www.ti.com/lit/an/slva494a/slva494a.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLVA773",
    title: "Five Steps to a Good PCB Layout of the Boost Converter",
    url: "https://www.ti.com/lit/an/slva773/slva773.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLVAEW7",
    title: "Powering Sensitive Noise ADC Designs with the TPS62913 Low-Noise Buck Converter",
    url: "https://www.ti.com/lit/an/slvaew7/slvaew7.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLVAFD4",
    title: "Peak Current Mode Converter Secondary Stage Filter Design for Low Ripple Power - Part I: Filter Design for Output Ripple Reduction",
    url: "https://www.ti.com/lit/an/slvafd4/slvafd4.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLVS841",
    title: "TPS255xx Precision Adjustable Current-Limited Power-Distribution Switches",
    rev: "G",
    url: "https://www.ti.com/lit/ds/symlink/tps2553.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLVSA00",
    title: "TLV700 200-mA, Low-IQ, Low-Dropout Regulator for Portable Devices",
    rev: "E",
    url: "https://www.ti.com/lit/ds/symlink/tlv700.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLVSAG7",
    title: "TPS6213x 3-V to17-V, 3-A Step-Down Converter In 3-mm x 3-mm QFN Package",
    rev: "F",
    url: "https://www.ti.com/lit/ds/symlink/tps62130a.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLVSCN4",
    title: "TPS82084 (2-A) / TPS82085 (3-A) High Efficiency Step-Down Converter MicroSiP Modules with Integrated Inductor",
    rev: "D",
    url: "https://www.ti.com/lit/ds/symlink/tps82085.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLVSCY5",
    title: "TPS82130 17-V Input 3-A Step-Down Converter MicroSiP Power Module with Integrated Inductor",
    rev: "F",
    url: "https://www.ti.com/lit/ds/symlink/tps82130.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLVSDE5",
    title: "TLV62585 3-A High Efficiency Synchronous Buck Converter in QFN or SOT563 Package",
    rev: "F",
    url: "https://www.ti.com/lit/ds/symlink/tlv62585.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLVSDG1",
    title: "TLV62569 2-A High Efficiency Synchronous Buck Converter in SOT Package",
    rev: "C",
    url: "https://www.ti.com/lit/ds/symlink/tlv62569.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLVSDH0",
    title: "TPS22810, 2.7-18-V, 79-mOhm On-Resistance Load Switch With Thermal Protection",
    rev: "C",
    url: "https://www.ti.com/lit/ds/symlink/tps22810.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLVSEP0",
    title: "TPSM8282x, TPSM8282xA 1-A, 2-A, and 3-A High Efficiency Step-Down Converter MicroSiP Power Module with Integrated Inductor",
    rev: "F",
    url: "https://www.ti.com/lit/ds/symlink/tpsm82823.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLVSFP4",
    title: "TPS6291x 3-V to 17-V, 2-A/3-A Low Noise and Low Ripple Buck Converter with Integrated Ferrite Bead Filter Compensation",
    rev: "B",
    url: "https://www.ti.com/lit/ds/symlink/tps62913.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SBOS613",
    title: "INA300 Overcurrent-Protection, Current-Sense Comparator",
    rev: "C",
    url: "https://www.ti.com/lit/ds/symlink/ina300.pdf",
    vendorRepo: "ti/ina300.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLVSGT8",
    title: "TPS25961 2.7-V-19-V, 106-mOhm, eFuse With Adjustable Current Limit and Short-Circuit Protection",
    url: "https://www.ti.com/lit/ds/symlink/tps25961.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLVUBX2",
    title: "TPS6291x Step-Down Converter Evaluation Module User's Guide",
    rev: "B",
    url: "https://www.ti.com/lit/ug/slvubx2b/slvubx2b.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLYT439",
    title: "Solar charging solution provides narrow-voltage DC/DC system bus for multicell battery applications",
    url: "https://www.ti.com/lit/an/slyt439/slyt439.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SLYT614",
    title: "Five steps to a great PCB layout for a step-down converter",
    url: "https://www.ti.com/lit/an/slyt614/slyt614.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SNVA021",
    title: "AN-1149 Layout Guidelines for Switching Power Supplies",
    rev: "C",
    url: "https://www.ti.com/lit/an/snva021c/snva021c.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SNVA183",
    title: "AN-1520 A Guide to Board Layout for Best Thermal Resistance for Exposed Packages",
    rev: "B",
    url: "https://www.ti.com/lit/an/snva183b/snva183b.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "ti",
    doc: "SNVA419",
    title: "AN-2020 Thermal Design By Insight, Not Hindsight",
    rev: "C",
    url: "https://www.ti.com/lit/an/snva419c/snva419c.pdf",
    source: "power-ic-datasheets",
  },
  // toppower
  {
    vendor: "toppower",
    doc: "TP4056",
    title: "TP4056 1A Standalone Linear Li-Ion Battery Charger with Thermal Regulation in ESOP8/EMSOP8 Package",
    url: "https://www.toppwr.com/uploadfile/file/20240130/65b892bb04a3c.pdf",
    source: "power-ic-datasheets",
  },
  // torex
  {
    vendor: "torex",
    doc: "ETR03005",
    title: "XC6206 Series Positive Voltage Regulators",
    rev: "009",
    url: "https://product.torexsemi.com/system/files/series/xc6206.pdf",
    fetch: "https://web.archive.org/web/20261016093418id_/https://product.torexsemi.com/system/files/series/xc6206.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "torex",
    doc: "ETR28010",
    title: "XCL219/XCL220 Series HiSAT-COT Control 1.0A Inductor Built-in Step-Down micro DC/DC Converters",
    rev: "003a",
    url: "https://product.torexsemi.com/files/status/xcl220.pdf",
    fetch: "https://web.archive.org/web/20251009052353id_/https://product.torexsemi.com/files/status/xcl220.pdf",
    source: "power-ic-datasheets",
  },
  // vishay
  {
    vendor: "vishay",
    doc: "34435",
    title: "Reducing EMI With Vishay's IHLE Power Inductor",
    rev: "10-Aug-16",
    url: "https://www.vishay.com/docs/34435/redemiwihle.pdf",
    source: "power-ic-datasheets",
  },
  {
    vendor: "vishay",
    doc: "77080",
    title: "SiA483ADJ P-Channel 30 V (D-S) MOSFET",
    rev: "A",
    url: "https://www.vishay.com/docs/77080/sia483adj.pdf",
    source: "power-ic-datasheets",
  },
  // winsok
  {
    vendor: "winsok",
    doc: "WSD4070DN33",
    title: "WSD4070DN33 N-Channel MOSFET",
    rev: "3.0",
    url: "https://www.winsok.cn/upload/202405/WSD4070DN33.pdf",
    source: "power-ic-datasheets",
  },
  // wurth
  {
    vendor: "wurth",
    doc: "ANP047",
    title: "ANP047 The Behavior of Electro-Magnetic Radiation of Power Inductors in Power Management",
    rev: "c",
    url: "https://www.we-online.com/components/media/o109027v410%20ANP047c_The%20Behavior%20of%20Electro-Magnetic%20Radiation%20of%20Power%20Inductors%20in%20Power%20Management.pdf",
    fetch: "https://web.archive.org/web/20260410152727id_/https://www.we-online.com/components/media/o109027v410%20ANP047c_The%20Behavior%20of%20Electro-Magnetic%20Radiation%20of%20Power%20Inductors%20in%20Power%20Management.pdf",
    source: "power-ic-datasheets",
  },
  // ── mcu-datasheets (docs-ssh#63, 2026-12-01) ────────────────────────────────────
  // adi
  {
    vendor: "adi",
    doc: "19-101599",
    title: "MAX32690 Arm Cortex-M4 with FPU Microcontroller and Bluetooth LE 5 for Industrial and Wearables",
    rev: "Rev 1",
    url: "https://www.analog.com/media/en/technical-documentation/data-sheets/max32690.pdf",
    fetch: "https://web.archive.org/web/20250511234304id_/https://www.analog.com/media/en/technical-documentation/data-sheets/max32690.pdf",
    source: "mcu-datasheets",
  },
  // artery
  {
    vendor: "artery",
    doc: "DS_AT32F408_406",
    title: "AT32F408/406 Series Datasheet",
    rev: "V2.01",
    url: "https://www.arterychip.com/download/DS/DS_AT32F408_406_V2.01_EN.pdf",
    source: "mcu-datasheets",
    vendorRepo: "artery/at32f408/DS_AT32F408_406_V2.01_EN.pdf",
  },
  {
    vendor: "artery",
    doc: "DS_AT32F435_437",
    title: "AT32F435/437 Series Datasheet",
    rev: "V2.30",
    url: "https://www.arterychip.com/download/DS/DS_AT32F435_437_V2.30_EN.pdf",
    source: "mcu-datasheets",
    vendorRepo: "artery/at32f435/DS_AT32F435_437_V2.30_EN.pdf",
  },
  // espressif
  {
    vendor: "espressif",
    doc: "esp32-p4-chip-revision-v1.3_datasheet_en",
    title: "ESP32-P4 Chip Revision v1.3 Datasheet",
    rev: "Version 1.2",
    url: "https://documentation.espressif.com/esp32-p4-chip-revision-v1.3_datasheet_en.pdf",
    source: "mcu-datasheets",
  },
  // Network clock board (2026-12-25): provenance only, not mirrored. Micro Crystal's
  // site did not answer that day, so its manual has a pinned capture.
  {
    vendor: "espressif",
    doc: "esp32-s3-wroom-1_wroom-1u_datasheet_en",
    title: "ESP32-S3-WROOM-1 and ESP32-S3-WROOM-1U Datasheet",
    rev: "v1.8",
    url: "https://www.espressif.com/sites/default/files/documentation/esp32-s3-wroom-1_wroom-1u_datasheet_en.pdf",
    vendorRepo: "espressif/esp32-s3-wroom-1-ds-v1.8.pdf",
  },
  {
    vendor: "espressif",
    doc: "esp32-s3_datasheet_en",
    title: "ESP32-S3 Series Datasheet",
    rev: "v2.2",
    url: "https://www.espressif.com/sites/default/files/documentation/esp32-s3_datasheet_en.pdf",
    vendorRepo: "espressif/esp32-s3-ds-v2.2.pdf",
  },
  {
    vendor: "wiznet",
    doc: "W5500_ds_v110e",
    title: "W5500 Datasheet",
    rev: "Version 1.1.0",
    url: "https://docs.wiznet.io/img/products/w5500/W5500_ds_v110e.pdf",
    vendorRepo: "wiznet/w5500-ds-v1.1.0.pdf",
  },
  {
    vendor: "wiznet",
    doc: "w5500_sch_v110_use_mag_",
    title: "W5500 reference schematic for an RJ45 with magnetics",
    rev: "V1.1.0",
    url: "https://docs.wiznet.io/img/products/w5500/w5500_sch_v110_use_mag_.pdf",
    vendorRepo: "wiznet/w5500-ref-rj45-with-magnetics-v110.pdf",
  },
  {
    vendor: "ublox",
    doc: "UBX-20035208",
    title: "MAX-M10S Data sheet",
    rev: "R08",
    url: "https://content.u-blox.com/sites/default/files/MAX-M10S_DataSheet_UBX-20035208.pdf",
    vendorRepo: "ublox/max-m10s-ds-r08.pdf",
  },
  {
    vendor: "ublox",
    doc: "UBX-20053088",
    title: "MAX-M10S Integration manual",
    rev: "R05",
    url: "https://content.u-blox.com/sites/default/files/MAX-M10S_IntegrationManual_UBX-20053088.pdf",
    vendorRepo: "ublox/max-m10s-im-r05.pdf",
  },
  {
    vendor: "microcrystal",
    doc: "RV-3032-C7_App-Manual",
    title: "RV-3032-C7 Application Manual",
    rev: "Rev. 1.3",
    url: "https://www.microcrystal.com/fileadmin/Media/Products/RTC/App.Manual/RV-3032-C7_App-Manual.pdf",
    fetch:
      "https://web.archive.org/web/20250601185037id_/https://www.microcrystal.com/fileadmin/Media/Products/RTC/App.Manual/RV-3032-C7_App-Manual.pdf",
    vendorRepo: "microcrystal/rv-3032-c7-app-manual-rev1.3.pdf",
  },
  {
    vendor: "hanrun",
    doc: "HR911105A",
    title: "HR911105A RJ45 connector with integrated magnetics",
    rev: "A/2",
    url: "https://datasheet.lcsc.com/datasheet/pdf/0ad5e0c00dfc47fb8e582f15f877f290.pdf?productCode=C12074",
    vendorRepo: "hanrun/hr911105a-ds.pdf",
  },
  {
    vendor: "ti",
    doc: "SCES223U",
    title: "SN74LVC1G125 Single Bus Buffer Gate With 3-State Output",
    rev: "U",
    url: "https://www.ti.com/lit/ds/symlink/sn74lvc1g125.pdf",
    vendorRepo: "ti/sn74lvc1g125.pdf",
  },
  {
    vendor: "ti",
    doc: "E2E 1467125 / 5631219",
    title: "TLA2518 and TLA2528 sampling capacitor reset during averaging (support reply, excerpt)",
    url: "https://e2e.ti.com/support/data-converters-group/data-converters/f/data-converters-forum/1467125/tla2528-sampling-effect/5631219",
    vendorRepo: "ti/tla2518-support-sampling-2026-12-27.txt",
  },
  // geehy
  {
    vendor: "geehy",
    doc: "AN1081",
    title: "APM32F4xx Quick Start Guide",
    rev: "V1.0",
    url: "https://global.geehy.com/uploads/tool/AN1081_APM32F4xx_Quick%20Start%20Guide.pdf",
    source: "mcu-datasheets",
  },
  {
    vendor: "geehy",
    doc: "APM32F405xG_407xExG",
    title: "APM32F405xG/APM32F407xExG Arm Cortex-M4F-based 32-bit MCU Datasheet",
    rev: "V1.7",
    url: "https://www.geehy.com/uploads/tool/APM32F405xG%20407xExG%20datasheet%20V1.7.pdf",
    source: "mcu-datasheets",
  },
  // gigadevice
  {
    vendor: "gigadevice",
    doc: "GD32F527xx",
    title: "GD32F527xx Arm Cortex-M33 32-bit MCU Datasheet",
    rev: "Rev 1.3",
    url: "https://www.gd32mcu.com/data/documents/datasheet/GD32F527xx%20Datasheet_Rev1.3.pdf",
    source: "mcu-datasheets",
  },
  {
    vendor: "gigadevice",
    doc: "GD32H737xx",
    title: "GD32H737xx Arm Cortex-M7 32-bit MCU Datasheet",
    rev: "Rev 2.0",
    url: "https://download.gigadevice.com/Datasheet/GD32H737xx%20Datasheet_Rev2.0.pdf",
    source: "mcu-datasheets",
  },
  // Package drawings, retained only in the private vendor archive.
  {
    vendor: "aos",
    doc: "PO-00001",
    title: "SOT23 package outline",
    rev: "N",
    url: "https://www.aosmd.com/sites/default/files/res/package/SOT23.pdf",
    vendorRepo: "aos/ao3400a-sot23-outline.pdf",
  },
  {
    vendor: "aos",
    doc: "SOT23_0",
    title: "SOT23-3L tape and reel",
    url: "https://www.aosmd.com/sites/default/files/res/tape_reel/SOT23_0.pdf",
    vendorRepo: "aos/sot23-tape-reel.pdf",
  },
  {
    vendor: "walsin",
    doc: "ASC_General Purpose_001AC_AS",
    title: "General purpose MLCC approval sheet",
    url: "https://datasheet.lcsc.com/datasheet/pdf/d292b592987b2b556ebeda25b5137751.pdf",
    vendorRepo: "walsin/mlcc-general-purpose-001ac-approval-sheet-ds.pdf",
  },
  {
    vendor: "murata",
    doc: "JENF243A-0003AC-01",
    title: "BLM18K / BLM18S chip ferrite bead reference specification",
    url: "https://datasheet.lcsc.com/datasheet/pdf/2d503a4b167da9bb5d0eb4a3fa711314.pdf",
    vendorRepo: "murata/blm18k-jenf243a-0003ac-01-lcsc.pdf",
  },
  {
    vendor: "murata",
    doc: "GCM series",
    title: "Chip multilayer ceramic capacitors for automotive (catalog, GCM)",
    url: "https://datasheet.lcsc.com/datasheet/pdf/85f4a41ef4e34047da8bc0c6c562a4a2.pdf",
    vendorRepo: "murata/gcm-automotive-mlcc-catalog-lcsc.pdf",
  },
  {
    vendor: "viking",
    doc: "AR series",
    title: "AR series thin film precision chip resistor",
    url: "https://datasheet.lcsc.com/datasheet/pdf/1a751e5cacd14ca30f43df4722fba38e.pdf",
    vendorRepo: "viking/ar-series-rev-e-2016-12-14-lcsc.pdf",
  },
  {
    vendor: "fojan",
    doc: "FCC series",
    title: "FCC multilayer chip ceramic capacitor",
    url: "https://datasheet.lcsc.com/datasheet/pdf/96dc633700d86f8cae045018479f71b7.pdf",
    vendorRepo: "fojan/fcc-series-mlcc-lcsc.pdf",
  },
  // andes
  {
    vendor: "andes",
    doc: "RISC-V-PROCESSOR-IP-2021",
    title: "Andes RISC-V Processor IP Solutions (series overview, slides)",
    rev: "2021-01-28",
    url: "https://www.andestech.com/wp-content/uploads/Andes-RISC-V-Processor-IP-Solutions_20210128_John-Shih.pdf",
    vendorRepo: "andes/riscv-processor-ip-solutions-2021-01-28.pdf",
  },
  // hpmicro
  {
    vendor: "hpmicro",
    doc: "HPM5100DSV11",
    title: "HPM5100 Series Microcontroller Datasheet (Chinese)",
    rev: "Rev 1.1",
    url: "https://www.hpmicro.com/Public/Uploads/uploadfile/files/20261011/HPM5100DSV11.pdf",
    vendorRepo: "hpmicro/HPM5100/HPM5100DSV11.pdf",
  },
  {
    vendor: "hpmicro",
    doc: "HPM5100DSV12",
    title: "HPM5100 Series Microcontroller Datasheet (Chinese)",
    rev: "Rev 1.2",
    url: "https://file1.huaqiu.com/web3/M00/77/FC/wKgzfWrz2aKAQ1uMABqh_TxI9Y4505.pdf",
    vendorRepo: "hpmicro/HPM5100/HPM5100DSV12.pdf",
  },
  {
    vendor: "hpmicro",
    doc: "HPM5100UMV02",
    title: "HPM5100 Series Microcontroller Reference Manual (Chinese)",
    rev: "Rev 0.2",
    url: "https://file1.huaqiu.com/web3/M00/78/04/wKgzfmrz2aWAT_UPAGgElYc52zI047.pdf",
    vendorRepo: "hpmicro/HPM5100/HPM5100UMV02.pdf",
  },
  {
    vendor: "hpmicro",
    doc: "HPM5100EVKREVB",
    title: "HPM5100 evaluation board KiCad design package",
    rev: "Rev B",
    url: "https://file1.huaqiu.com/web3/M00/78/07/wKgzfmrz4YuAF_bhADvc2P-OdP0235.zip",
    vendorRepo: "hpmicro/HPM5100/HPM5100EVKREVB_design.zip",
  },
  {
    vendor: "hpmicro",
    doc: "HPM5100EVKREVB-SCH",
    title: "HPM5100 evaluation board schematic",
    rev: "Rev B",
    url: "https://file1.huaqiu.com/web3/M00/78/07/wKgzfmrz4YuAF_bhADvc2P-OdP0235.zip#01_HPM5100EVKREVB/00_原理图/HPM5100EVKREVB.pdf",
    vendorRepo: "hpmicro/HPM5100/HPM5100EVKREVB_SCH.pdf",
  },
  {
    vendor: "hpmicro",
    doc: "HPM5100EVK-UG",
    title: "HPM5100 evaluation board user guide (Chinese)",
    rev: "V1.0",
    url: "https://raw.githubusercontent.com/hpmicro/rtt-bsp-hpm5100evk/main/documents/manuals/HPM5100EVK_UG_V1.0.pdf",
    vendorRepo: "hpmicro/HPM5100/HPM5100EVK_UG_V1.0.pdf",
  },
  {
    vendor: "hpmicro",
    doc: "HPM5300_DS",
    title: "HPM5300 Series High Performance Microcontroller Datasheet",
    rev: "Rev0.12",
    url: "https://datasheetvend.com/api/datasheets/blob/datasheets/catalog/hpmicro/hpm5361icf1.pdf",
    source: "mcu-datasheets",
  },
  {
    vendor: "hpmicro",
    doc: "HPM5300ErrataV12",
    title: "HPM5300 Series High Performance Microcontroller Errata (Chinese)",
    rev: "Rev 1.2",
    url: "https://www.hpmicro.com/Public/Uploads/uploadfile/files/20260728/HPM5300ErrataV12.pdf",
    source: "mcu-datasheets",
  },
  // infineon
  {
    vendor: "infineon",
    doc: "002-33522",
    title: "XMC7200, XMC7200D XMC7200 microcontroller 32-bit Arm Cortex-M7 Datasheet",
    rev: "Rev. *C",
    url: "https://www.infineon.com/assets/row/public/documents/30/49/infineon-xmc7200-datasheet-datasheet-en.pdf",
    source: "mcu-datasheets",
  },
  {
    vendor: "infineon",
    doc: "XMC4700-XMC4800",
    title: "XMC4700/XMC4800 Microcontroller Series for Industrial Applications Datasheet",
    rev: "V1.3",
    url: "https://www.infineon.com/assets/row/public/documents/30/49/infineon-xmc4700-xmc4800-datasheet-en.pdf",
    source: "mcu-datasheets",
  },
  // microchip
  {
    vendor: "microchip",
    doc: "DS60001320",
    title: "PIC32MZ Embedded Connectivity with Floating Point Unit (EF) Family Data Sheet",
    rev: "H",
    url: "https://ww1.microchip.com/downloads/en/DeviceDoc/PIC32MZ-Embedded-Connectivity-with-Floating-Point-Unit-Family-Data-Sheet-DS60001320H.pdf",
    source: "mcu-datasheets",
  },
  {
    vendor: "microchip",
    doc: "DS60001527",
    title: "SAM E70/S70/V70/V71 Family Data Sheet",
    rev: "J",
    url: "https://ww1.microchip.com/downloads/aemDocuments/documents/MCU32/ProductDocuments/DataSheets/SAM-E70-S70-V70-V71-Family-Data-Sheet-DS60001527.pdf",
    source: "mcu-datasheets",
  },
  {
    vendor: "microchip",
    doc: "DS80000767",
    title: "SAM E70/S70/V70/V71 Family Silicon Errata and Data Sheet Clarification",
    rev: "J",
    url: "https://ww1.microchip.com/downloads/en/DeviceDoc/SAM-E70-S70-V70-V71-Family-Errata-DS80000767J.pdf",
    source: "mcu-datasheets",
  },
  // nations
  {
    vendor: "nations",
    doc: "DS_N32H482",
    title: "N32H482 Series Datasheet",
    rev: "V1.0.0",
    url: "https://www.nationstech.com/uploads/EN_DS_N32H482SeriesDatasheetV1.0.0.pdf",
    source: "mcu-datasheets",
  },
  // nxp
  {
    vendor: "nxp",
    doc: "IMXRT1010CE",
    title: "Chip Errata for i.MX RT1010",
    rev: "Rev. 1",
    url: "https://www.nxp.com/docs/en/errata/IMXRT1010CE.pdf",
    source: "mcu-datasheets",
  },
  {
    vendor: "nxp",
    doc: "IMXRT1010CEC",
    title: "i.MX RT1010 Crossover Processors Data Sheet for Consumer Products",
    rev: "Rev. 0",
    url: "https://www.nxp.com/docs/en/data-sheet/IMXRT1010CEC.pdf",
    source: "mcu-datasheets",
  },
  {
    vendor: "nxp",
    doc: "IMXRT1020CE",
    title: "Chip Errata for the i.MX RT1020",
    rev: "Rev. 3",
    url: "https://www.nxp.com/docs/en/errata/IMXRT1020CE.pdf",
    source: "mcu-datasheets",
  },
  {
    vendor: "nxp",
    doc: "IMXRT1020CEC",
    title: "i.MX RT1020 Crossover Processors for Consumer Products",
    rev: "Rev. 3.1",
    url: "https://www.nxp.com/docs/en/data-sheet/IMXRT1020CEC.pdf",
    source: "mcu-datasheets",
    vendorRepo: "nxp/imxrt1020/IMXRT1020CEC.pdf",
  },
  {
    vendor: "nxp",
    doc: "LPC546XX",
    title: "LPC546xx 32-bit ARM Cortex-M4 microcontroller Product data sheet",
    rev: "Rev. 2.8",
    url: "https://www.nxp.com/docs/en/data-sheet/LPC546XX.pdf",
    source: "mcu-datasheets",
  },
  {
    vendor: "nxp",
    doc: "LPC55S6x",
    title: "LPC55S6x 32-bit Arm Cortex-M33; M33 coprocessor Data sheet",
    rev: "Rev. 2.5",
    url: "https://www.nxp.com/docs/en/data-sheet/LPC55S6x.pdf",
    source: "mcu-datasheets",
  },
  {
    vendor: "nxp",
    doc: "MCXNx4xDS",
    title: "MCXNx4x 32-bit Arm Cortex-M33 @ 150 MHz (N94x and N54x) Product Data Sheet",
    rev: "Rev. 7",
    url: "https://www.nxp.com/docs/en/data-sheet/MCXNx4xDS.pdf",
    fetch: "https://web.archive.org/web/20250819131445id_/https://www.nxp.com/docs/en/data-sheet/MCXNx4xDS.pdf",
    source: "mcu-datasheets",
  },
  // wch
  {
    vendor: "wch",
    doc: "CH32H417DS0",
    title: "CH32H417/H416/H415 Datasheet",
    rev: "V1.9",
    url: "https://ch32-riscv-ug.github.io/CH32H417/datasheet_en/CH32H417DS0.PDF",
    source: "mcu-datasheets",
    vendorRepo: "wch/ch32h417/CH32H417DS0.pdf",
  },
  {
    vendor: "wch",
    doc: "CH32H417RM",
    title: "CH32H417/H416/H415 Reference Manual",
    rev: "V1.8",
    url: "https://ch32-riscv-ug.github.io/CH32H417/datasheet_en/CH32H417RM.PDF",
    source: "mcu-datasheets",
  },

  // ── Nordic (docs.nordicsemi.com is blocked; the PDF came from the owner's browser on 2026-12-09,
  //    docs-ssh#41; the bundle page is the vendor URL, the PDF's own URL was not recorded) ──
  {
    vendor: "nordic",
    doc: "4413_510",
    title: "nRF52840 Revision 2 Errata",
    rev: "v1.8",
    url: "https://docs.nordicsemi.com/r/bundle/errata_nrf52840_rev2",
    fetch: "https://web.archive.org/web/20260618180501id_/https://docs.nordicsemi.com/r/bundle/errata_nrf52840_rev2",
    vendorRepo: "nordic/nrf52840/nRF52840_Rev_2_Errata_v1.8.pdf",
  },
  {
    vendor: "nordic",
    doc: "4463_135",
    title: "nRF52820 Revision 2 Errata",
    rev: "v1.5",
    url: "https://docs.nordicsemi.com/r/bundle/errata_nrf52820_rev2",
    fetch: "https://web.archive.org/web/20260618171955id_/https://docs.nordicsemi.com/r/bundle/errata_nrf52820_rev2",
    vendorRepo: "nordic/nrf52820/nRF52820_Rev_2_Errata_v1.5.pdf",
  },

  // ── Raspberry Pi (datasheets.raspberrypi.com, free downloads; revisions as built 2026-12-04) ──
  {
    vendor: "rpi",
    doc: "rp2040-datasheet",
    title: "RP2040 Datasheet",
    rev: "Release 13",
    url: "https://datasheets.raspberrypi.com/rp2040/rp2040-datasheet.pdf",
    source: "raspberrypi-mcu",
  },
  {
    vendor: "rpi",
    doc: "rp2350-datasheet",
    title: "RP2350 Datasheet",
    rev: "Release 9",
    url: "https://datasheets.raspberrypi.com/rp2350/rp2350-datasheet.pdf",
    source: "raspberrypi-mcu",
  },
  {
    vendor: "rpi",
    doc: "hardware-design-with-rp2040",
    title: "Hardware design with RP2040",
    rev: "Release 2",
    url: "https://datasheets.raspberrypi.com/rp2040/hardware-design-with-rp2040.pdf",
    source: "raspberrypi-mcu",
  },
  {
    vendor: "rpi",
    doc: "hardware-design-with-rp2350",
    title: "Hardware design with RP2350",
    rev: "Release 3",
    url: "https://datasheets.raspberrypi.com/rp2350/hardware-design-with-rp2350.pdf",
    source: "raspberrypi-mcu",
  },
  {
    vendor: "rpi",
    doc: "raspberry-pi-pico-c-sdk",
    title: "Raspberry Pi Pico-series C/C++ SDK",
    rev: "build ea68919",
    url: "https://datasheets.raspberrypi.com/pico/raspberry-pi-pico-c-sdk.pdf",
    source: "raspberrypi-mcu",
  },

  // ── USB-IF USB 2.0 specification package (usb.org ships one zip, no direct PDF links;
  //    `<zip>#<member>` names a member, see src/ingestors/pdf-zip.ts). Free download. ──
  ...(() => {
    const zip = "https://www.usb.org/sites/default/files/usb_20_20250603.zip";
    const row = (doc: string, title: string, member: string): VendorDoc => ({
      vendor: "usb-if",
      doc,
      title,
      rev: "usb_20_20250603 package",
      url: `${zip}#${encodeURIComponent(member)}`,
      source: "usb-20-spec",
    });
    return [
      row("usb_20", "Universal Serial Bus Specification Revision 2.0", "usb_20.pdf"),
      row("USB2-LPM-ECN", "USB 2.0 Link Power Management Addendum ECN", "USB2_LinkPowerMangement_ECN[final].pdf"),
      row("USB2-LPM-Errata", "USB 2.0 LPM Errata", "USB2-LPM-Errata-final.pdf"),
      row("IAD-ECN", "Interface Association Descriptor ECN", "InterfaceAssociationDescriptor_ecn.pdf"),
      row("Double-Iso-IN-ECN", "USB 2.0 Double Isochronous IN ECN", "USB 2.0 Double Isochronous IN ECN.pdf"),
      row("Phase-Locked-SOF-ECN", "USB 2.0 Phase-Locked SOFs ECN", "USB 2.0 Phase-Locked SOFs ECN.pdf"),
      row("Suspend-Current-ECN", "Suspend Current ECN", "Suspend Current ECN.pdf"),
      row("Connect-Timing-ECN", "Connect Timing ECN", "Connect Timing ECN.pdf"),
      row("Unicode-ECN", "Unicode ECN", "UnicodeECN.pdf"),
      row("TEST_MODE-ECN", "ECN for Core Spec TEST_MODE selector values", "ECN for Core Spec TEST_MODE selector values.pdf"),
    ];
  })(),
];

/** The URL the build downloads for a row. */
export function fetchUrl(doc: VendorDoc): string {
  return doc.fetch ?? doc.url;
}

/**
 * `discoveryUrl` + `pdfTitles` for a `pdf` source, from its manifest rows in
 * file order. Throws on an unknown source name so a typo fails at import.
 */
export function vendorPdfFields(
  source: string,
  docs: readonly VendorDoc[] = VENDOR_DOCS,
): { discoveryUrl: string; pdfTitles: Record<string, string> } {
  const rows = docs.filter((d) => d.source === source);
  if (rows.length === 0) throw new Error(`vendor-docs: no rows for source ${source}`);
  const pdfTitles: Record<string, string> = {};
  for (const d of rows) {
    const tags = [d.title.includes(d.doc) ? "" : d.doc, d.rev ?? ""].filter(Boolean);
    pdfTitles[fetchUrl(d)] = tags.length > 0 ? `${d.title} (${tags.join(", ")})` : d.title;
  }
  return { discoveryUrl: rows.map(fetchUrl).join(" "), pdfTitles };
}
