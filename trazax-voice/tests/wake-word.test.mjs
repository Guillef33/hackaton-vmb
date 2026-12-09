import test from "node:test";
import assert from "node:assert/strict";
import { extractWake, acceptsSpeech, selectSpeech } from "../web/wake-word.mjs";

test("accepts the presentation phrase and common Spanish transcriptions", () => {
  for (const text of ["OK TrazaX, requiero cuatro kits", "Okay traza equis requiero cuatro kits", "ok traza x requiero cuatro kits", "oktrazax requiero cuatro kits", "Okay Sax requiero cuatro kits", "OK trazaks requiero cuatro kits", "okay transex requiero cuatro kits", "Okay gracias okay trasas requiero cuatro kits"]) {
    assert.equal(extractWake(text).detected, true);
    assert.equal(extractWake(text).command, "requiero cuatro kits");
  }
});
test("does not submit unrelated conversation outside a turn", () => {
  assert.equal(acceptsSpeech("necesito hablar con mi compañero", 100, 101), false);
  assert.equal(acceptsSpeech("ok trabajamos mañana", 100, 101), false);
  assert.equal(acceptsSpeech("sí confirmo el pedido", 200, 101), true);
  assert.equal(acceptsSpeech("OK TrazaX, hay bridas tres", 100, 101), true);
});
test("wake word alone opens a turn without becoming a product", () => {
  assert.deepEqual(extractWake("OK TrazaX"), { detected: true, command: "" });
});
test("preserves a full order when recognition distorts or drops the brand", () => {
  assert.equal(extractWake("Okay trae esas requiero cuatro kits de contención doce").command, "requiero cuatro kits de contencion doce");
  assert.equal(acceptsSpeech("requiero cuatro kits de contención doce", 0, 100), true);
  assert.equal(acceptsSpeech("necesito hablar con mi compañero", 0, 100), false);
  assert.equal(selectSpeech(["Okay trabajo", "OK TrazaX requiero cuatro kits"], 0, 100), "OK TrazaX requiero cuatro kits");
  assert.equal(selectSpeech(["jajaja", "el tiempo hoy"], 0, 100), null);
});
