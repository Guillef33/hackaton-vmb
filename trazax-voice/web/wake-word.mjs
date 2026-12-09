export function normalizedSpeech(text) {
  return text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

export function extractWake(text) {
  const normalized = normalizedSpeech(text);
  // El TCL de la demo transcribe la marca como "Okay Sax".
  const match = /(?:^|\s)(?:okay|okey|okei|ok|o k)\s*(?:trazax|trazacs|trazaks|trazas|trasax|trasas|transex|traseks|sax|traza(?:\s+(?:equis|ex|x))?)\b\s*/.exec(normalized);
  // Si Chrome deforma la marca, conservar la intencion explicita del pedido.
  const intent = /^(?:okay|okey|okei|ok|o k)\b(?:\s+[a-z]+){0,4}?\s+(?=(?:requiero|necesito|solicito|preparame|armame)\b)/.exec(normalized);
  if (intent) return { detected: true, command: normalized.slice(intent[0].length) };
  return match ? { detected: true, command: normalized.slice(match.index + match[0].length).trim() } : { detected: false, command: normalized };
}

export function acceptsSpeech(text, followupUntil, now = Date.now()) {
  const normalized = normalizedSpeech(text);
  const directOrder = /^(?:requiero|necesito|solicito|preparame|armame)\s+(?:\d+|un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|veinte)\s+\S+/.test(normalized);
  return extractWake(text).detected || now < followupUntil || directOrder;
}

export function selectSpeech(alternatives, followupUntil, now = Date.now()) {
  return alternatives.find((text) => extractWake(text).detected) || alternatives.find((text) => acceptsSpeech(text, followupUntil, now)) || null;
}
