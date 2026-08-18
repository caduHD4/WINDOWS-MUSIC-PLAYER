"use strict";

const { json, request, USER_AGENT } = require("../http");
const { bestMatch } = require("./matching");

const TOKEN_URL = "https://yesitworkssomehow-funny-deeza-api-and-yeah.hf.space/apple/token";
const AMP = "https://amp-api.music.apple.com/v1/catalog/us";
const STREAM = "https://yesitworkssomehow-funi-lyric-api.hf.space/stream";

class AppleMusicProvider {
  constructor() {
    this.id = "appleMusic"; this.name = "Apple Music"; this.token = null;
    this.capabilities = Object.freeze({ catalog: false, search: true, progressive: true, hls: false, drm: false });
  }
  async bearer(force = false) {
    if (!force && this.token?.expiresAt > Date.now()) return this.token.value;
    const response = await request(TOKEN_URL);
    const body = (await response.text()).trim();
    if (!response.ok) throw new Error(`Apple token HTTP ${response.status}`);
    let value = body;
    if (!body.startsWith("eyJ")) { const parsed = JSON.parse(body); value = parsed.token || parsed.jwt || parsed.access_token; }
    if (!value?.startsWith("eyJ")) throw new Error("Apple token endpoint returned no JWT");
    this.token = { value, expiresAt: Date.now() + 30 * 60_000 }; return value;
  }
  headers(token) { return { Authorization: `Bearer ${token}`, Origin: "https://music.apple.com", Referer: "https://music.apple.com/", "User-Agent": USER_AGENT }; }
  async search(query, options = {}) {
    if (!String(query || "").trim()) return [];
    const token = await this.bearer();
    const url = new URL(`${AMP}/search`); url.searchParams.set("term", query.trim()); url.searchParams.set("types", "songs"); url.searchParams.set("limit", String(options.limit || 10));
    const payload = await json(url, { headers: this.headers(token) });
    const list = payload.results?.songs?.data || Object.values(payload.resources?.songs || {});
    return list.map((item) => ({ id: item.id, source: this.id, type: "song", title: item.attributes?.name || "", artist: item.attributes?.artistName || "", artists: [{ name: item.attributes?.artistName || "" }], album: { title: item.attributes?.albumName || "" }, durationSeconds: item.attributes?.durationInMillis ? item.attributes.durationInMillis / 1000 : null, isrc: item.attributes?.isrc || null, permalinkUrl: item.attributes?.url || null, thumbnailUrl: item.attributes?.artwork?.url?.replace("{w}", "600").replace("{h}", "600") || null }));
  }
  async health() { try { await this.bearer(); return { ok: true }; } catch (error) { return { ok: false, error: error.message }; } }
  async resolve(track, options = {}) {
    const candidates = track.source === this.id && track.permalinkUrl ? [track] : await this.search(`${track.title || ""} ${track.artist || ""}`);
    const matched = track.source === this.id ? candidates[0] : bestMatch(track, candidates, 0.72);
    if (!matched?.permalinkUrl) throw new Error(`Apple Music match not found for ${track.title || track.id}`);
    const wanted = options.settings?.appleAudioQuality || (options.quality === "lossless" ? "atmos" : "aac");
    const codecs = wanted === "atmos" ? ["atmos", "ac3", "aac", "aac-web"] : wanted === "ac3" ? ["ac3", "aac", "aac-web"] : [wanted, "aac-web"];
    let selected;
    for (const codec of [...new Set(codecs)]) {
      const url = new URL(STREAM); url.searchParams.set("url", matched.permalinkUrl); url.searchParams.set("codec", codec);
      const response = await request(url, { headers: { Range: "bytes=0-0" } });
      if (response.ok || response.status === 206) { selected = { url: url.toString(), codec }; break; }
    }
    if (!selected) throw new Error("Apple Music stream resolver rejected all configured codecs");
    return { url: selected.url, cacheKey: `appleMusic:${matched.id}:${selected.codec}`, mimeType: "audio/mp4", bitrate: selected.codec === "atmos" ? 768000 : selected.codec === "ac3" ? 384000 : 256000, contentLength: null, expiresAt: Date.now() + 2 * 60 * 60_000, headers: { "User-Agent": USER_AGENT }, progressive: true, drm: false, metadata: matched };
  }
}

module.exports = AppleMusicProvider;
