"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { Readable } = require("node:stream");
const { Transform } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const { spawn } = require("node:child_process");
const { net } = require("electron");
const ffmpegPath = require("ffmpeg-static")?.replace("app.asar", "app.asar.unpacked");
let blowfishModulePromise = null;
const loadBlowfish = () => (blowfishModulePromise ||= import("egoroof-blowfish"));

const entries = new Map();
const completeIndex = new Map();
let cacheDirectory = null;
let maxBytes = 1024 * 1024 * 1024;

function configure(directory, sizeMb = 1024) {
  cacheDirectory = path.join(directory, "metrofuse-audio-cache");
  maxBytes = Math.max(64, Number(sizeMb) || 1024) * 1024 * 1024;
  fs.mkdirSync(cacheDirectory, { recursive: true });
  completeIndex.clear();
  for (const name of fs.readdirSync(cacheDirectory).filter((item) => item.endsWith(".json"))) {
    try {
      const token = name.slice(0, -5);
      const metadata = JSON.parse(fs.readFileSync(path.join(cacheDirectory, name), "utf8"));
      if (metadata.complete && metadata.requestKey && fs.existsSync(pathsFor(token).complete)) {
        const list = completeIndex.get(metadata.requestKey) || [];
        list.push({ token, metadata });
        completeIndex.set(metadata.requestKey, list);
      }
    } catch (_) {}
  }
}

function pathsFor(token) {
  if (!cacheDirectory) throw new Error("Audio cache is not configured");
  return {
    complete: path.join(cacheDirectory, `${token}.audio`),
    partial: path.join(cacheDirectory, `${token}.partial`),
    metadata: path.join(cacheDirectory, `${token}.json`),
  };
}

function register(resolution) {
  if (!resolution?.url || !resolution?.cacheKey) throw new Error("Invalid stream resolution");
  const token = crypto.createHash("sha256").update(resolution.cacheKey).digest("hex");
  entries.set(token, { ...resolution, registeredAt: Date.now() });
  return `nova-media://stream/${token}`;
}

function readMetadata(token) {
  try {
    return JSON.parse(fs.readFileSync(pathsFor(token).metadata, "utf8"));
  } catch (_) {
    return null;
  }
}

function findComplete(requestKey, options = {}) {
  const candidates = (completeIndex.get(requestKey) || []).filter(({ token, metadata }) =>
    fs.existsSync(pathsFor(token).complete) &&
    (!options.providerId || metadata.providerId === options.providerId) &&
    (options.preferAnyQuality || !options.quality || metadata.quality === options.quality));
  const selected = candidates.sort((a, b) => (b.metadata.updatedAt || 0) - (a.metadata.updatedAt || 0))[0];
  if (!selected) return null;
  return {
    url: `nova-media://stream/${selected.token}`,
    cacheKey: selected.metadata.cacheKey,
    providerId: selected.metadata.providerId,
    mimeType: selected.metadata.mimeType,
    bitrate: selected.metadata.bitrate || null,
    contentLength: selected.metadata.bytes || null,
    cached: true,
  };
}

function indexComplete(token, metadata) {
  if (!metadata.requestKey) return;
  const current = (completeIndex.get(metadata.requestKey) || []).filter((item) => item.token !== token);
  current.push({ token, metadata });
  completeIndex.set(metadata.requestKey, current);
}

function parseRange(value, size) {
  const match = /^bytes=(\d+)-(\d*)$/i.exec(value || "");
  if (!match) return null;
  const start = Number(match[1]);
  const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (!Number.isSafeInteger(start) || start < 0 || start >= size || end < start) return null;
  return { start, end };
}

function fileResponse(request, filePath, mimeType, logicalSize = null) {
  const stat = fs.statSync(filePath);
  const total = logicalSize || stat.size;
  const requested = parseRange(request.headers.get("Range"), total);
  const range = requested
    ? { start: requested.start, end: Math.min(requested.end, stat.size - 1) }
    : logicalSize && stat.size < logicalSize
      ? { start: 0, end: stat.size - 1 }
      : null;
  const start = range?.start || 0;
  const end = range?.end ?? stat.size - 1;
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Accept-Ranges": "bytes",
    "Content-Type": mimeType || "audio/mp4",
    "Content-Length": String(end - start + 1),
    "Cache-Control": "no-store",
  };
  if (range) headers["Content-Range"] = `bytes ${start}-${end}/${total}`;
  const body = Readable.toWeb(fs.createReadStream(filePath, { start, end }));
  return new Response(body, { status: range ? 206 : 200, headers });
}

