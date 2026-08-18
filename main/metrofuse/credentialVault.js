"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { safeStorage } = require("electron");

class CredentialVault {
  constructor(directory) {
    this.file = path.join(directory, "metrofuse-secrets.json");
    fs.mkdirSync(directory, { recursive: true });
  }

  _read() {
    try { return JSON.parse(fs.readFileSync(this.file, "utf8")); }
    catch (_) { return {}; }
  }

  _write(data) {
    const temporary = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(data), { mode: 0o600 });
    fs.renameSync(temporary, this.file);
    try { fs.chmodSync(this.file, 0o600); } catch (_) {}
  }

  available() {
    return safeStorage.isEncryptionAvailable();
  }

  set(key, value) {
    if (!this.available()) throw new Error("Secure credential storage is unavailable on this system");
    const data = this._read();
    const normalized = String(value || "").trim();
    if (!normalized) delete data[key];
    else data[key] = safeStorage.encryptString(normalized).toString("base64");
    this._write(data);
  }

  get(key) {
    const encoded = this._read()[key];
    if (!encoded || !this.available()) return "";
    try { return safeStorage.decryptString(Buffer.from(encoded, "base64")); }
    catch (_) { return ""; }
  }

  has(key) {
    return Boolean(this._read()[key]);
  }

  status(keys) {
    const data = this._read();
    return Object.fromEntries(keys.map((key) => [key, Boolean(data[key])]));
  }
}

module.exports = CredentialVault;
