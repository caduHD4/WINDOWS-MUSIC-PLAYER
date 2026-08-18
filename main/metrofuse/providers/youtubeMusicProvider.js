"use strict";

const vm = require("node:vm");

const MAX_SCRIPT_TIME_MS = 1_500;

function bestThumbnail(thumbnails) {
  if (!Array.isArray(thumbnails) || thumbnails.length === 0) return null;
  return [...thumbnails].sort((a, b) => (b.width || 0) - (a.width || 0))[0]?.url || null;
}

function normalizeItem(item) {
  const id = item?.id || item?.endpoint?.payload?.videoId || null;
  const thumbnails = item?.thumbnails || item?.thumbnail?.contents || [];
  const artists = Array.isArray(item?.artists)
    ? item.artists.map((artist) => ({ id: artist.channel_id || null, name: artist.name || "" }))
    : [];
  const album = item?.album ? { id: item.album.id || null, title: item.album.name || "" } : null;
  const type = item?.item_type || (id ? "song" : album ? "album" : "unknown");

  return {
    id,
    source: "youtubeMusic",
    type,
    title: item?.title?.text || item?.title || item?.name || "",
    artists,
    artist: artists.map((artist) => artist.name).filter(Boolean).join(", "),
    album,
    durationSeconds: item?.duration?.seconds || null,
    thumbnailUrl: bestThumbnail(thumbnails),
    browseId: item?.endpoint?.payload?.browseId || item?.id || null,
  };
}

class YouTubeMusicProvider {
  constructor({ language = "pt", country = "BR", cookie = "" } = {}) {
    this.id = "youtubeMusic";
    this.name = "YouTube Music";
    this.language = language;
    this.country = country;
    this.cookie = cookie;
    this.capabilities = Object.freeze({ catalog: true, search: true, progressive: true, hls: false, drm: false });
    this.clientPromise = null;
  }

  async client() {
    if (!this.clientPromise) {
      this.clientPromise = import("youtubei.js").then(async ({ Innertube, Platform }) => {
        Platform.shim.eval = (data, environment) => {
          const context = Object.assign(Object.create(null), environment);
          return vm.runInNewContext(`(function(){${data.output}\n})()`, context, {
            timeout: MAX_SCRIPT_TIME_MS,
            displayErrors: false,
          });
        };
        return Innertube.create({
          lang: this.language,
          location: this.country,
          cookie: this.cookie || undefined,
        });
      });
    }
    return this.clientPromise;
  }

  async health() {
    try {
      const client = await this.client();
      await client.music.getSearchSuggestions("music");
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  }

  async home() {
    const client = await this.client();
    const feed = await client.music.getHomeFeed();
    return {
      source: this.id,
      sections: (feed.sections || []).map((section, index) => ({
        id: `youtubeMusic:${index}`,
        title: section.header?.title?.text || section.header?.title || "",
        items: (section.contents || []).map(normalizeItem).filter((item) => item.id || item.browseId),
      })),
    };
  }

  async search(query, options = {}) {
    if (typeof query !== "string" || !query.trim()) return [];
    const client = await this.client();
    const filter = options.type && options.type !== "all" ? { type: options.type } : undefined;
    const result = await client.music.search(query.trim(), filter);
    return (result.contents || [])
      .flatMap((shelf) => shelf.contents || [])
      .map(normalizeItem)
      .filter((item) => item.id || item.browseId);
  }

  async resolve(track, options = {}) {
    const videoId = track?.id || track?.videoId;
    if (!videoId) throw new Error("YouTube Music track has no video id");
    const client = await this.client();
    const info = await client.music.getInfo(videoId);
    const quality = options.quality === "low" ? "bestefficiency" : "best";
    const format = info.chooseFormat({ type: "audio", quality });
    const url = await format.decipher(client.session.player);
    const expiresAt = Number(new URL(url).searchParams.get("expire")) * 1000 || null;

    return {
      url,
      cacheKey: `youtubeMusic:${videoId}:itag:${format.itag}`,
      mimeType: format.mime_type || "audio/mp4",
      bitrate: format.bitrate || null,
      contentLength: Number(format.content_length) || null,
      expiresAt,
      headers: {},
      progressive: true,
      drm: false,
      metadata: {
        id: videoId,
        title: info.basic_info?.title || track.title || "",
        artist: info.basic_info?.author || track.artist || "",
        durationSeconds: info.basic_info?.duration || track.durationSeconds || null,
        thumbnailUrl: bestThumbnail(info.basic_info?.thumbnail),
      },
    };
  }
}

module.exports = { YouTubeMusicProvider, normalizeItem };
