// InfernoOS web flasher: writes the latest inferno-sticky release to a
// reTerminal Sticky over Web Serial, with esptool-js. Bundled into
// public/infernoos/flasher.js by scripts/prepare-infernoos.mjs; the firmware
// comes from public/infernoos/firmware/, fetched from the GitHub release when
// the site is built. Nothing is loaded from another origin.
import { ESPLoader, Transport } from "esptool-js";
import { assemble, imageLength, md5, sha256 } from "./image.js";

const ESPRESSIF_VID = 0x303a;
const BAUD = 921600;
const $ = id => document.getElementById(id);

const ui = {
  release: $("fw-release"),
  form: $("flash-form"),
  modes: document.querySelectorAll('input[name="mode"]'),
  confirmErase: $("confirm-erase"),
  confirmRow: $("confirm-erase-row"),
  button: $("flash-button"),
  status: $("flash-status"),
  progress: $("flash-progress"),
  log: $("flash-log"),
  logBox: $("flash-log-box"),
  unsupported: $("flash-unsupported"),
};

let manifest = null;
let busy = false;

function log(line) {
  ui.log.textContent += line + "\n";
  ui.log.scrollTop = ui.log.scrollHeight;
}

function setStatus(text, tone = "") {
  ui.status.textContent = text;
  ui.status.dataset.tone = tone;
}

function mode() {
  const checked = document.querySelector('input[name="mode"]:checked');
  return checked ? checked.value : null;
}

function kb(n) {
  return n >= 1 << 20 ? (n / (1 << 20)).toFixed(n % (1 << 20) ? 2 : 0) + " MB" : Math.round(n / 1024) + " KB";
}

function refresh() {
  const m = mode();
  ui.confirmRow.hidden = m !== "install";
  const ready = manifest && m && (m !== "install" || ui.confirmErase.checked) && "serial" in navigator;
  ui.button.disabled = busy || !ready;
  if (!busy) {
    if (!manifest) return;
    if (!m) setStatus("Choose install or update.");
    else if (m === "install" && !ui.confirmErase.checked) setStatus("Confirm that /data will be erased.");
    else setStatus("Ready. Plug the Sticky in by USB-C, then press the button.");
  }
  ui.button.textContent = m === "update" ? "Connect and update" : "Connect and install";
}

async function loadManifest() {
  try {
    const response = await fetch("firmware/manifest.json", { cache: "no-cache" });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const data = await response.json();
    if (!data.available) {
      ui.release.innerHTML = "";
      ui.release.append(
        Object.assign(document.createElement("p"), { className: "fw-empty", textContent: "No release has been published yet. The flasher turns on with the first tagged release of inferno-sticky." })
      );
      setStatus("Waiting for the first release.");
      return;
    }
    manifest = data;
    renderRelease(data);
  } catch (error) {
    setStatus("Could not read the firmware manifest (" + error.message + ").", "error");
  }
}

function renderRelease(m) {
  const rows = [
    ["Release", m.version],
    ["Built", (m.date || "").slice(0, 10)],
    ["Commit", m.commit ? m.commit.slice(0, 8) : "unknown"],
    ["Kernel", kb(m.parts.find(p => p.name === "kernel").size)],
    ["Root FS", kb(m.parts.find(p => p.name === "rootfs").size)],
  ];
  const dl = document.createElement("dl");
  for (const [k, v] of rows) {
    const dt = document.createElement("dt");
    dt.textContent = k;
    const dd = document.createElement("dd");
    if (k === "Commit" && m.commit) {
      const a = document.createElement("a");
      a.href = "https://github.com/AndersonBargas/inferno-sticky/commit/" + m.commit;
      a.textContent = v;
      dd.append(a);
    } else if (k === "Release" && m.release_url) {
      const a = document.createElement("a");
      a.href = m.release_url;
      a.textContent = v;
      dd.append(a);
    } else {
      dd.textContent = v;
    }
    dl.append(dt, dd);
  }
  ui.release.replaceChildren(dl);
  ui.release.dataset.version = m.version;
}

