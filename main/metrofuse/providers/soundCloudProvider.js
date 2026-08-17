"use strict";

const { bestMatch } = require("./matching");

const WEB_URL = "https://soundcloud.com";
const API_URL = "https://api-v2.soundcloud.com";
const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/150 Safari/537.36";

class SoundCloudProvider {
  constructor() {
    this.id = "soundCloud";
    this.name = "SoundCloud";
    this.capabilities = Object.freeze({ catalog: false, search: true, progressive: true, hls: false, drm: false });
    this.credentialsPromise = null;
  }

  async credentials() {
    if (!this.credentialsPromise) this.credentialsPromise = this.discoverCredentials();
    try {
      return await this.credentialsPromise;
    } catch (error) {
      this.credentialsPromise = null;
      throw error;
    }
  }

  async discoverCredentials() {
    const homepage = await fetch(WEB_URL, { headers: { "User-Agent": USER_AGENT } });
    if (!homepage.ok) throw new Error(`SoundCloud homepage HTTP ${homepage.status}`);
    const html = await homepage.text();
    const scripts = [...html.matchAll(/https:\/\/[a-z0-9-]+\.sndcdn\.com\/[^"'<>!]+\.js/gi)].map((match) => match[0]).reverse();
    for (const scriptUrl of scripts.slice(0, 12)) {
      const response = await fetch(scriptUrl, { headers: { "User-Agent": USER_AGENT } });
      if (!response.ok) continue;
      const source = await response.text();
      const clientId = /client_?id["']?\s*[:=]\s*["']([A-Za-z0-9]{20,})["']/i.exec(source)?.[1];
      const appVersion = /app_?version["']?\s*[:=]\s*["']([0-9]{8,})["']/i.exec(source)?.[1];
      if (clientId) return { clientId, appVersion };
    }
    throw new Error("SoundCloud client id was not found");
  }

  async search(query, options = {}) {
    if (!String(query || "").trim()) return [];
    const { clientId, appVersion } = await this.credentials();
    const url = new URL(`${API_URL}/search/tracks`);
    url.searchParams.set("q", query.trim());
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("limit", String(options.limit || 20));
    if (appVersion) url.searchParams.set("app_version", appVersion);
    const response = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
    if (!response.ok) throw new Error(`SoundCloud search HTTP ${response.status}`);
    const payload = await response.json();
    return (payload.collection || []).map((item) => ({
      id: String(item.id),
      source: this.id,
      type: "song",
      title: item.title || "",
      artist: item.user?.username || "",
      artists: [{ id: item.user?.id ? String(item.user.id) : null, name: item.user?.username || "" }],
      durationSeconds: item.duration ? item.duration / 1000 : null,
      thumbnailUrl: item.artwork_url?.replace("-large", "-t500x500") || item.user?.avatar_url || null,
      permalinkUrl: item.permalink_url || null,
      trackAuthorization: item.track_authorization || null,
      transcodings: item.media?.transcodings || [],
    }));
  }

  async health() {
    try { await this.credentials(); return { ok: true }; }
    catch (error) { return { ok: false, error: error.message }; }
  }

  async resolve(track) {
    const candidates = track.source === this.id && track.transcodings?.length
      ? [track]
      : await this.search(`${track.title || ""} ${track.artist || ""}`, { limit: 20 });
    const matched = track.source === this.id ? candidates[0] : bestMatch(track, candidates);
    if (!matched) throw new Error(`SoundCloud match not found for ${track.title || track.id}`);
    const progressive = (matched.transcodings || [])
      .filter((item) => item.format?.protocol === "progressive")
      .sort((a, b) => Number(/hq/i.test(b.preset)) - Number(/hq/i.test(a.preset)))[0];
    if (!progressive?.url) throw new Error("SoundCloud progressive stream is unavailable");
    const { clientId } = await this.credentials();
    const url = new URL(progressive.url);
    url.searchParams.set("client_id", clientId);
    if (matched.trackAuthorization) url.searchParams.set("track_authorization", matched.trackAuthorization);
    const response = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
    if (!response.ok) throw new Error(`SoundCloud stream HTTP ${response.status}`);
    const payload = await response.json();
    if (!payload.url) throw new Error("SoundCloud returned an empty stream URL");
    return {
      url: payload.url,
      cacheKey: `soundCloud:${matched.id}:${progressive.preset || "progressive"}`,
      mimeType: progressive.format?.mime_type || "audio/mpeg",
      bitrate: /opus/i.test(progressive.preset || "") ? 64000 : 128000,
      contentLength: null,
      expiresAt: Date.now() + 4 * 60 * 1000,
      headers: { "User-Agent": USER_AGENT },
      progressive: true,
      drm: false,
      metadata: matched,
    };
  }
}

module.exports = SoundCloudProvider;
