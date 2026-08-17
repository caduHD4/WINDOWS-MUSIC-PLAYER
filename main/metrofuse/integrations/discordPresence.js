"use strict";

const DiscordRPC = require("discord-rpc");

class DiscordPresence {
  constructor() { this.client = null; this.clientId = null; this.ready = false; this.pending = null; }
  async configure(settings) {
    const enabled = settings.discordPresence === true; const clientId = String(settings.discordClientId || "").trim();
    if (!enabled || !/^\d{17,20}$/.test(clientId)) { this.destroy(); return { connected: false, reason: enabled ? "Configure a valid Discord application ID" : "disabled" }; }
    if (this.client && this.clientId === clientId) return { connected: this.ready };
    this.destroy(); this.clientId = clientId; DiscordRPC.register(clientId); this.client = new DiscordRPC.Client({ transport: "ipc" });
    this.client.on("ready", () => { this.ready = true; if (this.pending) void this.set(this.pending, settings); });
    this.client.on("disconnected", () => { this.ready = false; });
    try { await this.client.login({ clientId }); return { connected: this.ready }; }
    catch (error) { this.destroy(); return { connected: false, reason: error.message }; }
  }
  async set(state, settings) {
    this.pending = state; await this.configure(settings); if (!this.ready || !this.client || !state?.track) return;
    const track = state.track; const activity = { details: track.title || "Unknown track", state: track.artist || "Unknown artist", instance: false };
    if (settings.discordShowProvider && track._streamInfo?.provider) activity.largeImageText = `Source: ${track._streamInfo.provider}`;
    if (state.playing) { const elapsed = Math.max(0, Number(state.position) || 0); activity.startTimestamp = Date.now() - elapsed * 1000; if (Number(state.duration) > elapsed) activity.endTimestamp = Date.now() + (Number(state.duration) - elapsed) * 1000; }
    try { await this.client.setActivity(activity); } catch (_) {}
  }
  async clear() { this.pending = null; try { if (this.ready) await this.client.clearActivity(); } catch (_) {} }
  destroy() { try { this.client?.destroy(); } catch (_) {} this.client = null; this.clientId = null; this.ready = false; }
}

module.exports = DiscordPresence;
