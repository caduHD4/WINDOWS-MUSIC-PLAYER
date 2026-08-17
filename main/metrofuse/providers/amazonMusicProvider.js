"use strict";

const crypto = require("node:crypto");
const { json, request, USER_AGENT } = require("../http");
const { bestMatch } = require("./matching");

const MUSIC = "https://music.amazon.com";
const SEARCH = "https://na.web.skill.music.a2z.com/api/showSearch";
const RESOLVE = "https://t2tunes.site/api/amazon-music/media-from-asin";

function walk(value, visit) { if (!value || typeof value !== "object") return; visit(value); for (const child of Object.values(value)) walk(child, visit); }
function first(obj, keys) { for (const key of keys) if (typeof obj?.[key] === "string" && obj[key].trim()) return obj[key].trim(); return ""; }

class AmazonMusicProvider {
  constructor({ getSettings = () => ({}) } = {}) { this.id = "amazonMusic"; this.name = "Amazon Music"; this.getSettings = getSettings; this.session = null; this.capabilities = Object.freeze({ catalog: false, search: true, progressive: false, encrypted: true, drm: false, ffmpeg: true }); }
  async ensureSession() {
    if (this.session?.expiresAt > Date.now()) return this.session;
    const home = await request(MUSIC); const cookie = (home.headers.getSetCookie?.() || [home.headers.get("set-cookie")]).filter(Boolean).map((entry) => entry.split(";", 1)[0]).join("; ");
    let config = {}; try { config = await json(`${MUSIC}/config.json`, { headers: { Referer: MUSIC, Cookie: cookie } }); } catch (_) {}
    this.session = { deviceId: config.deviceId || crypto.randomBytes(8).toString("hex"), sessionId: config.sessionId || crypto.randomUUID(), version: config.version || "1.0.0", csrf: config.csrf || {}, cookie, expiresAt: Date.now() + 30 * 60_000 }; return this.session;
  }
  headers(page, session) {
    const requestId = crypto.randomUUID();
    return { "x-amzn-authentication": JSON.stringify({ interface: "ClientAuthenticationInterface.v1_0.ClientTokenElement", accessToken: "" }), "x-amzn-device-model": "WEBPLAYER", "x-amzn-device-id": session.deviceId, "x-amzn-session-id": session.sessionId, "x-amzn-user-agent": USER_AGENT, "x-amzn-device-family": "WebPlayer", "x-amzn-device-request-id": requestId, "x-amzn-request-id": requestId, "x-amzn-application-version": session.version, "x-amzn-csrf": JSON.stringify({ interface: "CSRFInterface.v1_0.CSRFHeaderElement", token: session.csrf.token || "", timestamp: session.csrf.ts || String(Math.floor(Date.now() / 1000)), rndNonce: session.csrf.rnd || String(Math.floor(Math.random() * 2e9)) }), "x-amzn-music-domain": "music.amazon.com", "x-amzn-page-url": page, "x-amzn-timestamp": String(Date.now()), "x-amzn-device-type-id": "A1PY8Q7986S686" };
  }
  async search(query, options = {}) {
    if (!String(query || "").trim()) return [];
    const session = await this.ensureSession(); const page = `${MUSIC}/search/${encodeURIComponent(query.trim())}`; const headers = this.headers(page, session);
    const endpoint = options.settings?.amazonSearchApiUrl || this.getSettings().amazonSearchApiUrl || SEARCH;
    const payload = await json(endpoint, { method: "POST", headers: { ...headers, Cookie: session.cookie, "Content-Type": "text/plain;charset=UTF-8", Origin: MUSIC, Referer: page }, body: JSON.stringify({ filter: JSON.stringify({ IsLibrary: ["false"] }), keyword: JSON.stringify({ interface: "Web.TemplatesInterface.v1_0.Touch.SearchTemplateInterface.SearchKeywordClientInformation", keyword: query.trim() }), suggestedKeyword: query.trim(), userHash: JSON.stringify({ level: "LIBRARY_MEMBER" }), headers: JSON.stringify(headers) }) });
    const items = new Map(); walk(payload, (obj) => {
      const asin = first(obj, ["asin", "ASIN", "trackAsin", "catalogItemId"]); const title = first(obj, ["title", "name", "trackTitle"]);
      if (!/^[A-Z0-9]{10}$/i.test(asin) || !title) return;
      const artist = first(obj, ["artistName", "artist", "subtitle", "primaryArtistName"]);
      items.set(asin, { id: asin, source: this.id, type: "song", title, artist, artists: [{ name: artist }], album: { title: first(obj, ["albumTitle", "albumName"]) }, durationSeconds: Number(obj.duration || obj.durationSeconds || 0) || null, thumbnailUrl: first(obj, ["imageUrl", "artwork", "coverArtUrl"]) || null });
    });
    return [...items.values()].slice(0, options.limit || 20);
  }
  async health() { try { await this.ensureSession(); return { ok: true }; } catch (error) { return { ok: false, error: error.message }; } }
  async resolve(track, options = {}) {
    const candidates = track.source === this.id && /^[A-Z0-9]{10}$/i.test(String(track.id)) ? [track] : await this.search(`${track.title || ""} ${track.artist || ""}`, options);
    const matched = track.source === this.id ? candidates[0] : bestMatch(track, candidates, 0.68); if (!matched) throw new Error(`Amazon Music match not found for ${track.title || track.id}`);
    const settings = { ...this.getSettings(), ...(options.settings || {}) }; const quality = settings.amazonAudioQuality || (options.quality === "lossless" ? "HI_RES" : "HI_RES");
    const url = new URL(settings.amazonResolveApiUrl || RESOLVE); url.searchParams.set("asin", matched.id); url.searchParams.set("country", settings.contentCountry || "US"); url.searchParams.set("codec", quality === "ATMOS" ? "eac3" : "flac");
    const payload = await json(url, { headers: { Origin: "https://t2tunes.site", Referer: "https://t2tunes.site/" } }); const root = Array.isArray(payload) ? payload[0] : payload.data || payload; const info = root.streamInfo || root.data?.streamInfo || root;
    const streamUrl = first(info, ["streamUrl", "url"]) || first(root, ["streamUrl", "url"]); const key = first(info, ["decryptionKey", "key", "decrypt_key"]) || first(root, ["decryptionKey", "key", "decrypt_key"]);
    if (!streamUrl) throw new Error("Amazon resolver returned no stream URL"); if (!key) throw new Error("Amazon resolver returned no CENC decryption key");
    return { url: streamUrl, cacheKey: `amazonMusic:${matched.id}:${quality}`, mimeType: "audio/wav", bitrate: Number(info.bitrate) || 900000, contentLength: null, expiresAt: Date.now() + 30 * 60_000, headers: { "User-Agent": USER_AGENT }, progressive: false, drm: false, transform: { type: "amazon-cenc", decryptionKey: key }, metadata: matched };
  }
}

module.exports = AmazonMusicProvider;
