const {
  DESKTOP_SETTINGS,
  FLAT_SCHEMA,
  defaultsFromSchema,
  normalizeSetting,
} = require("../main/metrofuse/settingsSchema");

describe("MetroFuse+ desktop settings", () => {
  test("every setting key is unique across categories", () => {
    const keys = Object.values(DESKTOP_SETTINGS).flatMap((entries) => Object.keys(entries));
    expect(new Set(keys).size).toBe(keys.length);
    expect(Object.keys(FLAT_SCHEMA)).toHaveLength(keys.length);
  });

  test("uses YouTube Music and three-track preload by default", () => {
    const defaults = defaultsFromSchema();
    expect(defaults.homeFeedSource).toBe("youtubeMusic");
    expect(defaults.nextTrackPreloadCount).toBe(3);
    expect(defaults.contentCountry).toBe("BR");
  });

  test("clamps and rounds preload count", () => {
    expect(normalizeSetting("nextTrackPreloadCount", -2)).toBe(0);
    expect(normalizeSetting("nextTrackPreloadCount", 4.7)).toBe(5);
    expect(normalizeSetting("nextTrackPreloadCount", 99)).toBe(10);
  });

  test("rejects invalid enum and type values", () => {
    expect(() => normalizeSetting("audioQuality", "ultra-imaginary")).toThrow();
    expect(() => normalizeSetting("cacheEnabled", "yes")).toThrow();
  });

  test("sanitizes persisted provider overrides", () => {
    expect(normalizeSetting("providerMatchOverrides", {
      "youtubeMusic:track": "soundCloud",
      invalid: 42,
    })).toEqual({ "youtubeMusic:track": "soundCloud" });
  });
});
