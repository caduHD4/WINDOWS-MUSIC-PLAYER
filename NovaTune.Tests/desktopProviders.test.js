"use strict";

const MetroFuseService = require("../main/metrofuse/service");
const DeezerProvider = require("../main/metrofuse/providers/deezerProvider");

describe("desktop provider integration", () => {
  test("registers every Android audio provider that applies to desktop", () => {
    const ids = new MetroFuseService().registry.capabilities().map((item) => item.id);
    expect(ids).toEqual(["youtubeMusic", "soundCloud", "deezer", "tidal", "qobuz", "appleMusic", "amazonMusic", "instagram"]);
  });

  test("Deezer resolution preserves encrypted stream metadata for the shared decrypting cache", async () => {
    const previous = global.fetch;
    global.fetch = jest.fn(async (url) => {
      if (String(url).includes("api.deezer.com")) return new Response(JSON.stringify({ data: [{ id: 42, title: "Song", duration: 200, artist: { id: 1, name: "Artist" }, album: { id: 2, title: "Album" } }] }), { status: 200 });
      return new Response(JSON.stringify({ data: [{ media: [{ format: "MP3_320", filesize: 1000, cipher: { type: "BF_CBC_STRIPE" }, sources: [{ url: "https://cdn.example/audio" }] }] }] }), { status: 200 });
    });
    try {
      const result = await new DeezerProvider().resolve({ id: "yt", title: "Song", artist: "Artist" }, { quality: "high" });
      expect(result.transform).toEqual({ type: "deezer-bf-cbc-stripe", trackId: "42" });
      expect(result.cacheKey).toBe("deezer:42:MP3_320");
    } finally { global.fetch = previous; }
  });
});
