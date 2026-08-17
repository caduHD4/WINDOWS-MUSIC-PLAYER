"use strict";

const { json, USER_AGENT } = require("../http");
const { bestMatch } = require("./matching");

const SEARCH = "https://api.deezer.com/search/track";
const DEFAULT_RESOLVER = "https://yesitworkssomehow-funny-deeza-api-and-yeah.hf.space/get_url";

function normalize(item) {
  return {
    id: String(item.id), source: "deezer", type: "song", title: item.title || "",
    artist: item.artist?.name || "", artists: [{ id: String(item.artist?.id || ""), name: item.artist?.name || "" }],
    album: item.album ? { id: String(item.album.id || ""), title: item.album.title || "" } : null,
    durationSeconds: Number(item.duration) || null, isrc: item.isrc || null,
    thumbnailUrl: item.album?.cover_xl || item.album?.cover_big || null,
  };
}

class DeezerProvider {
  constructor({ getSettings = () => ({}) } = {}) {
    this.id = "deezer";
    this.name = "Deezer";
    this.getSettings = getSettings;
    this.capabilities = Object.freeze({ catalog: false, search: true, progressive: true, encrypted: true, drm: false });
  }

  async search(query, options = {}) {
    if (!String(query || "").trim()) return [];
    const url = new URL(SEARCH);
    url.searchParams.set("q", query.trim());
    url.searchParams.set("limit", String(options.limit || 20));
    const payload = await json(url);
    return (payload.data || []).map(normalize);
  }

  async health() {
    try { await this.search("Daft Punk", { limit: 1 }); return { ok: true }; }
    catch (error) { return { ok: false, error: error.message }; }
  }

  async resolve(track, options = {}) {
    const settings = { ...this.getSettings(), ...(options.settings || {}) };
    const candidates = track.source === this.id && /^\d+$/.test(String(track.id))
      ? [track]
      : await this.search(`${track.title || ""} ${track.artist || ""}`, { limit: 20 });
    const matched = track.source === this.id ? candidates[0] : bestMatch(track, candidates, 0.7);
    if (!matched) throw new Error(`Deezer match not found for ${track.title || track.id}`);
    const quality = settings.deezerAudioQuality || (options.quality === "lossless" ? "FLAC" : options.quality === "low" ? "MP3_128" : "MP3_320");
    const formats = quality === "FLAC" ? ["FLAC", "MP3_320", "MP3_128"] : quality === "MP3_128" ? ["MP3_128"] : ["MP3_320", "MP3_128"];
    const resolver = settings.deezerResolverUrl || DEFAULT_RESOLVER;
    const payload = await json(resolver, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": USER_AGENT },
      body: JSON.stringify({ formats, ids: [Number(matched.id)], fast: settings.deezerFastMode === true }),
    });
    const mediaList = payload?.data?.[0]?.media || [];
    const media = mediaList.find((entry) => formats.includes(entry.format)) || mediaList[0];
    const source = media?.sources?.[1] || media?.sources?.[0];
    if (!source?.url) throw new Error("Deezer resolver returned no stream URL");
    if (media?.cipher?.type !== "BF_CBC_STRIPE") throw new Error(`Unsupported Deezer cipher: ${media?.cipher?.type || "none"}`);
    const format = media.format || quality;
    return {
      url: source.url,
      cacheKey: `deezer:${matched.id}:${format}`,
      mimeType: format === "FLAC" ? "audio/flac" : "audio/mpeg",
      bitrate: format === "FLAC" ? 900000 : format === "MP3_320" ? 320000 : 128000,
      contentLength: Number(media.filesize) || null,
      expiresAt: Number(media.exp) * 1000 || Date.now() + 30 * 60_000,
      headers: { "User-Agent": USER_AGENT }, progressive: true, drm: false,
      transform: { type: "deezer-bf-cbc-stripe", trackId: String(matched.id) }, metadata: matched,
    };
  }
}

module.exports = DeezerProvider;
