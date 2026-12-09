"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { PLAN, pickRoute, type PlanPoint, type PlantOverlay } from "@/lib/plant-layout";

type Ring = [number, number][];
type Feature = { geometry: { type: string; coordinates: unknown }; properties: Record<string, unknown> };

// Lote industrial 12 del sector 1 del PIC (referencia CAD 2F05).
const LOT_REF = "2F05";
// Implantación de la planta dentro del lote, en metros del marco del modelo de Blender:
// el centro de la nave queda sobre el eje del lote y su fondo a 8 m del lindero norte.
const MODEL_SHIFT = { x: 8.6, y: 10.6 };
const ROOF = /^Nave_(Cubierta|Canaletas)|^Admin_Instalaciones_Techo/;
const VIEWS = {
  exterior: { pos: [-95, 70, 105], target: [0, 4, 0] },
  playa: { pos: [-38, 9, 78], target: [0, 4, 15] },
  cenital: { pos: [0, 175, 1], target: [0, 0, 0] },
  operacion: { pos: [-48, 40, 22], target: [-3, 0, -10] },
} as const;
const PICK_COLOR = 0xf97316;
const PALLET_COLOR = 0x0ea5e9;

type ViewId = keyof typeof VIEWS;
type Mover = { mesh: THREE.Mesh; path: THREE.Vector3[]; lengths: number[]; total: number; t: number };

/** Marco del modelo de Blender (metros) → marco del lote en la escena. */
function plan({ x, y }: PlanPoint, h = 0) {
  return new THREE.Vector3(x + MODEL_SHIFT.x, h, -(y + MODEL_SHIFT.y));
}

function json(url: string) {
  return fetch(url).then((r) => {
    if (!r.ok) throw new Error(url + " " + r.status);
    return r.json() as Promise<{ features: Feature[] }>;
  });
}

function label(lines: string[], color: string) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const font = "600 30px system-ui, sans-serif";
  ctx.font = font;
  const width = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 36;
  canvas.width = Math.ceil(width);
  canvas.height = lines.length * 40 + 22;
  ctx.font = font;
  ctx.fillStyle = "rgba(255,255,255,0.93)";
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(3, 3, canvas.width - 6, canvas.height - 6, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#1c1917";
  lines.forEach((l, i) => ctx.fillText(l, 18, 44 + i * 40));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false }));
  sprite.renderOrder = 10;
  sprite.scale.set(canvas.width / 22, canvas.height / 22, 1);
  sprite.center.set(0.5, 0);
  return sprite;
}

function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    if (o instanceof THREE.Mesh || o instanceof THREE.Line || o instanceof THREE.Sprite) {
      o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m: THREE.Material & { map?: THREE.Texture | null }) => {
        m.map?.dispose();
        m.dispose();
      });
    }
  });
}

/** Sectores reservados, recorridos de picking, pallets y transportista. */
function buildOverlay(overlay: PlantOverlay, movers: Mover[]) {
  const group = new THREE.Group();
  const pickMat = new THREE.MeshStandardMaterial({
    color: PICK_COLOR, emissive: PICK_COLOR, emissiveIntensity: 0.6, transparent: true, opacity: 0.5, depthWrite: false,
  });

  overlay.stops.forEach((stop, i) => {
    const base = plan(stop.point);
    const zone = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 7, 32, 1, true), pickMat);
    zone.position.copy(base).setY(3.1);
    group.add(zone);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.4, 3.0, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: PICK_COLOR }),
    );
    ring.position.copy(base).setY(0.06);
    group.add(ring);
    const tag = label([`${stop.code} · ${stop.units} u`, stop.skus.join(" · ")], "#f97316");
    tag.position.copy(base).setY(8);
    group.add(tag);

    const path = pickRoute(stop.point).map((p) => plan(p, 0.12));
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(path),
      new THREE.LineDashedMaterial({ color: PICK_COLOR, dashSize: 1.2, gapSize: 0.7 }),
    );
    line.computeLineDistances();
    group.add(line);
    const lengths = [0];
    for (let k = 1; k < path.length; k++) lengths.push(lengths[k - 1] + path[k].distanceTo(path[k - 1]));
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.9, 1.1),
      new THREE.MeshStandardMaterial({ color: PICK_COLOR, emissive: PICK_COLOR, emissiveIntensity: 0.35 }),
    );
    group.add(mesh);
    movers.push({ mesh, path, lengths, total: lengths[lengths.length - 1], t: (i * 9) % 40 });
  });

  // Pallets armados por el bot en la playa de preparación, frente al portón 1.
  const wood = new THREE.MeshStandardMaterial({ color: 0x9a6b3f, roughness: 0.9 });
  const wrap = new THREE.MeshStandardMaterial({ color: PALLET_COLOR, roughness: 0.4, transparent: true, opacity: 0.85 });
  overlay.pallets.forEach((pallet, i) => {
    const at = plan({ x: PLAN.preparacion.x + (i % 4) * 2.2 - 3.3, y: PLAN.preparacion.y - Math.floor(i / 4) * 2.4 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.15, 1.0), wood);
    deck.position.copy(at).setY(0.08);
    const height = 0.4 + Math.min(pallet.weightKg / 120, 1) * 1.1;
    const load = new THREE.Mesh(new THREE.BoxGeometry(1.1, height, 0.95), wrap);
    load.position.copy(at).setY(0.15 + height / 2);
    deck.castShadow = load.castShadow = true;
    group.add(deck, load);
    const tag = label([pallet.code, `${pallet.units} u · ${pallet.weightKg} kg`], "#0ea5e9");
    tag.scale.multiplyScalar(0.6);
    tag.position.copy(at).setY(2.4 + (i % 2) * 2.6);
    group.add(tag);
  });

  if (overlay.pallets.length > 0) {
    const toTruck = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([plan(PLAN.preparacion, 0.12), plan(PLAN.camion, 0.12)]),
      new THREE.LineDashedMaterial({ color: PALLET_COLOR, dashSize: 1.2, gapSize: 0.7 }),
    );
    toTruck.computeLineDistances();
    group.add(toTruck);
    const tag = label([`${overlay.orderCode} → ${overlay.carrier ?? "Transportista a asignar"}`], "#0ea5e9");
    tag.position.copy(plan(PLAN.camion)).setY(5);
    group.add(tag);
  }
  return group;
}

