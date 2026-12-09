"""Resolución de productos dichos por voz → SKU.

Acepta: SKU completo ("DEMO-IND-AP-007"), código corto ("AP 7", "a p siete"),
nombre + variante ("válvula de tapón 7", "brida número doce"), sinónimos de
depósito ("aceite" → lubricante) y errores de transcripción leves ("balbula").
"""
from __future__ import annotations

import difflib
import re
import unicodedata
from dataclasses import dataclass, field

from .adapter import Product

# Sinónimos de planta → familia. Ampliá libremente: es el "vocabulario" del depósito.
SYNONYMS: dict[str, str] = {
    "valvula": "AP", "tapon": "AP", "alta presion": "AP",
    "bomba": "BO", "bombas": "BO",
    "brida": "BR",
    "acople": "CF", "acoplamiento": "CF", "racor": "CF",
    "herramienta": "HE", "llave": "HE",
    "instrumento": "IC", "manometro": "IC", "sensor": "IC", "transmisor": "IC",
    "eslinga": "IZ", "grillete": "IZ", "izaje": "IZ",
    "linea de flujo": "LF", "accesorio": "LF",
    "lubricante": "LU", "aceite": "LU", "grasa": "LU", "envase": "LU",
    "kit": "MA", "contencion": "MA", "derrame": "MA", "antiderrame": "MA",
    "repuesto": "RP",
}

STOPWORDS = {"de", "del", "la", "el", "los", "las", "y", "un", "una", "unos", "unas",
             "variante", "numero", "nro", "modelo", "tipo", "codigo", "sku", "por", "favor",
             "industrial", "simulacion"}

_UNITS = {"cero": 0, "un": 1, "uno": 1, "una": 1, "dos": 2, "tres": 3, "cuatro": 4,
          "cinco": 5, "seis": 6, "siete": 7, "ocho": 8, "nueve": 9, "diez": 10,
          "once": 11, "doce": 12, "trece": 13, "catorce": 14, "quince": 15,
          "dieciseis": 16, "diecisiete": 17, "dieciocho": 18, "diecinueve": 19,
          "veinte": 20, "veintiuno": 21, "veintiun": 21, "veintidos": 22, "veintitres": 23,
          "veinticuatro": 24, "veinticinco": 25, "veintiseis": 26, "veintisiete": 27,
          "veintiocho": 28, "veintinueve": 29}
