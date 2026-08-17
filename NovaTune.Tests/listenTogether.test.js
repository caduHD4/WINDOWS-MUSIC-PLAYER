"use strict";

const { _codec } = require("../main/metrofuse/integrations/listenTogether");

test("Listen Together envelope and TrackInfo use the Android protobuf field layout", () => {
  const track = { id: "abc", title: "Song", artist: "Artist", album: "Album", duration: 123000, thumbnail: "https://image" };
  const encodedTrack = _codec.trackPayload(track);
  expect(_codec.decodeTrack(encodedTrack)).toEqual(track);
  const encoded = _codec.envelope("change_track", encodedTrack);
  const decoded = _codec.decodeEnvelope(encoded);
  expect(decoded.type).toBe("change_track");
  expect(_codec.decodeTrack(decoded.payload)).toEqual(track);
});