async function writeCacheBranch(token, stream, metadata, isComplete, signal) {
  const files = pathsFor(token);
  const target = isComplete ? files.complete : files.partial;
  const temporary = `${target}.${process.pid}.${Date.now()}.tmp`;
  try {
    await pipeline(Readable.fromWeb(stream), fs.createWriteStream(temporary), { signal });
    const size = fs.statSync(temporary).size;
    fs.renameSync(temporary, target);
    const record = { ...metadata, complete: isComplete, bytes: size, updatedAt: Date.now() };
    fs.writeFileSync(files.metadata, JSON.stringify(record));
    if (isComplete) indexComplete(token, record);
    evictIfNeeded();
  } catch (_) {
    try { fs.unlinkSync(temporary); } catch (_) {}
  }
}

async function handle(request, token) {
  const files = pathsFor(token);
  const metadata = readMetadata(token);
  if (metadata?.complete && fs.existsSync(files.complete)) {
    return fileResponse(request, files.complete, metadata.mimeType);
  }

  const requestedRange = request.headers.get("Range");
  if (metadata && !metadata.complete && metadata.totalBytes && fs.existsSync(files.partial)) {
    const range = parseRange(requestedRange, metadata.totalBytes);
    if (range && range.start < metadata.bytes) {
      return fileResponse(request, files.partial, metadata.mimeType, metadata.totalBytes);
    }
  }

  const resolution = entries.get(token);
  if (!resolution) return new Response("Stream resolution expired", { status: 410 });
  const transformed = await fetchTransformed(resolution, requestedRange, request.signal);
  const upstream = transformed.response;
  if (!upstream.ok && upstream.status !== 206) return upstream;

  const responseHeaders = new Headers(upstream.headers);
  responseHeaders.set("Access-Control-Allow-Origin", "*");
  responseHeaders.set("Cache-Control", "no-store");
  if (!upstream.body) return new Response(null, { status: upstream.status, headers: responseHeaders });

  const contentRange = upstream.headers.get("content-range");
  const match = /^bytes 0-(\d+)\/(\d+)$/i.exec(contentRange || "");
  const fullFromZero = upstream.status === 200 || (match && Number(match[1]) + 1 === Number(match[2]));
  if (!fullFromZero) return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });

  const [playback, cache] = upstream.body.tee();
  void writeCacheBranch(token, cache, {
    cacheKey: resolution.cacheKey,
    requestKey: resolution.requestKey,
    providerId: resolution.providerId,
    quality: resolution.requestedQuality,
    mimeType: resolution.mimeType,
    bitrate: resolution.bitrate,
    totalBytes: transformed.contentLength || resolution.contentLength || Number(upstream.headers.get("content-length")) || null,
  }, true, request.signal);
  return new Response(playback, { status: upstream.status, headers: responseHeaders });
}

function deezerKey(trackId) {
  const digest = crypto.createHash("md5").update(String(trackId)).digest("hex");
  const secret = "g4el58wc0zvf9na1";
  return Buffer.from(Array.from({ length: 16 }, (_, index) => digest.charCodeAt(index) ^ digest.charCodeAt(index + 16) ^ secret.charCodeAt(index)));
}

class DeezerDecryptTransform extends Transform {
  constructor(Blowfish, trackId, startBlock = 0, dropBytes = 0) {
    super(); this.pending = Buffer.alloc(0); this.block = startBlock; this.dropBytes = dropBytes;
    this.cipher = new Blowfish(deezerKey(trackId), Blowfish.MODE.CBC, Blowfish.PADDING.NULL);
    this.cipher.setIv(Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7]));
  }
  _transform(chunk, _encoding, callback) {
    this.pending = Buffer.concat([this.pending, chunk]);
    while (this.pending.length >= 2048) { this.pushBlock(this.pending.subarray(0, 2048)); this.pending = this.pending.subarray(2048); }
    callback();
  }
  _flush(callback) { if (this.pending.length) this.pushBlock(this.pending); callback(); }
  pushBlock(input) {
    let output = input;
    if (input.length === 2048 && this.block % 3 === 0) output = Buffer.from(this.cipher.decode(input, Blowfish.TYPE.UINT8_ARRAY));
    this.block += 1;
    if (this.dropBytes) { const drop = Math.min(this.dropBytes, output.length); this.dropBytes -= drop; output = output.subarray(drop); }
    if (output.length) this.push(output);
  }
}

