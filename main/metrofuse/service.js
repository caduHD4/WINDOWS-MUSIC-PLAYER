"use strict";

const ProviderRegistry = require("./providers/providerRegistry");
const { YouTubeMusicProvider } = require("./providers/youtubeMusicProvider");
const SoundCloudProvider = require("./providers/soundCloudProvider");
const DeezerProvider = require("./providers/deezerProvider");
const TidalProvider = require("./providers/tidalProvider");
const QobuzProvider = require("./providers/qobuzProvider");
const AppleMusicProvider = require("./providers/appleMusicProvider");
const AmazonMusicProvider = require("./providers/amazonMusicProvider");
const InstagramProvider = require("./providers/instagramProvider");

class MetroFuseService {
  constructor(options = {}) {
    const shared = { getSettings: options.getSettings || (() => ({})), getCredential: options.getCredential || (() => "") };
    this.registry = new ProviderRegistry();
    this.registry.register(new YouTubeMusicProvider(options.youtubeMusic));
    this.registry.register(new SoundCloudProvider(options.soundCloud));
    this.registry.register(new DeezerProvider(shared));
    this.registry.register(new TidalProvider(shared));
    this.registry.register(new QobuzProvider(shared));
    this.registry.register(new AppleMusicProvider(shared));
    this.registry.register(new AmazonMusicProvider(shared));
    this.registry.register(new InstagramProvider(shared));
  }

  home(source = "youtubeMusic") {
    const provider = this.registry.get(source);
    if (!provider?.capabilities?.catalog || typeof provider.home !== "function") {
      throw new Error(`Catalog source is not available: ${source}`);
    }
    return provider.home();
  }

  search(source, query, options) {
    const provider = this.registry.get(source);
    if (!provider) throw new Error(`Unknown provider: ${source}`);
    return provider.search(query, options);
  }

  resolve(track, options) {
    return this.registry.resolve(track, options);
  }
}

module.exports = MetroFuseService;
