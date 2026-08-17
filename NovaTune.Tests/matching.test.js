const { normalize, bestMatch } = require("../main/metrofuse/providers/matching");

test("normalizes accents and featured-artist suffixes", () => {
  expect(normalize("Canção (feat. Alguém)" )).toBe("cancao");
});

test("selects the same title, artist and duration instead of a remix", () => {
  const wanted = { title: "Instant Crush", artist: "Daft Punk", durationSeconds: 338 };
  const result = bestMatch(wanted, [
    { id: "remix", title: "Instant Crush Remix", artist: "Someone", durationSeconds: 220 },
    { id: "correct", title: "Instant Crush", artist: "Daft Punk", durationSeconds: 338 },
  ]);
  expect(result.id).toBe("correct");
});