async function fetchTransformed(resolution, requestedRange, signal) {
  if (resolution.transform?.type === "amazon-cenc") {
    if (!resolution.transform.decryptionKey) throw new Error("Amazon stream did not provide a decryption key");
    const child = spawn(ffmpegPath, ["-nostdin", "-loglevel", "error", "-decryption_key", resolution.transform.decryptionKey, "-i", resolution.url, "-vn", "-c:a", "pcm_s24le", "-f", "wav", "pipe:1"], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    signal?.addEventListener("abort", () => child.kill(), { once: true });
    let stderr = ""; child.stderr.on("data", (chunk) => { stderr = (stderr + chunk).slice(-1500); });
    child.once("error", (error) => child.stdout.destroy(error));
    child.once("close", (code) => { if (code && !signal?.aborted) child.stdout.destroy(new Error(`Amazon FFmpeg failed (${code}): ${stderr.trim()}`)); });
    return { response: new Response(Readable.toWeb(child.stdout), { headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" } }), contentLength: null };
  }

  const headers = new Headers(resolution.headers || {});
  let dropBytes = 0; let startBlock = 0;
  if (resolution.transform?.type === "deezer-bf-cbc-stripe") {
    const wanted = /bytes=(\d+)-/i.exec(requestedRange || "")?.[1];
    const start = Number(wanted) || 0; const aligned = Math.floor(start / 2048) * 2048;
    dropBytes = start - aligned; startBlock = aligned / 2048; headers.set("Range", `bytes=${aligned}-`);
  } else if (requestedRange) headers.set("Range", requestedRange);
  const upstream = await net.fetch(resolution.url, { headers, signal });
  if (resolution.transform?.type !== "deezer-bf-cbc-stripe" || !upstream.body) return { response: upstream, contentLength: resolution.contentLength };
  const { Blowfish } = await loadBlowfish();
  const decrypted = Readable.fromWeb(upstream.body).pipe(new DeezerDecryptTransform(Blowfish, resolution.transform.trackId, startBlock, dropBytes));
  const responseHeaders = new Headers(upstream.headers); responseHeaders.set("Content-Type", resolution.mimeType || "audio/mpeg"); responseHeaders.delete("Content-Encoding");
  return { response: new Response(Readable.toWeb(decrypted), { status: upstream.status, headers: responseHeaders }), contentLength: resolution.contentLength };
}

async function prefetch(resolution, targetBytes, signal) {
  const streamUrl = register(resolution);
  const token = streamUrl.slice("nova-media://stream/".length);
  const files = pathsFor(token);
  const current = readMetadata(token);
  if (current?.complete && fs.existsSync(files.complete)) return { hit: true, bytes: current.bytes };
  if (current?.bytes >= targetBytes && fs.existsSync(files.partial)) return { hit: true, bytes: current.bytes };

  const headers = new Headers(resolution.headers || {});
  headers.set("Range", `bytes=0-${Math.max(0, targetBytes - 1)}`);
  if (resolution.transform?.type === "amazon-cenc") return { skipped: true, reason: "encrypted-cenc-preload-disabled" };
  const transformed = await fetchTransformed(resolution, `bytes=0-${Math.max(0, targetBytes - 1)}`, signal);
  const response = transformed.response;
  if (!response.ok && response.status !== 206) throw new Error(`Preload HTTP ${response.status}`);
  const contentRange = /^bytes 0-(\d+)\/(\d+)$/i.exec(response.headers.get("content-range") || "");
  if (!contentRange) return { skipped: true, reason: "range-not-supported" };
  const buffer = Buffer.from(await response.arrayBuffer());
  const temporary = `${files.partial}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(temporary, buffer);
  fs.renameSync(temporary, files.partial);
  fs.writeFileSync(files.metadata, JSON.stringify({
    cacheKey: resolution.cacheKey,
    requestKey: resolution.requestKey,
    providerId: resolution.providerId,
    quality: resolution.requestedQuality,
    mimeType: resolution.mimeType,
    bitrate: resolution.bitrate,
    totalBytes: Number(contentRange[2]),
    complete: buffer.length >= Number(contentRange[2]),
    bytes: buffer.length,
    updatedAt: Date.now(),
  }));
  if (buffer.length >= Number(contentRange[2])) {
    fs.renameSync(files.partial, files.complete);
    indexComplete(token, readMetadata(token));
  }
  evictIfNeeded();
  return { hit: false, bytes: buffer.length };
}

function evictIfNeeded() {
  if (!cacheDirectory) return;
  const audioFiles = fs.readdirSync(cacheDirectory)
    .filter((name) => name.endsWith(".audio") || name.endsWith(".partial"))
    .map((name) => {
      const filePath = path.join(cacheDirectory, name);
      const stat = fs.statSync(filePath);
      return { filePath, size: stat.size, mtimeMs: stat.mtimeMs, token: name.split(".")[0] };
    })
    .sort((a, b) => a.mtimeMs - b.mtimeMs);
  let total = audioFiles.reduce((sum, item) => sum + item.size, 0);
  for (const item of audioFiles) {
    if (total <= maxBytes) break;
    try { fs.unlinkSync(item.filePath); } catch (_) { continue; }
    try { fs.unlinkSync(pathsFor(item.token).metadata); } catch (_) {}
    total -= item.size;
  }
}

module.exports = { configure, register, handle, prefetch, readMetadata, findComplete };