async function fetchParts(m) {
  const parts = {};
  for (const part of m.parts) {
    setStatus("Downloading " + part.file + "…");
    const response = await fetch("firmware/" + part.file, { cache: "no-cache" });
    if (!response.ok) throw new Error(part.file + ": HTTP " + response.status);
    const data = new Uint8Array(await response.arrayBuffer());
    if ((await sha256(data)) !== part.sha256) throw new Error(part.file + ": checksum does not match the release");
    parts[part.name] = data;
  }
  return parts;
}

const terminal = {
  clean() {},
  writeLine(data) { log(data); },
  write(data) { ui.log.textContent += data; },
};

async function flash() {
  const m = mode();
  if (!manifest || !m || busy) return;
  busy = true;
  refresh();
  ui.progress.value = 0;
  ui.progress.hidden = false;
  ui.log.textContent = "";
  let transport = null;
  try {
    // the port dialog first: it needs the click's user activation
    setStatus("Choose the Sticky's serial port in the browser dialog.");
    const port = await navigator.serial.requestPort({ filters: [{ usbVendorId: ESPRESSIF_VID }] });
    const parts = await fetchParts(manifest);
    const image = assemble(manifest, parts, m);
    const expected = m === "install" ? manifest.install.sha256 : manifest.update.sha256;
    if (expected && (await sha256(image)) !== expected) throw new Error("assembled image does not match the release checksum");
    log("image: " + m + ", 0x0.." + "0x" + imageLength(manifest, m).toString(16) + " (" + kb(image.length) + ")");

    transport = new Transport(port, false);
    const loader = new ESPLoader({ transport, baudrate: BAUD, terminal, debugLogging: false });
    setStatus("Connecting…");
    const chip = await loader.main("default_reset");
    log("chip: " + chip);
    if (!/ESP32-S3/.test(chip)) throw new Error("this is " + chip + ", not an ESP32-S3");
    const size = await loader.detectFlashSize().catch(() => undefined);
    if (size) {
      log("flash: " + size);
      const mb = parseInt(size, 10);
      if (/MB$/.test(size) && mb < 16) throw new Error("the flash is " + size + "; InfernoOS needs 16 MB or more");
    }

    setStatus(m === "install" ? "Installing… do not unplug the Sticky." : "Updating… do not unplug the Sticky.");
    await loader.writeFlash({
      fileArray: [{ data: image, address: 0 }],
      flashMode: "keep",
      flashFreq: "keep",
      flashSize: "keep",
      eraseAll: false,
      compress: true,
      reportProgress: (_, written, total) => { ui.progress.value = written / total; },
      calculateMD5Hash: md5,
    });
    ui.progress.value = 1;
    log("verified: the flash MD5 matches the image");
    setStatus("Restarting the Sticky…");
    await loader.after("hard_reset");
    setStatus(m === "install"
      ? "Done. The Sticky is booting InfernoOS: the console appears on the glass in a few seconds."
      : "Done. The Sticky is booting the new release; /data was kept.", "ok");
  } catch (error) {
    const message = error && error.name === "NotFoundError" ? "No port was chosen." : (error && error.message) || String(error);
    log("error: " + message);
    setStatus(message, "error");
    ui.logBox.open = true;
  } finally {
    try { await transport?.disconnect(); } catch { /* already closed */ }
    busy = false;
    refresh();
  }
}

function init() {
  if (!ui.form) return;
  if (!("serial" in navigator)) {
    ui.unsupported.hidden = false;
  }
  ui.modes.forEach(input => input.addEventListener("change", refresh));
  ui.confirmErase.addEventListener("change", refresh);
  ui.form.addEventListener("submit", event => { event.preventDefault(); flash(); });
  ui.form.hidden = false;
  loadManifest().then(refresh);
}

init();
