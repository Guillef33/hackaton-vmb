export function normalizedSpeech(text) {
  return text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

export function extractWake(text) {
  const normalized = normalizedSpeech(text);
  // El TCL de la demo transcribe la marca como "Okay Sax".
  const match = /(?:^|\s)(?:okay|okey|okei|ok|o k)\s*(?:trazax|trazacs|trazaks|trazas|trasax|sax|traza(?:\s+(?:equis|ex|x))?)\b\s*/.exec(normalized);
  return match ? { detected: true, command: normalized.slice(match.index + match[0].length).trim() } : { detected: false, command: normalized };
}

export function acceptsSpeech(text, followupUntil, now = Date.now()) {
  return extractWake(text).detected || now < followupUntil;
}
