"use strict";

const AUDIO_PROVIDERS = [
  "youtubeMusic",
  "soundCloud",
  "deezer",
  "tidal",
  "qobuz",
  "amazonMusic",
  "appleMusic",
  "instagram",
];

const DESKTOP_SETTINGS = Object.freeze({
  general: {
    language: { type: "enum", default: "system", values: ["system", "pt-BR", "en-US"] },
    startDestination: { type: "enum", default: "home", values: ["home", "library"] },
    closeBehavior: { type: "enum", default: "quit", values: ["quit", "tray"] },
    checkForUpdates: { type: "boolean", default: true },
    discordPresence: { type: "boolean", default: false },
  },
  content: {
    homeFeedSource: {
      type: "enum",
      default: "youtubeMusic",
      values: ["youtubeMusic", "tidal", "spotify", "soundCloud", "deezer", "offline"],
    },
    searchSource: { type: "enum", default: "online", values: ["online", "local"] },
    contentCountry: { type: "string", default: "BR" },
    contentLanguage: { type: "string", default: "pt" },
    useLoginForBrowse: { type: "boolean", default: true },
    pauseSearchHistory: { type: "boolean", default: false },
    pauseListenHistory: { type: "boolean", default: false },
    ytmSync: { type: "boolean", default: true },
    autoplay: { type: "boolean", default: true },
    autoLoadMore: { type: "boolean", default: true },
    disableLoadMoreWhenRepeatAll: { type: "boolean", default: true },
    similarContent: { type: "boolean", default: true },
  },
  playback: {
    audioQuality: { type: "enum", default: "auto", values: ["auto", "low", "high", "lossless"] },
    crossfadeEnabled: { type: "boolean", default: false },
    crossfadeDuration: { type: "number", default: 5, min: 0, max: 15 },
    crossfadeGapless: { type: "boolean", default: true },
    nextTrackPreloadCount: { type: "number", default: 3, min: 0, max: 10, integer: true },
    metroMixEnabled: { type: "boolean", default: false },
    metroMixPreset: { type: "enum", default: "balanced", values: ["smooth", "balanced", "energetic"] },
    persistentQueue: { type: "boolean", default: true },
    skipSilence: { type: "boolean", default: false },
    skipSilenceInstant: { type: "boolean", default: false },
    audioNormalization: { type: "boolean", default: false },
    loudnessLevel: { type: "enum", default: "normal", values: ["quiet", "normal", "loud"] },
    varispeed: { type: "boolean", default: false },
    playbackSpeed: { type: "number", default: 1, min: 0.25, max: 4 },
    seekExtraSeconds: { type: "number", default: 0, min: 0, max: 30, integer: true },
    autoSkipNextOnError: { type: "boolean", default: true },
    stopOnProviderError: { type: "boolean", default: false },
    preventDuplicateTracksInQueue: { type: "boolean", default: false },
    persistentShuffleAcrossQueues: { type: "boolean", default: false },
    rememberShuffleAndRepeat: { type: "boolean", default: true },
    shufflePlaylistFirst: { type: "boolean", default: false },
    pauseOnMute: { type: "boolean", default: false },
    keepScreenOn: { type: "boolean", default: false },
    historyDurationSeconds: { type: "number", default: 30, min: 0, max: 600, integer: true },
  },
  cache: {
    cacheEnabled: { type: "boolean", default: true },
    maxSongCacheMb: { type: "number", default: 1024, min: 64, max: 102400, integer: true },
    maxImageCacheMb: { type: "number", default: 256, min: 16, max: 10240, integer: true },
    preserveOnQualityChange: { type: "boolean", default: true },
    preferCachedAudio: { type: "boolean", default: true },
    autoDownloadOnLike: { type: "boolean", default: false },
  },
  lyrics: {
    lyricsEnabled: { type: "boolean", default: true },
    preferredProvider: {
      type: "enum",
      default: "lrclib",
      values: ["lrclib", "betterLyrics", "youtubeSubtitles", "kugou", "spotify"],
    },
    lyricsProviderOrder: {
      type: "array",
      default: ["lrclib", "betterLyrics", "youtubeSubtitles", "kugou", "spotify"],
    },
    romanizationEnabled: { type: "boolean", default: false },
    romanizationAsMain: { type: "boolean", default: false },
    translationEnabled: { type: "boolean", default: false },
    translationLanguage: { type: "string", default: "pt-BR" },
    smoothScrolling: { type: "boolean", default: true },
  },
  appearance: {
    theme: { type: "enum", default: "dark", values: ["system", "light", "dark"] },
    pureBlack: { type: "boolean", default: false },
    dynamicAccentColor: { type: "boolean", default: true },
    accentColor: { type: "color", default: "#1DB954" },
    font: { type: "enum", default: "outfit", values: ["outfit", "figtree"] },
    playerBackground: { type: "enum", default: "blur", values: ["solid", "gradient", "blur", "galaxy"] },
    showVisualizer: { type: "boolean", default: false },
    visualizerStyle: { type: "enum", default: "bars", values: ["bars", "wave", "circle"] },
    expandedSidebar: { type: "boolean", default: false },
  },
  integrations: {
    audioProviderOrder: { type: "array", default: AUDIO_PROVIDERS.slice() },
    providerMatchOverrides: { type: "object", default: {}, hidden: true },
    lastFmEnabled: { type: "boolean", default: false },
    lastFmUsername: { type: "string", default: "" },
    lastFmScrobblePercent: { type: "number", default: 50, min: 10, max: 100, integer: true },
    listenTogetherEnabled: { type: "boolean", default: false },
    listenTogetherServer: { type: "string", default: "wss://metroserverx.meowery.eu/ws" },
    listenTogetherUsername: { type: "string", default: "Desktop user" },
    spotifyCanvasEnabled: { type: "boolean", default: false },
    deezerAudioQuality: { type: "enum", default: "MP3_320", values: ["MP3_128", "MP3_320", "FLAC"] },
    deezerResolverUrl: { type: "string", default: "https://yesitworkssomehow-funny-deeza-api-and-yeah.hf.space/get_url" },
    deezerFastMode: { type: "boolean", default: false },
    tidalResolverEndpoints: { type: "string", default: "" },
    qobuzCustomInstances: { type: "string", default: "" },
    qobuzCountry: { type: "string", default: "US" },
    qobuzQualityCode: { type: "enum", default: "27", values: ["5", "6", "7", "27"] },
    appleAudioQuality: { type: "enum", default: "aac", values: ["aac-web", "aac", "ac3", "atmos"] },
    amazonAudioQuality: { type: "enum", default: "HI_RES", values: ["HI_RES", "ATMOS"] },
    amazonSearchApiUrl: { type: "string", default: "https://na.web.skill.music.a2z.com/api/showSearch" },
    amazonResolveApiUrl: { type: "string", default: "https://t2tunes.site/api/amazon-music/media-from-asin" },
    discordClientId: { type: "string", default: "" },
    discordShowProvider: { type: "boolean", default: true },
    discordShowPlaybackDetails: { type: "boolean", default: true },
    lastFmUseNowPlaying: { type: "boolean", default: true },
    lastFmSendLikes: { type: "boolean", default: false },
  },
  privacy: {
    sendPlaybackTracking: { type: "boolean", default: true },
    storeLocalHistory: { type: "boolean", default: true },
    redactSecretsFromLogs: { type: "boolean", default: true, locked: true },
  },
  experiments: {
    fastProviderMatchSearch: { type: "boolean", default: true },
    providerPlaybackTimeoutSeconds: { type: "number", default: 12, min: 3, max: 60, integer: true },
    accurateSoundCloudMatch: { type: "boolean", default: true },
    deezerFallbackResolver: { type: "boolean", default: true },
    preserveSongCacheOnQualityChange: { type: "boolean", default: true },
    youtubeMusicHistorySync: { type: "boolean", default: false },
    youtubeMusicProgressiveHistorySync: { type: "boolean", default: false },
  },
});

