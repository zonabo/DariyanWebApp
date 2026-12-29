import { ESPLoader, Transport } from "https://unpkg.com/esptool-js@0.4.5/bundle.js";

/* ================= FLASHER (.BIN APP ONLY: ESP32 / ESP32-S3) ================= */
const APP_FLASH_OFFSET = 0x10000;
let flashAbortFlag = false;

// Nama file .bin default yang kamu upload ke GitHub (sejajar dengan index.html)
const DEFAULT_BIN_URLS = {
  x3bldc: "./dariyan_x3_bldc.bin",
  x2n: "./dariyan_x2n.bin",
  x2sh110x: "./dariyan_x2_sh110x.bin",
  x2ssd1306: "./dariyan_x2_ssd1306.bin"
};

const BOARD_LABELS = {
  x3bldc: "ESP32S3 (Dariyan-X3 BLDC)",
  x2n: "ESP32 (Dariyan X2N)",
  x2sh110x: "ESP32 (Dariyan-X2 SH110X)",
  x2ssd1306: "ESP32 (Dariyan-X2 SSD1306)"
};

export function initFlasher({ $, log, showToast, notifyStorageDone, getPort, disconnectPort }) {
  function updateFlashBoardNote() {
    const chip = $("flashChipSelect").value;
    const note = $("flashBoardNote");
    if (chip === "x3bldc") {
      note.innerHTML = 'Target <strong>ESP32S3 (Dariyan-X3 BLDC)</strong>: Hanya menulis file aplikasi <code>.bin</code> di offset <code>0x10000</code> tanpa menghapus bootloader maupun data NVS/Preferences. Pastikan board sudah pernah diisi program dari Arduino IDE minimal sekali. Dengan pengaturan Partition Scheme: "Minimal SPIFFS (1.9MB APP with OTA/190KB SPIFFS)" dan USB CDC On Boot: "Enabled"';
    } else if (chip === "x2n") {
      note.innerHTML = 'Target <strong>ESP32 (Dariyan X2N)</strong>: Hanya menulis file aplikasi <code>.bin</code> di offset <code>0x10000</code> tanpa menghapus bootloader maupun data NVS/Preferences. Pastikan board sudah pernah diisi program dari Arduino IDE minimal sekali. Dengan pengaturan Partition Scheme: "Minimal SPIFFS (1.9MB APP with OTA/190KB SPIFFS)"';
    } else if (chip === "x2sh110x") {
      note.innerHTML = 'Target <strong>ESP32 (Dariyan-X2 SH110X)</strong>: Hanya menulis file aplikasi <code>.bin</code> di offset <code>0x10000</code> tanpa menghapus bootloader maupun data NVS/Preferences. Pastikan board sudah pernah diisi program dari Arduino IDE minimal sekali. Dengan pengaturan Partition Scheme: "Minimal SPIFFS (1.9MB APP with OTA/190KB SPIFFS)"';
    } else {
      note.innerHTML = 'Target <strong>ESP32 (Dariyan-X2 SSD1306)</strong>: Hanya menulis file aplikasi <code>.bin</code> di offset <code>0x10000</code> tanpa menghapus bootloader maupun data NVS/Preferences. Pastikan board sudah pernah diisi program dari Arduino IDE minimal sekali. Dengan pengaturan Partition Scheme: "Minimal SPIFFS (1.9MB APP with OTA/190KB SPIFFS)"';
    }
  }

  $("flashChipSelect").addEventListener("change", updateFlashBoardNote);

  $("flashSourceSelect").addEventListener("change", (e) => {
    const isManual = e.target.value === "manual";
    $("flashManualRow").style.display = isManual ? "grid" : "none";
  });

  function fileToBinaryString(file) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => {
        const u8 = new Uint8Array(fr.result);
        let binStr = "";
        for (let i = 0; i < u8.length; i += 0x8000) {
          binStr += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
        }
        resolve(binStr);
      };
      fr.onerror = () => reject(fr.error);
      fr.readAsArrayBuffer(file);
    });
  }

  async function urlToBinaryString(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`File default tidak ditemukan (${res.status}): ${url}`);
    const buf = await res.arrayBuffer();
    const u8 = new Uint8Array(buf);
    let binStr = "";
    for (let i = 0; i < u8.length; i += 0x8000) {
      binStr += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    }
    return binStr;
  }

  $("btnFlashStart").addEventListener("click", async () => {
    if (!("serial" in navigator)) return showToast("Browser Tidak Didukung", "Gunakan Chrome atau Edge.", "warn");

    const targetChip = $("flashChipSelect").value;
    const targetLabel = BOARD_LABELS[targetChip] || targetChip.toUpperCase();
    const flashSource = $("flashSourceSelect").value;
    let data = "";

    if (flashSource === "default") {
      const binUrl = DEFAULT_BIN_URLS[targetChip];
      log(`[FLASH] Mengunduh firmware default (${targetLabel}): ${binUrl}...`);
      try {
        data = await urlToBinaryString(binUrl);
      } catch (err) {
        log(`[FLASH ERR] ${err.message}`);
        return showToast("Gagal Muat Default", err.message, "warn");
      }
    } else {
      const file = $("flashBinFile").files[0] || null;
      if (!file) return showToast("File Belum Dipilih", "Pilih file firmware .bin terlebih dahulu.", "warn");
      data = await fileToBinaryString(file);
    }

    if (getPort()) await disconnectPort("persiapan flash .bin");

    flashAbortFlag = false;
    $("btnFlashStart").disabled = true;
    $("btnFlashAbort").disabled = false;
    $("flashStatusBadge").textContent = "Connecting...";
    $("flashStatusBadge").className = "badge warn";
    $("flashProgBar").style.width = "0%";

    let transport = null;
    try {
      const flashPort = await navigator.serial.requestPort();
      transport = new Transport(flashPort, true);
      const baudrate = parseInt($("flashBaud").value, 10) || 921600;
      const loader = new ESPLoader({
        transport,
        baudrate,
        romBaudrate: 115200,
        terminal: {
          clean() {},
          writeLine(msg) { log(`[FLASH] ${msg}`); },
          write(msg) { const t = String(msg).trim(); if (t) log(`[FLASH] ${t}`); }
        }
      });

      const chipName = await loader.main();
      log(`[FLASH] Chip terdeteksi: ${chipName} (target UI: ${targetLabel})`);

      const totalBytes = data.length;
      await loader.writeFlash({
        fileArray: [{ data, address: APP_FLASH_OFFSET }],
        flashSize: "keep",
        flashMode: "keep",
        flashFreq: "keep",
        eraseAll: false,
        compress: true,
        reportProgress: (fileIndex, written, total) => {
          if (flashAbortFlag) throw new Error("Flash dibatalkan pengguna.");
          const pct = totalBytes > 0
            ? Math.min(100, Math.round((written / totalBytes) * 100))
            : Math.round((written / Math.max(1, total)) * 100);
          $("flashProgBar").style.width = `${pct}%`;
          $("flashStatusBadge").textContent = `Flashing ${pct}%`;
        }
      });

      $("flashProgBar").style.width = "100%";
      await loader.hardReset();
      $("flashStatusBadge").textContent = "Selesai";
      $("flashStatusBadge").className = "badge ok";
      await notifyStorageDone(`Flash ${targetLabel} (${totalBytes} bytes) selesai.`);
    } catch (err) {
      log(`[FLASH ERR] ${err.message || err}`);
      $("flashStatusBadge").textContent = "Gagal";
      $("flashStatusBadge").className = "badge warn";
      showToast("Flash Gagal", err.message || "Terjadi kesalahan saat flash.", "warn");
    } finally {
      try { if (transport) await transport.disconnect(); } catch (_) {}
      $("btnFlashStart").disabled = false;
      $("btnFlashAbort").disabled = true;
    }
  });

  $("btnFlashAbort").addEventListener("click", () => {
    flashAbortFlag = true;
    log("[FLASH] Permintaan batal dikirim...");
  });

  updateFlashBoardNote();
}