_TENS = {"treinta": 30, "cuarenta": 40, "cincuenta": 50, "sesenta": 60,
         "setenta": 70, "ochenta": 80, "noventa": 90, "cien": 100}


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFKD", text.lower())
    text = "".join(c for c in text if not unicodedata.combining(c))
    text = re.sub(r"[^a-z0-9]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def _stem(tok: str) -> str:
    return tok[:-1] if len(tok) > 3 and tok.endswith("s") else tok


def words_to_numbers(text: str) -> str:
    """'brida doce' → 'brida 12'; 'treinta y dos' → '32'. Trabaja sobre texto normalizado."""
    toks, out, i = text.split(), [], 0
    while i < len(toks):
        t = toks[i]
        if t in _TENS:
            val = _TENS[t]
            if i + 2 < len(toks) and toks[i + 1] == "y" and toks[i + 2] in _UNITS:
                val += _UNITS[toks[i + 2]]
                i += 2
            out.append(str(val))
        elif t in _UNITS and t not in {"un", "una"}:   # "una brida" no es la variante 1
            out.append(str(_UNITS[t]))
        else:
            out.append(t)
        i += 1
    return " ".join(out)


def parse_int(text: str | int | None) -> int | None:
    """Extrae un entero de '101', 'pedido 101', 'ciento uno' (aprox.)."""
    if text is None:
        return None
    if isinstance(text, int):
        return text
    m = re.search(r"\d+", words_to_numbers(normalize(str(text))))
    return int(m.group()) if m else None


@dataclass
class Resolution:
    status: str                     # ok | ambiguous | not_found
    heard: str
    product: Product | None = None
    candidates: list[Product] = field(default_factory=list)
    family_name: str | None = None


class ProductResolver:
    def __init__(self, products: dict[str, Product]):
        self.products = products
        self.by_family: dict[str, list[Product]] = {}
        for p in products.values():
            self.by_family.setdefault(p.family_id, []).append(p)
        # Vocabulario por familia: sinónimos + palabras del nombre de familia y del producto.
        self.vocab: dict[str, set[str]] = {f: set() for f in self.by_family}
        for word, fam in SYNONYMS.items():
            if fam in self.vocab:
                self.vocab[fam].add(word)
        for fam, items in self.by_family.items():
            for text in {items[0].family_name, items[0].base_name}:
                for tok in normalize(text).split():
                    if tok not in STOPWORDS and len(tok) > 2:
                        self.vocab[fam].add(_stem(tok))
        self._all_words = sorted({w for ws in self.vocab.values() for w in ws if " " not in w})
        self._codes = {f.lower() for f in self.by_family}

    # --- API -------------------------------------------------------------
    def resolve(self, heard: str, within: list[Product] | None = None,
                available: dict[str, int] | None = None) -> Resolution:
        """`within`: limitar la búsqueda (p.ej. a las líneas de un pedido)."""
        text = words_to_numbers(normalize(heard))
        pool = within if within is not None else list(self.products.values())

        sku = self._match_sku(text, pool)
        if sku:
            return Resolution("ok", heard, product=sku)

        families = self._match_families(text, {p.family_id for p in pool})
        if not families:
            return Resolution("not_found", heard)

        numbers = [int(n) for n in re.findall(r"\b\d{1,3}\b", text)]
        fam_items = [p for p in pool if p.family_id in families]
        if numbers:
            hits = [p for p in fam_items if p.variant == numbers[-1]]
            if len(hits) == 1:
                return Resolution("ok", heard, product=hits[0])
            if within is not None:          # dijo una variante que no está en este subconjunto
                return Resolution("not_found", heard)
        if len(fam_items) == 1:
            return Resolution("ok", heard, product=fam_items[0])

        stock = available or {}
        ranked = sorted(fam_items, key=lambda p: -stock.get(p.sku, p.on_hand))
        return Resolution("ambiguous", heard, candidates=ranked,
                          family_name=fam_items[0].base_name if len(families) == 1 else None)

    def family_names(self) -> list[str]:
        return sorted({items[0].base_name.lower() for items in self.by_family.values()})

    # --- internos --------------------------------------------------------
    def _match_sku(self, text: str, pool: list[Product]) -> Product | None:
        compact = re.sub(r"\b([a-z]) (?=[a-z]\b)", r"\1", text)      # "a p 7" → "ap 7"
        for p in pool:
            if normalize(p.sku) in text:
                return p
        m = re.search(r"\b([a-z]{2}) ?0*(\d{1,3})\b", compact)
        if m and m.group(1) in self._codes:
            fam, var = m.group(1).upper(), int(m.group(2))
            for p in pool:
                if p.family_id == fam and p.variant == var:
                    return p
        return None

    def _match_families(self, text: str, allowed: set[str]) -> list[str]:
        tokens = [_stem(t) for t in text.split() if t not in STOPWORDS and not t.isdigit()]
        joined = " ".join(tokens)
        scores: dict[str, float] = {}
        for fam in allowed:
            score = 0.0
            for word in self.vocab.get(fam, ()):
                if " " in word:
                    score += 2 if word in joined else 0
                elif word in tokens:
                    score += 1
            for tok in tokens:                                         # tolerancia a typos
                if len(tok) > 4 and tok not in self._all_words:
                    close = difflib.get_close_matches(tok, self._all_words, n=1, cutoff=0.8)
                    if close and close[0] in self.vocab.get(fam, ()):
                        score += 0.8
            if score:
                scores[fam] = score
        if not scores:
            return []
        best = max(scores.values())
        return [f for f, s in scores.items() if s == best]
