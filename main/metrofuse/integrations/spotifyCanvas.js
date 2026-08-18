"use strict";

const { json, request, USER_AGENT } = require("../http");
const CANVAZ = "https://spclient.wg.spotify.com/canvaz-cache/v0/canvases";

function varint(value) { const out = []; let n = value >>> 0; while (n > 127) { out.push((n & 127) | 128); n >>>= 7; } out.push(n); return Buffer.from(out); }
function field(number, bytes) { return Buffer.concat([varint((number << 3) | 2), varint(bytes.length), bytes]); }
function requestBody(uri) { return field(1, field(1, Buffer.from(uri))); }
function readVarint(buffer, offset) { let value = 0, shift = 0, cursor = offset; while (cursor < buffer.length) { const byte = buffer[cursor++]; value |= (byte & 127) << shift; if (!(byte & 128)) return [value, cursor]; shift += 7; } return [0, cursor]; }
function messages(buffer, wanted) { const result = []; let offset = 0; while (offset < buffer.length) { let tag; [tag, offset] = readVarint(buffer, offset); const number = tag >> 3, wire = tag & 7; if (wire === 2) { let length; [length, offset] = readVarint(buffer, offset); const value = buffer.subarray(offset, offset + length); offset += length; if (number === wanted) result.push(value); } else if (wire === 0) [, offset] = readVarint(buffer, offset); else break; } return result; }
function stringField(buffer, wanted) { return messages(buffer, wanted).map((item) => item.toString("utf8")).find(Boolean) || null; }

class SpotifyCanvas {
  constructor({ getCredential }) { this.getCredential = getCredential; this.token = null; }
  cookie() { const value = this.getCredential("spotifyCookie"); if (!/(^|;\s*)sp_dc=/.test(value)) throw new Error("Spotify Canvas requires a Spotify cookie containing sp_dc"); return value; }
  async accessToken() { if (this.token?.expiresAt > Date.now() + 30_000) return this.token.value; const payload = await json("https://open.spotify.com/get_access_token?reason=transport&productType=web_player", { headers: { Cookie: this.cookie(), Referer: "https://open.spotify.com/" } }); const value = payload.accessToken || payload.access_token; if (!value) throw new Error("Spotify returned no web access token"); this.token = { value, expiresAt: Number(payload.accessTokenExpirationTimestampMs) || Date.now() + 50 * 60_000 }; return value; }
  async trackUri(track) { if (/^[A-Za-z0-9]{22}$/.test(String(track.spotifyId || ""))) return `spotify:track:${track.spotifyId}`; const token = await this.accessToken(); const url = new URL("https://api.spotify.com/v1/search"); url.searchParams.set("q", `track:${track.title || ""} artist:${track.artist || ""}`); url.searchParams.set("type", "track"); url.searchParams.set("limit", "5"); const payload = await json(url, { headers: { Authorization: `Bearer ${token}` } }); const items = payload.tracks?.items || []; const normalized = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); const wanted = normalized(track.title); const selected = items.find((item) => normalized(item.name) === wanted) || items[0]; return selected?.uri || null; }
  async resolve(track) { const uri = await this.trackUri(track); if (!uri) return null; const token = await this.accessToken(); const response = await request(CANVAZ, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/protobuf", "User-Agent": USER_AGENT }, body: requestBody(uri) }); if (!response.ok) throw new Error(`Spotify Canvaz HTTP ${response.status}`); const root = Buffer.from(await response.arrayBuffer()); for (const canvas of messages(root, 1)) { const linked = stringField(canvas, 5); const url = stringField(canvas, 2); if (url && (!linked || linked.toLowerCase() === uri.toLowerCase())) return { url, headers: { Referer: "https://open.spotify.com/", "User-Agent": USER_AGENT }, trackUri: uri }; } return null; }
}

module.exports = SpotifyCanvas;
