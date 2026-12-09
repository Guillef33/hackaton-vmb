"use strict";
import { extractWake, selectSpeech, normalizedSpeech } from "./wake-word.mjs";
const $ = (id) => document.getElementById(id);
const api = (path) => new URL(`./api/${path}`, window.location.href).toString();
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition, active = false, busy = false, speaking = false, lastResponse = null, restartTimer, voiceFailures = 0;
let speechStarted = false, lastUtterance;
let followupUntil = 0;
let networkFailures = 0, listenNotBefore = 0;
let pendingOrder = false;

function idleStatus() {
  status(Date.now() < followupUntil ? "Te escucho. Podés confirmar o corregir el pedido." : "En espera. Decí «OK TrazaX».", true);
}

function status(message, listening = false) {
  $("status").replaceChildren();
  const dot = document.createElement("span"); dot.className = "pulse";
  $("status").append(dot, document.createTextNode(message));
  $("status").classList.toggle("listening", listening);
}

function controls() {
  $("start").disabled = busy;
  $("start").textContent = active ? "OK TrazaX · activado" : "Activar manos libres";
  $("stop").disabled = !active && !speaking;
  $("confirm").disabled = busy || lastResponse?.siguiente_paso !== "pedir_confirmacion";
  $("picked").disabled = busy || !["confirmado", "en_picking"].includes(lastResponse?.estado);
  $("repeat").disabled = busy || !lastResponse;
}

function scheduleListen(delay = 500) {
  clearTimeout(restartTimer);
  if (active && !busy && !speaking && document.visibilityState !== "hidden") restartTimer = setTimeout(listen, Math.max(delay, listenNotBefore - Date.now()));
}

function listen() {
  if (!active || busy || speaking || !recognition || document.visibilityState === "hidden") return;
  if (Date.now() < listenNotBefore) { scheduleListen(0); return; }
  try { recognition.start(); idleStatus(); }
  catch (error) { if (error.name !== "InvalidStateError") { $("notice").textContent = "Tocá iniciar para retomar el micrófono."; active = false; controls(); } }
}

function say(message) {
  if (document.visibilityState === "hidden") return;
  if (!("speechSynthesis" in window)) { scheduleListen(); return; }
  clearTimeout(restartTimer);
  recognition?.abort();
  speaking = true; speechStarted = false; speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(message);
  lastUtterance = utterance;
  utterance.lang = "es-AR"; utterance.rate = 0.96;
  const voices = speechSynthesis.getVoices();
  const spanish = voices.find((v) => /es[-_]AR/i.test(v.lang)) || voices.find((v) => /^es/i.test(v.lang));
  if (spanish) utterance.voice = spanish;
  utterance.onstart = () => { speechStarted = true; status("Traza te responde…"); };
  const finish = () => { if (lastUtterance !== utterance) return; speaking = false; controls(); if (active) { idleStatus(); scheduleListen(700); } else status("Listo. Podés activar el micrófono o hacer otra consulta."); };
  utterance.onend = finish;
  utterance.onerror = (event) => { if (event.error !== "interrupted" && event.error !== "canceled") $("notice").textContent = "No salió el audio. La respuesta queda en pantalla; tocá Repetir."; finish(); };
  speechSynthesis.resume(); speechSynthesis.speak(utterance);
  setTimeout(() => { if (lastUtterance === utterance && speaking && !speechStarted) { $("notice").textContent = "El teléfono no inició el audio. Revisá el volumen multimedia y volvé a activar manos libres."; speechSynthesis.cancel(); finish(); } }, 5000);
  controls();
}

function render(data) {
  lastResponse = data; $("answer").textContent = data.mensaje_voz || "No se recibió una respuesta.";
  followupUntil = ["completado", "cancelado", "pausa"].includes(data.estado) ? 0 : Date.now() + 90000;
  const order = data.pedido;
  if (order) pendingOrder = ["borrador", "en_picking"].includes(order.estado);
  $("plan-card").hidden = !order;
  $("plan").replaceChildren();
  if (order) {
    $("order-meta").textContent = `Pedido ${order.pedido_id} · ${order.prioridad} · ${order.unidades} unidades · ${order.peso_total_kg} kg${order.destino ? " · " + order.destino : ""}`;
    const plan = data.datos?.plan_preparacion || [];
    for (const stop of plan) {
      const box = document.createElement("div"); box.className = "stop";
      const heading = document.createElement("b"); heading.textContent = `${stop.parada}. ${stop.ubicacion_voz}`;
      const body = document.createElement("div"); body.textContent = `${stop.cantidad} de ${stop.producto}`;
      box.append(heading, body);
      if (stop.requiere_izaje || stop.requiere_certificado) {
        const note = document.createElement("div"); note.className = "small";
        note.textContent = [stop.requiere_izaje ? "Equipo de izaje requerido" : "", stop.requiere_certificado ? "Certificado requerido" : ""].filter(Boolean).join(" · ");
        box.append(note);
      }
      $("plan").append(box);
    }
  }
  controls();
}

function history(text, answer) {
  const row = document.createElement("div"); row.className = "history-entry";
  const heard = document.createElement("b"); heard.textContent = text;
  const reply = document.createElement("div"); reply.textContent = answer;
  row.append(heard, reply); $("history").prepend(row);
  while ($("history").children.length > 12) $("history").lastChild.remove();
}

