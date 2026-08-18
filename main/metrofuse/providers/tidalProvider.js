"use strict";

const { json, request, splitEndpoints, USER_AGENT } = require("../http");
const { bestMatch } = require("./matching");
const TOKEN = "49YxDN9a2aFV6RTG";

function normalize(item) {
  const artists = (item.artists || []).map((artist) => ({ id: String(artist.id || ""), name: artist.name || "" }));
  return { id: String(item.id), source: "tidal", type: "song", title: item.title || "", artist: artists.map((a) => a.name).join(", ") || item.artist?.name || "", artists, album: item.album ? { id: String(item.album.id || ""), title: item.album.title || "" } : null, durationSeconds: Number(item.duration) || null, isrc: item.isrc || null, thumbnailUrl: item.album?.cover ? `https://resources.tidal.com/images/${item.album.cover.replace(/-/g, "/")}/640x640.jpg` : null };
}

function parseManifest(value) {
  if (!value) return null;
  let text = value;
  try { text = Buffer.from(value, "base64").toString("utf8"); } catch (_) {}
  try { const parsed = JSON.parse(text); return parsed.urls?.[0] || parsed.url || null; } catch (_) {}
  return /^https?:\/\//.test(text.trim()) ? text.trim() : null;
}

class TidalProvider {
  constructor({ getSettings = () => ({}) } = {}) { this.id = "tidal"; this.name = "TIDAL"; this.getSettings = getSettings; this.capabilities = Object.freeze({ catalog: false, search: true, progressive: true, dash: true, drm: false, requiresResolver: true }); }
  endpoints(options = {}) { return splitEndpoints(options.settings?.tidalResolverEndpoints || this.getSettings().tidalResolverEndpoints); }
  async search(query, options = {}) {
    if (!String(query || "").trim()) return [];
    const url = new URL("https://tidal.com/v1/search/tracks"); Object.entries({ countryCode: "US", locale: "en_US", deviceType: "BROWSER", query: query.trim(), limit: String(options.limit || 20), offset: "0" }).forEach(([k, v]) => url.searchParams.set(k, v));
    const payload = await json(url, { headers: { "x-tidal-token": TOKEN, "User-Agent": USER_AGENT } });
    return (payload.items || payload.data?.items || []).map(normalize);
  }
  async health(options = {}) { try { await this.search("Daft Punk", { limit: 1 }); const endpoints = this.endpoints(options); return { ok: endpoints.length > 0, warning: endpoints.length ? null : "Configure a TIDAL resolver to play audio" }; } catch (error) { return { ok: false, error: error.message }; } }
  async resolve(track, options = {}) {
    const endpoints = this.endpoints(options); if (!endpoints.length) throw new Error("TIDAL requires a compatible resolver endpoint in Settings");
    const candidates = track.source === this.id && /^\d+$/.test(String(track.id)) ? [track] : await this.search(`${track.title || ""} ${track.artist || ""}`);
    const matched = track.source === this.id ? candidates[0] : bestMatch(track, candidates, 0.7); if (!matched) throw new Error(`TIDAL match not found for ${track.title || track.id}`);
    const qualities = options.quality === "low" ? ["LOW"] : options.quality === "high" ? ["HIGH", "LOW"] : ["HI_RES_LOSSLESS", "LOSSLESS", "HIGH"];
    const failures = [];
    for (const base of endpoints) for (const quality of qualities) {
      try {
        const url = new URL(`${base}/track`); url.searchParams.set("id", matched.id); url.searchParams.set("quality", quality);
        const payload = await json(url, { headers: { "User-Agent": "MetroFuse-Desktop" } }); const data = payload.data || payload;
        const streamUrl = data.url || data.streamUrl || parseManifest(data.manifest);
        if (!streamUrl) throw new Error("resolver returned only an unsupported DASH manifest");
        const probe = await request(streamUrl, { headers: { Range: "bytes=0-0" } }); if (!probe.ok && probe.status !== 206) throw new Error(`stream HTTP ${probe.status}`);
        return { url: streamUrl, cacheKey: `tidal:${matched.id}:${data.audioQuality || quality}`, mimeType: data.manifestMimeType?.includes("flac") || quality.includes("LOSSLESS") ? "audio/flac" : "audio/mp4", bitrate: Number(data.bitrate) || (quality.includes("LOSSLESS") ? 900000 : 320000), contentLength: Number(probe.headers.get("content-range")?.split("/")[1] || probe.headers.get("content-length")) || null, expiresAt: Date.now() + 45 * 60_000, headers: { "User-Agent": USER_AGENT }, progressive: true, drm: false, metadata: matched };
      } catch (error) { failures.push(`${base}/${quality}: ${error.message}`); }
    }
    throw new Error(failures.join(" | ").slice(0, 700));
  }
}

module.exports = TidalProvider;
