"use strict";

const crypto = require("node:crypto");
const { json } = require("../http");
const API = "https://ws.audioscrobbler.com/2.0/";

class LastFmClient {
  constructor({ getCredential }) { this.getCredential = getCredential; }
  credentials() { const apiKey = this.getCredential("lastFmApiKey"); const secret = this.getCredential("lastFmSecret"); const session = this.getCredential("lastFmSession"); if (!apiKey || !secret) throw new Error("Last.fm API key and secret are not configured"); return { apiKey, secret, session }; }
  signature(params, secret) { return crypto.createHash("md5").update(Object.keys(params).sort().map((key) => `${key}${params[key]}`).join("") + secret).digest("hex"); }
  async call(method, values, needsSession = true) { const { apiKey, secret, session } = this.credentials(); if (needsSession && !session) throw new Error("Last.fm session is not configured"); const params = { method, api_key: apiKey, ...values, ...(needsSession ? { sk: session } : {}) }; params.api_sig = this.signature(params, secret); const body = new URLSearchParams({ ...params, format: "json" }); return json(API, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body }); }
  mobileSession(username, password) { return this.call("auth.getMobileSession", { username, password }, false); }
  nowPlaying(track) { return this.call("track.updateNowPlaying", { artist: track.artist || "", track: track.title || "", album: track.album?.title || track.album || "", duration: String(Math.round(track.durationSeconds || 0)) }); }
  scrobble(track, startedAt) { return this.call("track.scrobble", { artist: track.artist || "", track: track.title || "", album: track.album?.title || track.album || "", timestamp: String(Math.floor(startedAt / 1000)), duration: String(Math.round(track.durationSeconds || 0)) }); }
  love(track, loved = true) { return this.call(loved ? "track.love" : "track.unlove", { artist: track.artist || "", track: track.title || "" }); }
}

module.exports = LastFmClient;
