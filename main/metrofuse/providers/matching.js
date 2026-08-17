"use strict";

function normalize(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(feat|ft|featuring)\b.*$/i, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function similarity(left, right) {
  const a = new Set(normalize(left).split(" ").filter(Boolean));
  const b = new Set(normalize(right).split(" ").filter(Boolean));
  if (!a.size || !b.size) return 0;
  const intersection = [...a].filter((value) => b.has(value)).length;
  return (2 * intersection) / (a.size + b.size);
}

function scoreCandidate(track, candidate) {
  const titleScore = similarity(track.title, candidate.title);
  const artistScore = similarity(track.artist || track.artists?.map((item) => item.name).join(" "), candidate.artist);
  let durationScore = 0.5;
  const wantedDuration = Number(track.durationSeconds || track.duration);
  const candidateDuration = Number(candidate.durationSeconds || candidate.duration);
  if (wantedDuration && candidateDuration) {
    const delta = Math.abs(wantedDuration - candidateDuration);
    durationScore = delta <= 2 ? 1 : delta <= 6 ? 0.65 : delta <= 15 ? 0.2 : 0;
  }
  return titleScore * 0.58 + artistScore * 0.32 + durationScore * 0.1;
}

function bestMatch(track, candidates, threshold = 0.68) {
  const ranked = candidates.map((candidate) => ({ candidate, score: scoreCandidate(track, candidate) }))
    .sort((a, b) => b.score - a.score);
  return ranked[0]?.score >= threshold ? ranked[0].candidate : null;
}

module.exports = { normalize, similarity, scoreCandidate, bestMatch };
