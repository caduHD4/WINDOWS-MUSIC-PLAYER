"use strict";

const WebSocket = require("ws");
const zlib = require("node:zlib");

function varint(value) { let n = BigInt(Math.max(0, Number(value) || 0)); const out = []; while (n > 127n) { out.push(Number(n & 127n) | 128); n >>= 7n; } out.push(Number(n)); return Buffer.from(out); }
function tag(number, wire) { return varint((number << 3) | wire); }
function str(number, value) { const data = Buffer.from(String(value || "")); return Buffer.concat([tag(number, 2), varint(data.length), data]); }
function bytes(number, value) { return Buffer.concat([tag(number, 2), varint(value.length), value]); }
function integer(number, value) { return Buffer.concat([tag(number, 0), varint(value)]); }
function float(number, value) { const data = Buffer.alloc(4); data.writeFloatLE(Number(value) || 0); return Buffer.concat([tag(number, 5), data]); }
function bool(number, value) { return integer(number, value ? 1 : 0); }
function readVarint(buffer, start) { let value = 0n, shift = 0n, offset = start; while (offset < buffer.length) { const byte = buffer[offset++]; value |= BigInt(byte & 127) << shift; if (!(byte & 128)) break; shift += 7n; } return [Number(value), offset]; }
function decode(buffer) { const fields = new Map(); let offset = 0; while (offset < buffer.length) { let raw; [raw, offset] = readVarint(buffer, offset); const number = raw >> 3, wire = raw & 7; let value; if (wire === 0) [value, offset] = readVarint(buffer, offset); else if (wire === 2) { let length; [length, offset] = readVarint(buffer, offset); value = buffer.subarray(offset, offset + length); offset += length; } else if (wire === 5) { value = buffer.readFloatLE(offset); offset += 4; } else if (wire === 1) { value = buffer.readDoubleLE(offset); offset += 8; } else break; const list = fields.get(number) || []; list.push(value); fields.set(number, list); } return fields; }
const one = (fields, number) => fields.get(number)?.[0]; const text = (fields, number) => one(fields, number)?.toString("utf8") || "";
function envelope(type, payload = Buffer.alloc(0)) { return Buffer.concat([str(1, type), bytes(2, payload), bool(3, false)]); }
function decodeEnvelope(data) { const fields = decode(Buffer.from(data)); let payload = one(fields, 2) || Buffer.alloc(0); if (one(fields, 3)) payload = zlib.gunzipSync(payload); return { type: text(fields, 1), payload }; }
function trackPayload(track) { return Buffer.concat([str(1, track.id), str(2, track.title), str(3, track.artist), str(4, track.album || ""), integer(5, track.duration || 0), str(6, track.thumbnail || "")]); }
function decodeTrack(buffer) { const f = decode(buffer); return { id: text(f, 1), title: text(f, 2), artist: text(f, 3), album: text(f, 4) || null, duration: one(f, 5) || 0, thumbnail: text(f, 6) || null }; }

class ListenTogether {
  constructor({ emit }) { this.emit = emit; this.socket = null; this.status = { connected: false, role: "none", roomCode: null, userId: null, pending: [] }; }
  connect(server) { if (this.socket?.readyState === WebSocket.OPEN) return Promise.resolve(); return new Promise((resolve, reject) => { this.close(); const socket = this.socket = new WebSocket(server); socket.binaryType = "arraybuffer"; socket.once("open", () => { this.status.connected = true; this.emit("status", this.status); resolve(); }); socket.once("error", reject); socket.on("close", () => { this.status.connected = false; this.emit("status", this.status); }); socket.on("message", (data) => this.receive(data)); }); }
  send(type, payload) { if (this.socket?.readyState !== WebSocket.OPEN) throw new Error("Listen Together is not connected"); this.socket.send(envelope(type, payload)); }
  async create(server, username) { await this.connect(server); this.send("create_room", str(1, username)); }
  async join(server, roomCode, username) { await this.connect(server); this.send("join_room", Buffer.concat([str(1, roomCode.toUpperCase()), str(2, username)])); }
  approve(userId) { this.send("approve_join", str(1, userId)); }
  reject(userId, reason = "") { this.send("reject_join", Buffer.concat([str(1, userId), str(2, reason)])); }
  action(action) { const parts = [str(1, action.action)]; if (action.trackId) parts.push(str(2, action.trackId)); if (action.position != null) parts.push(integer(3, action.position)); if (action.trackInfo) parts.push(bytes(4, trackPayload(action.trackInfo))); if (action.insertNext) parts.push(bool(5, true)); for (const track of action.queue || []) parts.push(bytes(6, trackPayload(track))); if (action.queueTitle) parts.push(str(7, action.queueTitle)); if (action.volume != null) parts.push(float(8, action.volume)); this.send("playback_action", Buffer.concat(parts)); }
  receive(data) { try { const message = decodeEnvelope(data); const f = decode(message.payload); let payload = {};
      if (message.type === "room_created") { payload = { roomCode: text(f, 1), userId: text(f, 2), sessionToken: text(f, 3) }; Object.assign(this.status, { role: "host", roomCode: payload.roomCode, userId: payload.userId }); }
      else if (message.type === "join_request") { payload = { userId: text(f, 1), username: text(f, 2) }; this.status.pending.push(payload); }
      else if (message.type === "join_approved") { payload = { roomCode: text(f, 1), userId: text(f, 2), sessionToken: text(f, 3) }; Object.assign(this.status, { role: "guest", roomCode: payload.roomCode, userId: payload.userId }); }
      else if (message.type === "sync_playback") { payload = { action: text(f, 1), trackId: text(f, 2) || null, position: one(f, 3) || 0, trackInfo: one(f, 4) ? decodeTrack(one(f, 4)) : null, volume: one(f, 8) }; }
      else if (["join_rejected", "kicked"].includes(message.type)) payload = { reason: text(f, 1) };
      else if (message.type === "error") payload = { code: text(f, 1), message: text(f, 2) };
      this.emit(message.type, payload); this.emit("status", this.status);
    } catch (error) { this.emit("error", { message: error.message }); } }
  leave() { try { this.send("leave_room"); } catch (_) {} this.close(); }
  close() { try { this.socket?.close(1000); } catch (_) {} this.socket = null; Object.assign(this.status, { connected: false, role: "none", roomCode: null, userId: null, pending: [] }); }
}

module.exports = ListenTogether;
module.exports._codec = { envelope, decodeEnvelope, trackPayload, decodeTrack };