function flattenSchema(schema = DESKTOP_SETTINGS) {
  const result = {};
  for (const [category, entries] of Object.entries(schema)) {
    for (const [key, definition] of Object.entries(entries)) {
      result[key] = { ...definition, category };
    }
  }
  return result;
}

const FLAT_SCHEMA = Object.freeze(flattenSchema());

function defaultsFromSchema() {
  return Object.fromEntries(
    Object.entries(FLAT_SCHEMA).map(([key, definition]) => [key, structuredClone(definition.default)]),
  );
}

function normalizeSetting(key, value) {
  const definition = FLAT_SCHEMA[key];
  if (!definition) throw new Error(`Unknown MetroFuse+ setting: ${key}`);
  if (definition.locked) return structuredClone(definition.default);

  switch (definition.type) {
    case "boolean":
      if (typeof value !== "boolean") throw new TypeError(`${key} must be boolean`);
      return value;
    case "number": {
      if (typeof value !== "number" || !Number.isFinite(value)) throw new TypeError(`${key} must be finite`);
      let normalized = Math.min(definition.max ?? value, Math.max(definition.min ?? value, value));
      if (definition.integer) normalized = Math.round(normalized);
      return normalized;
    }
    case "enum":
      if (!definition.values.includes(value)) throw new RangeError(`${key} has an unsupported value`);
      return value;
    case "array":
      if (!Array.isArray(value)) throw new TypeError(`${key} must be an array`);
      return [...new Set(value.filter((item) => typeof item === "string"))];
    case "object":
      if (!value || typeof value !== "object" || Array.isArray(value)) throw new TypeError(`${key} must be an object`);
      return Object.fromEntries(Object.entries(value)
        .filter(([entryKey, entryValue]) => typeof entryKey === "string" && typeof entryValue === "string")
        .slice(0, 5000));
    case "color":
      if (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value)) throw new TypeError(`${key} must be #RRGGBB`);
      return value.toUpperCase();
    case "string":
      if (typeof value !== "string") throw new TypeError(`${key} must be a string`);
      return value.trim();
    default:
      throw new Error(`Unsupported setting type: ${definition.type}`);
  }
}

module.exports = {
  AUDIO_PROVIDERS,
  DESKTOP_SETTINGS,
  FLAT_SCHEMA,
  defaultsFromSchema,
  normalizeSetting,
};
