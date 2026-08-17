"use strict";

const { json, splitEndpoints, USER_AGENT } = require("../http");
const { bestMatch } = require("./matching");

function normalize(item) {
  const artist = item.performer?.name || item.album?.artist?.name || "";
  return {
    id: String(item.id), source: "qobuz", type: "song", title: item.title || "", artist,
    artists: [{ id: String(item.performer?.id || ""), name: artist }],
    album: item.album ? { id: String(item.album.id || ""), title: item.album.title || "" } : null,
    durationSeconds: Number(item.duration) || null, isrc: item.isrc || null,
    thumbnailUrl: item.album?.image?.large || item.album?.image?.small || null,
    hires: Boolean(item.hires), bitDepth: item.maximum_bit_depth || null, sampleRate: item.maximum_sampling_rate || null,
  };
}

class QobuzProvider {
  constructor({ getSettings = () => ({}) } = {}) {
    this.id = "qobuz"; this.name = "Qobuz"; this.getSettings = getSettings;
    this.capabilities = Object.freeze({ catalog: false, search: true, progressive: true, hls: false, drm: false, requiresResolver: true });
  }
  endpoints(options = {}) { return splitEndpoints(options.settings?.qobuzCustomInstances || this.getSettings().qobuzCustomInstances); }
  async first(endpoints, operation) {
    if (!endpoints.length) throw new Error("Qobuz requires at least one Kenny-compatible resolver in Settings");
    const failures = [];
    for (const endpoint of endpoints) {
      try { return await operation(endpoint); } catch (error) { failures.push(`${endpoint}: ${error.message}`); }
    }
    throw new Error(failures.join(" | ").slice(0, 700));
  }
  async search(query, options = {}) {
    if (!String(query || "").trim()) return [];
    return this.first(this.endpoints(options), async (base) => {
      const url = new URL(`${base}/api/get-music`); url.searchParams.set("q", query.trim()); url.searchParams.set("offset", "0");
      const payload = await json(url, { headers: { Referer: `${base}/`, "User-Agent": USER_AGENT } });
      if (!payload.success) throw new Error(payload.error || "Qobuz resolver rejected search");
      return (payload.data?.tracks?.items || []).map(normalize);
    });
  }
  async health(options = {}) {
    try { await this.search("Daft Punk", { ...options, limit: 1 }); return { ok: true }; }
    catch (error) { return { ok: false, error: error.message }; }
  }
  async resolve(track, options = {}) {
    const candidates = track.source === this.id && /^\d+$/.test(String(track.id)) ? [track] : await this.search(`${track.title || ""} ${track.artist || ""}`, options);
    const matched = track.source === this.id ? candidates[0] : bestMatch(track, candidates, 0.7);
    if (!matched) throw new Error(`Qobuz match not found for ${track.title || track.id}`);
    const requested = options.settings?.qobuzQualityCode || (options.quality === "low" ? 5 : options.quality === "high" ? 6 : 27);
    const ladder = [27, 7, 6, 5];
    const formats = ladder.slice(Math.max(0, ladder.indexOf(Number(requested))));
    return this.first(this.endpoints(options), async (base) => {
      let last;
      for (const quality of formats) {
        try {
          const url = new URL(`${base}/api/download-music`); url.searchParams.set("track_id", matched.id); url.searchParams.set("quality", String(quality));
          const payload = await json(url, { headers: { Origin: base, Referer: `${base}/`, "User-Agent": USER_AGENT } });
          if (!payload.success) throw new Error(payload.error || payload.message || `quality ${quality} rejected`);
          const data = payload.data || payload;
          if (!data.url) throw new Error("Qobuz resolver returned no stream URL");
          const actual = Number(data.format_id) || quality;
          return { url: data.url, cacheKey: `qobuz:${matched.id}:${actual}`, mimeType: data.mime_type || (actual === 5 ? "audio/mpeg" : "audio/flac"), bitrate: Number(data.bitrate || data.bit_rate) || (actual === 5 ? 320000 : 900000), contentLength: null, expiresAt: Date.now() + 5 * 60_000, headers: { "User-Agent": USER_AGENT }, progressive: true, drm: false, metadata: matched };
        } catch (error) { last = error; }
      }
      throw last || new Error("Qobuz stream unavailable");
    });
  }
}

module.exports = QobuzProvider;