export default function PlantScene({
  overlay = null,
  autoInterior = false,
}: {
  /** Operación del centro de distribución a dibujar sobre la planta. */
  overlay?: PlantOverlay | null;
  /** Si hay recorridos de picking, oculta la cubierta y enfoca la nave. */
  autoInterior?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{
    view: (v: ViewId) => void;
    roof: (on: boolean) => void;
    setOverlay: (o: PlantOverlay | null) => void;
  } | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [progress, setProgress] = useState(0);
  const [userRoof, setUserRoof] = useState<boolean | null>(null);
  const hasPicks = (overlay?.stops.length ?? 0) > 0;
  const roof = userRoof ?? !(autoInterior && hasPicks);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let disposed = false;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    el.append(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xbfd4e2);
    scene.fog = new THREE.Fog(0xbfd4e2, 450, 1400);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 4000);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.minDistance = 4;
    controls.maxDistance = 900;

    scene.add(new THREE.HemisphereLight(0xe8f1ff, 0x8a7458, 1.6));
    const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
    sun.position.set(-80, 120, 60); // norte-noroeste, sol de mediodía del hemisferio sur
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, far: 400 });
    sun.shadow.bias = -0.0004;
    scene.add(sun);

    // Marco del lote: se orienta con el lindero sur cuando llega la geometría.
    const site = new THREE.Group();
    scene.add(site);

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = el;
      renderer.setSize(w, h);
      camera.aspect = w / Math.max(h, 1);
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();

    const setView = (id: ViewId) => {
      const v = VIEWS[id];
      camera.position.fromArray(v.pos);
      controls.target.fromArray(v.target);
      controls.update();
    };
    setView("exterior");
    const roofMeshes: THREE.Object3D[] = [];
    let roofOn = true;
    let overlayGroup: THREE.Group | null = null;
    let movers: Mover[] = [];
    api.current = {
      view: setView,
      roof: (on) => {
        roofOn = on;
        roofMeshes.forEach((m) => (m.visible = on));
      },
      setOverlay: (o) => {
        if (overlayGroup) {
          site.remove(overlayGroup);
          disposeTree(overlayGroup);
          overlayGroup = null;
        }
        movers = [];
        if (o) {
          overlayGroup = buildOverlay(o, movers);
          site.add(overlayGroup);
        }
      },
    };

    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
      const dt = Math.min(clock.getDelta(), 0.1);
      for (const m of movers) {
        m.t = (m.t + dt * 7) % (m.total + 6); // 7 m/s y una pausa en la preparación
        const d = Math.min(m.t, m.total);
        let k = 1;
        while (k < m.lengths.length - 1 && m.lengths[k] < d) k++;
        const span = m.lengths[k] - m.lengths[k - 1] || 1;
        m.mesh.position.lerpVectors(m.path[k - 1], m.path[k], (d - m.lengths[k - 1]) / span).setY(0.6);
      }
      controls.update();
      renderer.render(scene, camera);
    });

    (async () => {
      const [pic, calles] = await Promise.all([json("/territorio/pic.geojson"), json("/territorio/calles.geojson")]);
      const lot = pic.features.find((f) => f.properties["Referencia CAD"] === LOT_REF);
      if (!lot) throw new Error("Lote 2F05 no encontrado");
      const ring = (lot.geometry.coordinates as Ring[])[0];
      const corners = ring.slice(0, -1);
      const lon0 = corners.reduce((s, p) => s + p[0], 0) / corners.length;
      const lat0 = corners.reduce((s, p) => s + p[1], 0) / corners.length;
      const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
      const ky = 110574;
      // ENU local: x = este, z = -norte.
      const local = ([lon, lat]: [number, number]) => new THREE.Vector3((lon - lon0) * kx, 0, -(lat - lat0) * ky);

      // Orientación del lote a partir del lindero sur (SO → SE).
      const pts = corners.map(local);
      const south = pts.slice().sort((a, b) => b.z - a.z).slice(0, 2).sort((a, b) => a.x - b.x);
      site.rotation.y = Math.atan2(-(south[1].z - south[0].z), south[1].x - south[0].x);

      const ground = new THREE.Mesh(
        new THREE.CircleGeometry(1500, 64).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xb59d7a, roughness: 1 }),
      );
      ground.position.y = -0.08;
      ground.receiveShadow = true;
      scene.add(ground);

      const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, -p.z)));
      const lotMesh = new THREE.Mesh(
        new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xa89a86, roughness: 1 }),
      );
      lotMesh.position.y = -0.05;
      lotMesh.receiveShadow = true;
      scene.add(lotMesh);

      const lines = (geom: Ring, color: number, y: number) => {
        const g = new THREE.BufferGeometry().setFromPoints(geom.map((p) => local(p).setY(y)));
        return new THREE.Line(g, new THREE.LineBasicMaterial({ color }));
      };
      const near = (r: Ring) => r.some((p) => local(p).length() < 900);
      for (const f of pic.features) {
        if (f.geometry.type !== "Polygon") continue;
        const r = (f.geometry.coordinates as Ring[])[0];
        if (near(r)) scene.add(lines(r, f === lot ? 0xc2410c : 0x2f6e62, f === lot ? 0.25 : 0.12));
      }
      for (const f of calles.features) {
        const r = f.geometry.coordinates as Ring;
        if (near(r)) scene.add(lines(r, 0x6b5a45, 0.1));
      }

      // Playa de expedición e ingreso por el sur, en el marco del lote.
      const slab = new THREE.Mesh(
        new THREE.PlaneGeometry(92, 39).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0x9c9a94, roughness: 0.95 }),
      );
      slab.position.set(-4, 0.01, 28.6);
      slab.receiveShadow = true;
      site.add(slab);

      const draco = new DRACOLoader().setDecoderPath("/draco/");
      const gltf = await new GLTFLoader()
        .setDRACOLoader(draco)
        .loadAsync("/plantas/supply-petrolero/planta.glb", (e) => e.total && setProgress(e.loaded / e.total));
      draco.dispose();
      if (disposed) return;
      const model = gltf.scene;
      model.position.set(MODEL_SHIFT.x, 0, -MODEL_SHIFT.y);
      model.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
        if (ROOF.test(o.name)) {
          roofMeshes.push(o);
          o.visible = roofOn;
        }
      });
      site.add(model);
      setState("ready");
    })().catch((err) => {
      console.error(err);
      if (!disposed) setState("error");
    });

    return () => {
      disposed = true;
      observer.disconnect();
      renderer.setAnimationLoop(null);
      controls.dispose();
      disposeTree(scene);
      renderer.dispose();
      renderer.domElement.remove();
      api.current = null;
    };
  }, []);

  useEffect(() => {
    api.current?.setOverlay(overlay);
    if (autoInterior && overlay && overlay.stops.length > 0) api.current?.view("operacion");
  }, [overlay, autoInterior]);

  useEffect(() => {
    api.current?.roof(roof);
  }, [roof]);

  const button = "rounded-md border border-black/15 bg-white/90 px-3 py-1.5 text-sm font-medium text-stone-800 shadow-sm hover:bg-white";
  return (
    <div className="relative h-full w-full overflow-hidden rounded-lg border border-black/10">
      <div ref={host} className="h-full w-full" aria-label="Modelo 3D de la planta en el lote industrial 12 del PIC" role="img" />
      <div className="absolute left-3 top-3 flex flex-wrap gap-2">
        <button className={button} onClick={() => api.current?.view("exterior")}>Vista general</button>
        {overlay && <button className={button} onClick={() => api.current?.view("operacion")}>Operación</button>}
        <button className={button} onClick={() => api.current?.view("playa")}>Ingreso sur</button>
        <button className={button} onClick={() => api.current?.view("cenital")}>Cenital</button>
        <button className={button} aria-pressed={!roof} onClick={() => setUserRoof(!roof)}>
          {roof ? "Ver interior" : "Mostrar cubierta"}
        </button>
      </div>
      {overlay && overlay.stops.length > 0 && (
        <p className="absolute bottom-3 left-3 flex gap-3 rounded bg-white/85 px-2 py-1 text-xs text-stone-700">
          <span><span className="mr-1 inline-block size-2.5 rounded-full bg-orange-500" />Picking reservado</span>
          <span><span className="mr-1 inline-block size-2.5 rounded-full bg-sky-500" />Pallets y carga</span>
        </p>
      )}
      <p className="absolute bottom-3 right-3 rounded bg-white/85 px-2 py-1 text-xs text-stone-700">↑ Norte · Arrastrá para girar, rueda para acercar</p>
      {state !== "ready" && (
        <p role="status" className="absolute inset-0 grid place-items-center bg-white/60 text-sm text-stone-800">
          {state === "loading" ? `Cargando modelo… ${Math.round(progress * 100)} %` : "No se pudo cargar el modelo 3D."}
        </p>
      )}
    </div>
  );
}
