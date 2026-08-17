const { normalizeItem } = require("../main/metrofuse/providers/youtubeMusicProvider");

test("normalizes a YouTube Music song without retaining a stream URL", () => {
  const item = normalizeItem({
    id: "video-id",
    item_type: "song",
    title: { text: "Faixa" },
    artists: [{ name: "Artista", channel_id: "channel" }],
    album: { id: "album", name: "Álbum" },
    duration: { seconds: 123 },
    thumbnails: [{ url: "small", width: 50 }, { url: "large", width: 500 }],
  });
  expect(item).toMatchObject({ id: "video-id", source: "youtubeMusic", title: "Faixa", artist: "Artista", thumbnailUrl: "large" });
  expect(item).not.toHaveProperty("url");
});