async function send(text, canal = "texto") {
  text = text.trim();
  if (!text || busy) return;
  busy = true; speaking = false; clearTimeout(restartTimer); recognition?.abort(); speechSynthesis?.cancel();
  $("heard").textContent = text; $("notice").textContent = ""; status("Verificando stock y pedido en el servidor…"); controls();
  const requestId = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const body = JSON.stringify({ texto: text, request_id: requestId, canal });
  try {
    const request = () => fetch(api("message"), { method: "POST", headers: { "Content-Type": "application/json" }, body, credentials: "same-origin", signal: AbortSignal.timeout(20000) });
    let response;
    try { response = await request(); } catch (_) { response = await request(); }
    if (response.status === 401) { active = false; await session(); throw new Error("La sesión se renovó. Repetí el último pedido."); }
    if (!response.ok) throw new Error(response.status === 429 ? "Esperá unos segundos antes de otra consulta." : "No pude comunicarme con el depósito.");
    const data = await response.json(); render(data); history(text, data.mensaje_voz);
    busy = false; say(data.mensaje_voz); status(speaking ? "Traza te responde…" : "Respuesta recibida del servidor.");
  } catch (error) { $("notice").textContent = error.message; status("Consulta pendiente. Podés volver a intentar."); active = false; }
  finally { busy = false; controls(); }
}

async function session() {
  const response = await fetch(api("session"), { method: "POST", credentials: "same-origin" });
  if (!response.ok) throw new Error("El depósito todavía no está disponible.");
  const data = await response.json();
  pendingOrder = data.pedido_pendiente !== null && data.pedido_pendiente !== undefined;
  if (data.last_response) render(data.last_response);
  $("start").disabled = false;
  status(`Depósito conectado · ${data.productos} productos disponibles para consultar.`);
  return data;
}

if (SpeechRecognition && window.isSecureContext) {
  recognition = new SpeechRecognition(); recognition.lang = "es-AR"; recognition.continuous = false; recognition.interimResults = true; recognition.maxAlternatives = 5;
  recognition.onresult = (event) => {
    let interim = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      let text = event.results[i][0].transcript;
      if (event.results[i].isFinal && !busy && !speaking) {
        voiceFailures = 0; networkFailures = 0; listenNotBefore = 0; $("notice").textContent = "";
        const selected = selectSpeech(Array.from(event.results[i], (alternative) => alternative.transcript), followupUntil);
        if (!selected) { $("heard").textContent = text; history(text, "En espera de activación. Decí OK TrazaX y el pedido completo."); idleStatus(); return; }
        text = selected;
        const wake = extractWake(text);
        if (wake.detected) followupUntil = Date.now() + 90000;
        if (wake.detected && !wake.command) { $("heard").textContent = text; say("Te escucho. ¿Qué productos necesitás?"); return; }
        if (["gracias", "silencio", "espera"].includes(normalizedSpeech(text))) { followupUntil = 0; say("Dale. Quedo esperando OK TrazaX."); return; }
        send(text, "voz"); return;
      }
      interim += text;
    }
    if (interim) $("heard").textContent = interim;
  };
  recognition.onend = () => scheduleListen(700);
  recognition.onerror = (event) => {
    if (event.error === "aborted") return;
    if (["not-allowed", "service-not-allowed", "audio-capture"].includes(event.error)) {
      active = false; $("notice").textContent = "Permití el micrófono de este sitio y tocá Iniciar conversación.";
    } else if (event.error === "network") {
      listenNotBefore = Date.now() + Math.min(15000, 1000 * 2 ** Math.min(++networkFailures, 4));
      $("notice").textContent = "Se interrumpió la conexión de voz. Reconectando automáticamente; conservamos el pedido.";
      status("Reconectando el micrófono…"); scheduleListen();
    } else if (event.error === "no-speech") {
      idleStatus(); // Seguir esperando la palabra de activacion, sin mas toques.
    } else if (++voiceFailures >= 6) {
      active = false; $("notice").textContent = "El micrófono se interrumpió. Tocá Activar manos libres para retomar.";
    }
    controls();
  };
} else $("notice").textContent = "Para voz abrí esta página en Chrome con HTTPS. También podés escribir una prueba.";

$("start").onclick = () => {
  $("notice").textContent = ""; active = true; voiceFailures = 0; networkFailures = 0; listenNotBefore = 0; followupUntil = pendingOrder ? Date.now() + 90000 : 0;
  navigator.wakeLock?.request("screen").then((wake) => { window.trazaxWakeLock = wake; }).catch(() => {});
  if (!recognition) { active = false; $("text").closest("details").open = true; $("text").focus(); controls(); return; }
  speechSynthesis?.cancel(); speaking = false;
  // Desbloquear la voz dentro del gesto inicial en Chrome/Android.
  say(pendingOrder ? "Traza equis listo. Conservé tu pedido. Te escucho." : "Traza equis listo. Decí OK Traza equis y los productos que necesitás."); controls();
};
$("stop").onclick = () => { active = false; clearTimeout(restartTimer); recognition?.abort(); speechSynthesis?.cancel(); speaking = false; window.trazaxWakeLock?.release(); status("Conversación detenida."); controls(); };
$("confirm").onclick = () => send("confirmo", "boton");
$("picked").onclick = () => send("listo", "boton");
$("repeat").onclick = () => { if (lastResponse) say(lastResponse.mensaje_voz); };
$("text-form").onsubmit = (event) => { event.preventDefault(); send($("text").value); $("text").value = ""; };
document.querySelectorAll("[data-example]").forEach((button) => { button.onclick = () => send(button.dataset.example, "ejemplo"); });
document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState === "hidden") {
    clearTimeout(restartTimer); recognition?.abort(); speechSynthesis?.cancel(); speaking = false;
    return;
  }
  if (document.visibilityState === "visible" && active) {
    try { window.trazaxWakeLock = await navigator.wakeLock?.request("screen"); } catch (_) {}
    scheduleListen();
  }
});
session().catch((error) => { $("notice").textContent = error.message; status("Sin conexión con el depósito."); });
