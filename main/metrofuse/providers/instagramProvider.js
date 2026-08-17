"use strict";

const crypto = require("node:crypto");
const { json, USER_AGENT } = require("../http");
const { bestMatch } = require("./matching");

const API = "https://i.instagram.com/api/v1";
const URL_KEYS = ["audio_file_url", "audioFileUrl", "audioFileURLString", "audio_file_fast_start_url", "progressive_download_url", "progressiveDownloadURLString", "fast_start_progressive_download_url", "reactive_audio_download_url"];
function cookies(value) { return Object.fromEntries(String(value || "").split(";").map((part) => part.trim().split(/=(.*)/s)).filter(([key, val]) => key && val)); }
function walk(value, result = []) { if (!value || typeof value !== "object") return result; if (URL_KEYS.some((key) => typeof value[key] === "string")) result.push(value); for (const child of Object.values(value)) walk(child, result); return result; }
function field(obj, keys) { for (const key of keys) if (typeof obj?.[key] === "string" && obj[key]) return obj[key]; return ""; }

class InstagramProvider {
  constructor({ getCredential = () => "" } = {}) { this.id = "instagram"; this.name = "Instagram"; this.getCredential = getCredential; this.capabilities = Object.freeze({ catalog: false, search: true, progressive: true, authenticated: true, drm: false }); }
  auth() { const cookie = this.getCredential("instagramCookie"); const parsed = cookies(cookie); if (!parsed.sessionid || !parsed.ds_user_id) throw new Error("Instagram requires a saved cookie with sessionid and ds_user_id"); return { cookie, parsed, uuid: crypto.randomUUID() }; }
  headers(auth) { return { Cookie: auth.cookie, "X-CSRFToken": auth.parsed.csrftoken || "", "X-IG-App-ID": "567067343352427", "X-IG-Device-ID": auth.uuid, "IG-U-DS-USER-ID": auth.parsed.ds_user_id, "User-Agent": "Instagram 372.0.0.0.0 Android", Referer: "https://www.instagram.com/" }; }
  async search(query, options = {}) {
    if (!String(query || "").trim()) return []; const auth = this.auth(); const url = new URL(`${API}/music/audio_global_search/`); url.searchParams.set("query", query.trim()); url.searchParams.set("browse_session_id", auth.uuid); url.searchParams.set("count", String(options.limit || 8));
    const payload = await json(url, { headers: this.headers(auth) });
    return walk(payload).map((item, index) => { const title = field(item, ["title", "display_title", "displayTitle", "name"]); const artist = field(item, ["display_artist", "subtitle", "artist_name", "artistName"]); return { id: String(item.id || item.pk || item.audio_asset_id || index), source: this.id, type: "song", title, artist, artists: [{ name: artist }], durationSeconds: Number(item.duration || item.duration_in_ms / 1000) || null, instagramPayload: item }; }).filter((item) => item.title);
  }
  async health() { try { this.auth(); return { ok: true }; } catch (error) { return { ok: false, error: error.message }; } }
  async resolve(track) {
    const auth = this.auth(); const candidates = track.source === this.id && track.instagramPayload ? [track] : await this.search(`${track.title || ""} ${track.artist || ""}`); const matched = track.source === this.id ? candidates[0] : bestMatch(track, candidates, 0.62); if (!matched) throw new Error(`Instagram match not found for ${track.title || track.id}`);
    const item = matched.instagramPayload || {}; const streamUrl = field(item, URL_KEYS); if (!streamUrl) throw new Error("Instagram matched the track but exposed no progressive audio URL");
    return { url: streamUrl, cacheKey: `instagram:${matched.id}`, mimeType: field(item, ["mime_type", "mimeType"]) || "audio/mp4", bitrate: Number(item.bitrate) || 128000, contentLength: Number(item.content_length) || null, expiresAt: Date.now() + 20 * 60_000, headers: { Cookie: auth.cookie, Referer: "https://www.instagram.com/", "User-Agent": USER_AGENT }, progressive: true, drm: false, metadata: matched };
  }
}

module.exports = InstagramProvider;
