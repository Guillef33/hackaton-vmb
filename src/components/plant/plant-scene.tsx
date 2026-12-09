"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";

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
} as const;

type ViewId = keyof typeof VIEWS;

function json(url: string) {
  return fetch(url).then((r) => {
    if (!r.ok) throw new Error(url + " " + r.status);
    return r.json() as Promise<{ features: Feature[] }>;
  });
}

export default function PlantScene() {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ view: (v: ViewId) => void; roof: (on: boolean) => void } | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [progress, setProgress] = useState(0);
  const [roof, setRoof] = useState(true);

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
    api.current = { view: setView, roof: (on) => roofMeshes.forEach((m) => (m.visible = on)) };

    renderer.setAnimationLoop(() => {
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
      const theta = Math.atan2(-(south[1].z - south[0].z), south[1].x - south[0].x);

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
      const site = new THREE.Group();
      site.rotation.y = theta;
      scene.add(site);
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
        if (!(o instanceof THREE.Mesh)) return;
        o.castShadow = true;
        o.receiveShadow = true;
      });
      model.traverse((o) => {
        if (ROOF.test(o.name)) roofMeshes.push(o);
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
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Line) {
          o.geometry.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m: THREE.Material) => m.dispose());
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
      api.current = null;
    };
  }, []);

  const button = "rounded-md border border-black/15 bg-white/90 px-3 py-1.5 text-sm font-medium text-stone-800 shadow-sm hover:bg-white";
  return (
    <div className="relative h-full w-full overflow-hidden rounded-lg border border-black/10">
      <div ref={host} className="h-full w-full" aria-label="Modelo 3D de la planta en el lote industrial 12 del PIC" role="img" />
      <div className="absolute left-3 top-3 flex flex-wrap gap-2">
        <button className={button} onClick={() => api.current?.view("exterior")}>Vista general</button>
        <button className={button} onClick={() => api.current?.view("playa")}>Ingreso sur</button>
        <button className={button} onClick={() => api.current?.view("cenital")}>Cenital</button>
        <button
          className={button}
          aria-pressed={!roof}
          onClick={() => {
            api.current?.roof(!roof);
            setRoof(!roof);
          }}
        >
          {roof ? "Ver interior" : "Mostrar cubierta"}
        </button>
      </div>
      <p className="absolute bottom-3 right-3 rounded bg-white/85 px-2 py-1 text-xs text-stone-700">↑ Norte · Arrastrá para girar, rueda para acercar</p>
      {state !== "ready" && (
        <p role="status" className="absolute inset-0 grid place-items-center bg-white/60 text-sm text-stone-800">
          {state === "loading" ? `Cargando modelo… ${Math.round(progress * 100)} %` : "No se pudo cargar el modelo 3D."}
        </p>
      )}
    </div>
  );
}
