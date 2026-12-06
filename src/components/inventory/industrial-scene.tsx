"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { InventoryStatus } from "@/lib/inventory";

type SceneSector = {
  code: string;
  name: string;
  status: InventoryStatus;
};

type Props = {
  sectors: SceneSector[];
  onSelect: (code: string | null) => void;
  focusRequest: { code: string; nonce: number } | null;
};

const SECTOR_LAYOUT = [
  { code: "REP-01", name: "Repuestos", x: -22, z: -16, color: 0x3b82f6 },
  { code: "INS-01", name: "Insumos", x: 0, z: -16, color: 0x22c55e },
  { code: "HER-01", name: "Herramientas", x: 22, z: -16, color: 0xf59e0b },
  { code: "MAQ-01", name: "Maquinaria", x: -22, z: 5, color: 0xf97316 },
  { code: "REC-01", name: "Recepción", x: 0, z: 5, color: 0x06b6d4 },
  { code: "DES-01", name: "Despacho", x: 22, z: 5, color: 0xa855f7 },
  { code: "EQU-01", name: "Equipos", x: 0, z: 22, color: 0xef4444 },
] as const;

const STATUS_COLOR: Record<InventoryStatus, number> = {
  ok: 0x22c55e,
  low: 0xeab308,
  out: 0xef4444,
};

const OVERVIEW_POSITION = new THREE.Vector3(44, 38, 44);
const OVERVIEW_TARGET = new THREE.Vector3(0, 0, 4);

function material(color: number) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.6,
    metalness: 0.35,
  });
}

function box(
  width: number,
  height: number,
  depth: number,
  color: number,
  x = 0,
  y = 0,
  z = 0,
) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    material(color),
  );
  mesh.position.set(x, y, z);
  return mesh;
}

function cylinder(
  radius: number,
  height: number,
  color: number,
  x = 0,
  y = 0,
  z = 0,
) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, height, 20),
    material(color),
  );
  mesh.position.set(x, y, z);
  return mesh;
}

function labelSprite(text: string, color: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "rgba(9, 14, 22, 0.88)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = `#${color.toString(16).padStart(6, "0")}`;
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 54px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      // Tamaño constante en pantalla: evita etiquetas gigantes al hacer zoom.
      sizeAttenuation: false,
    }),
  );
  sprite.scale.set(0.18, 0.045, 1);
  return sprite;
}

function createRack(code: string) {
  const group = new THREE.Group();
  group.userData.locationCode = code;

  for (const dx of [-2.9, 2.9]) {
    for (const dz of [-1, 1]) {
      group.add(box(0.16, 5.2, 0.16, 0x64748b, dx, 2.6, dz));
    }
  }

  const levels = [0.7, 1.9, 3.1, 4.3];
  levels.forEach((y, index) => {
    group.add(box(6.2, 0.14, 2.2, 0x475569, 0, y, 0));

    for (let i = 0; i < 4; i += 1) {
      const color = i % 2 === 0 ? 0x1d4ed8 : 0xf97316;
      group.add(
        box(
          1.1,
          0.7 + (index % 2) * 0.15,
          1.3,
          color,
          -2.2 + i * 1.45,
          y + 0.45,
          0,
        ),
      );
    }
  });

  return group;
}

function createInsumos() {
  const group = new THREE.Group();
  group.userData.locationCode = "INS-R1";

  group.add(box(1.8, 4.4, 0.16, 0x64748b, -3, 2.2, -1));
  group.add(box(1.8, 4.4, 0.16, 0x64748b, 3, 2.2, -1));
  group.add(box(1.8, 4.4, 0.16, 0x64748b, -3, 2.2, 1));
  group.add(box(1.8, 4.4, 0.16, 0x64748b, 3, 2.2, 1));

  for (const y of [0.6, 1.7, 2.8, 3.9]) {
    group.add(box(7, 0.14, 2.4, 0x475569, 0, y, 0));
    for (let i = 0; i < 5; i += 1) {
      group.add(
        box(
          1,
          0.65,
          1.6,
          i % 3 === 0 ? 0x0ea5e9 : 0x64748b,
          -2.8 + i * 1.4,
          y + 0.42,
          0,
        ),
      );
    }
  }

  return group;
}

function createDrums() {
  const group = new THREE.Group();
  group.userData.locationCode = "INS-01";

  const positions: Array<[number, number, number]> = [
    [0, 0, 0],
    [1.3, 0, 0],
    [2.6, 0, 0],
    [0, 0, 1.4],
    [1.3, 0, 1.4],
  ];

  positions.forEach(([x, , z], index) => {
    group.add(
      cylinder(
        0.52,
        1.15,
        index % 2 === 0 ? 0xf97316 : 0x1d4ed8,
        x,
        0.6,
        z,
      ),
    );
  });

  return group;
}

function createTools() {
  const group = new THREE.Group();
  group.userData.locationCode = "HER-01";

  group.add(box(5.6, 0.22, 2.2, 0x94a3b8, 0, 1.05, 0));
  for (const dx of [-2.4, 2.4]) {
    for (const dz of [-0.8, 0.8]) {
      group.add(box(0.14, 1, 0.14, 0x475569, dx, 0.5, dz));
    }
  }

  const cabinet = box(2, 1.9, 1, 0x1d4ed8, 3.4, 0.95, 0);
  group.add(cabinet);
  for (let i = 0; i < 3; i += 1) {
    group.add(box(1.7, 0.04, 0.04, 0xe2e8f0, 3.4, 0.5 + i * 0.5, 0.52));
  }

  group.add(box(1.2, 0.7, 0.9, 0xf97316, -3.4, 0.35, 0.4));
  group.add(box(0.9, 0.5, 0.7, 0x334155, -3.4, 0.95, 0.4));

  return group;
}

function createMachinery() {
  const group = new THREE.Group();
  group.userData.locationCode = "MAQ-01";

  // Bomba centrífuga
  const pump = new THREE.Group();
  pump.add(box(2.6, 0.35, 2, 0x334155, 0, 0.18, 0));
  pump.add(cylinder(0.85, 1.7, 0x1d4ed8, 0, 1.1, 0));
  pump.add(cylinder(0.35, 2.2, 0x94a3b8, 0, 1.1, 1.2));
  pump.position.set(-3.5, 0, 0);
  group.add(pump);

  // Compresor
  const compressor = new THREE.Group();
  compressor.add(box(3.6, 2.1, 2.1, 0xf97316, 0, 1.05, 0));
  compressor.add(cylinder(0.7, 1.4, 0x334155, 0, 2.6, 0));
  compressor.add(cylinder(0.3, 2.4, 0x94a3b8, 1.4, 2.2, 0));
  compressor.position.set(3.2, 0, 0);
  group.add(compressor);

  // Motor suelto
  group.add(box(1.4, 1, 1.1, 0x64748b, 0, 0.5, -2.4));
  const motorShaft = cylinder(0.25, 1.2, 0x475569, 0, 0.5, -2.4);
  motorShaft.rotation.z = Math.PI / 2;
  group.add(motorShaft);

  return group;
}

function createReception() {
  const group = new THREE.Group();
  group.userData.locationCode = "REC-01";

  group.add(box(7, 0.18, 4, 0x475569, 0, 0.09, 0));
  group.add(box(7, 0.18, 0.3, 0xf97316, 0, 0.2, -1.9));

  const pallet = new THREE.Group();
  pallet.add(box(2.4, 0.12, 1.8, 0xb45309, 0, 0.06, 0));
  pallet.add(box(2.1, 0.9, 1.5, 0x1d4ed8, 0, 0.6, 0));
  pallet.add(box(1.4, 0.6, 1.1, 0x64748b, 0, 1.35, 0));
  pallet.position.set(-2.2, 0.2, 0.4);
  group.add(pallet);

  const pallet2 = pallet.clone();
  pallet2.position.set(1.6, 0.2, 0.8);
  pallet2.scale.set(0.9, 0.9, 0.9);
  group.add(pallet2);

  return group;
}

function createDispatch() {
  const group = new THREE.Group();
  group.userData.locationCode = "DES-01";

  group.add(box(8, 0.18, 4.4, 0x475569, 0, 0.09, 0));
  group.add(box(0.3, 0.6, 4.4, 0xf97316, -3.9, 0.3, 0));

  const truck = new THREE.Group();
  truck.add(box(7, 2.6, 2.6, 0xe2e8f0, 0.8, 1.9, 0));
  truck.add(box(2.4, 2, 2.4, 0x1d4ed8, -3.3, 1.6, 0));
  truck.add(box(7, 0.5, 2.65, 0xf97316, 0.8, 1.2, 0));

  for (const x of [-2.9, 0.2, 3]) {
    for (const z of [-1.25, 1.25]) {
      const wheel = cylinder(0.5, 0.3, 0x111827, x, 0.5, z);
      wheel.rotation.z = Math.PI / 2;
      truck.add(wheel);
    }
  }

  group.add(truck);

  return group;
}

function createEquipment() {
  const group = new THREE.Group();
  group.userData.locationCode = "EQU-01";

  // Tanque horizontal
  const tank = new THREE.Group();
  const body = cylinder(1.4, 6, 0x94a3b8, 0, 2, 0);
  body.rotation.z = Math.PI / 2;
  tank.add(body);
  tank.add(box(0.4, 1.2, 2.8, 0x475569, -1.8, 0.6, 0));
  tank.add(box(0.4, 1.2, 2.8, 0x475569, 1.8, 0.6, 0));
  tank.position.set(-3.5, 0, 0);
  group.add(tank);

  // Tanque vertical
  group.add(cylinder(1.2, 3.6, 0x1d4ed8, 3.5, 1.8, 0));
  group.add(box(2.6, 0.2, 2.6, 0x475569, 3.5, 0.1, 0));

  // Cañería + válvulas
  const pipe = cylinder(0.22, 7.5, 0xf97316, 0, 2.4, 2.2);
  pipe.rotation.z = Math.PI / 2;
  group.add(pipe);

  group.add(cylinder(0.32, 0.7, 0xef4444, -1.6, 3.1, 2.2));
  group.add(cylinder(0.32, 0.7, 0xef4444, 1.8, 3.1, 2.2));

  return group;
}

export default function IndustrialScene({
  sectors,
  onSelect,
  focusRequest,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const focusLookupRef = useRef<((code: string) => void) | null>(null);
  const onSelectRef = useRef(onSelect);
  const focusRef = useRef<{
    code: string;
    camera: THREE.Vector3;
    target: THREE.Vector3;
  } | null>(null);
  const beaconsRef = useRef(new Map<string, THREE.Mesh>());

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const beacons = beaconsRef.current;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070b11);
    scene.fog = new THREE.Fog(0x070b11, 90, 165);

    const camera = new THREE.PerspectiveCamera(
      48,
      container.clientWidth / container.clientHeight,
      0.1,
      400,
    );
    camera.position.copy(OVERVIEW_POSITION);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 14;
    controls.maxDistance = 120;
    controls.maxPolarAngle = Math.PI / 2.05;
    controls.target.copy(OVERVIEW_TARGET);

    scene.add(new THREE.AmbientLight(0xffffff, 0.75));
    const directional = new THREE.DirectionalLight(0xffffff, 1.6);
    directional.position.set(30, 55, 25);
    scene.add(directional);
    const fill = new THREE.DirectionalLight(0x3b82f6, 0.45);
    fill.position.set(-35, 20, -25);
    scene.add(fill);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(120, 100),
      new THREE.MeshStandardMaterial({ color: 0x0b1118, roughness: 0.95 }),
    );
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    const grid = new THREE.GridHelper(120, 60, 0x1e293b, 0x111827);
    grid.position.y = 0.02;
    scene.add(grid);

    const focusPoints = new Map<string, THREE.Vector3>();
    const sectorGroups: THREE.Group[] = [];

    for (const sector of SECTOR_LAYOUT) {
      const group = new THREE.Group();
      group.position.set(sector.x, 0, sector.z);
      group.userData.locationCode = sector.code;
      scene.add(group);
      sectorGroups.push(group);
      focusPoints.set(sector.code, new THREE.Vector3(sector.x, 0.5, sector.z));

      const pad = box(18, 0.16, 14, 0x111827, 0, 0.08, 0);
      group.add(pad);

      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(18, 0.16, 14)),
        new THREE.LineBasicMaterial({ color: sector.color }),
      );
      edges.position.y = 0.08;
      group.add(edges);

      const label = labelSprite(sector.name, sector.color);
      label.position.set(0, 7.4, -5.6);
      group.add(label);

      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 16, 16),
        new THREE.MeshStandardMaterial({
          color: 0x22c55e,
          emissive: 0x22c55e,
          emissiveIntensity: 1.4,
        }),
      );
      beacon.position.set(-7.8, 0.8, 6);
      group.add(beacon);
      beacons.set(sector.code, beacon);
    }

    const repuestos = sectorGroups[0];
    const rackA = createRack("REP-R1");
    rackA.position.set(-4.4, 0.16, 0);
    repuestos.add(rackA);
    focusPoints.set("REP-R1", new THREE.Vector3(-22 - 4.4, 2, -16));

    const rackB = createRack("REP-R2");
    rackB.position.set(4.4, 0.16, 0);
    repuestos.add(rackB);
    focusPoints.set("REP-R2", new THREE.Vector3(-22 + 4.4, 2, -16));

    const insumos = sectorGroups[1];
    const shelves = createInsumos();
    shelves.position.set(0, 0.16, -1.5);
    insumos.add(shelves);
    focusPoints.set("INS-R1", new THREE.Vector3(0, 2, -17.5));

    const drums = createDrums();
    drums.position.set(-5, 0.16, 4);
    insumos.add(drums);

    const tools = createTools();
    tools.position.set(0, 0.16, 0);
    sectorGroups[2].add(tools);

    const machinery = createMachinery();
    machinery.position.set(0, 0.16, 0);
    sectorGroups[3].add(machinery);

    const reception = createReception();
    reception.position.set(0, 0.16, 0);
    sectorGroups[4].add(reception);

    const dispatch = createDispatch();
    dispatch.position.set(0, 0.16, 0);
    sectorGroups[5].add(dispatch);

    const equipment = createEquipment();
    equipment.position.set(0, 0.16, 0);
    sectorGroups[6].add(equipment);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDown: { x: number; y: number } | null = null;
    let highlight: THREE.BoxHelper | null = null;

    function findCode(object: THREE.Object3D | null): string | null {
      let current: THREE.Object3D | null = object;

      while (current) {
        if (typeof current.userData.locationCode === "string") {
          return current.userData.locationCode;
        }
        current = current.parent;
      }

      return null;
    }

    function pick(event: PointerEvent) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(sectorGroups, true);

      for (const hit of hits) {
        const code = findCode(hit.object);
        if (code) return { code, object: hit.object };
      }

      return null;
    }

    function handlePointerDown(event: PointerEvent) {
      pointerDown = { x: event.clientX, y: event.clientY };
    }

    function handlePointerUp(event: PointerEvent) {
      if (!pointerDown) return;

      const distance = Math.hypot(
        event.clientX - pointerDown.x,
        event.clientY - pointerDown.y,
      );
      pointerDown = null;

      if (distance > 5) return;

      const result = pick(event);

      if (highlight) {
        scene.remove(highlight);
        highlight.geometry.dispose();
        (highlight.material as THREE.Material).dispose();
        highlight = null;
      }

      if (!result) {
        onSelectRef.current(null);
        return;
      }

      let target: THREE.Object3D | null = result.object;
      while (target && !target.userData.locationCode) {
        target = target.parent;
      }

      if (target) {
        highlight = new THREE.BoxHelper(target, 0xf97316);
        (highlight.material as THREE.LineBasicMaterial).depthTest = false;
        scene.add(highlight);
      }

      onSelectRef.current(result.code);
    }

    function handlePointerMove(event: PointerEvent) {
      const result = pick(event);
      renderer.domElement.style.cursor = result ? "pointer" : "grab";
    }

    renderer.domElement.addEventListener("pointerdown", handlePointerDown);
    renderer.domElement.addEventListener("pointerup", handlePointerUp);
    renderer.domElement.addEventListener("pointermove", handlePointerMove);

    let animationFrame = 0;

    function animate() {
      animationFrame = requestAnimationFrame(animate);

      if (focusRef.current) {
        camera.position.lerp(focusRef.current.camera, 0.08);
        controls.target.lerp(focusRef.current.target, 0.08);

        if (camera.position.distanceTo(focusRef.current.camera) < 0.35) {
          focusRef.current = null;
        }
      }

      controls.update();
      renderer.render(scene, camera);
    }

    animate();

    const resizeObserver = new ResizeObserver(() => {
      if (!container.clientWidth || !container.clientHeight) return;
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    });
    resizeObserver.observe(container);

    // Expose focus lookup to the focus effect through a mutable ref.
    focusLookupRef.current = (code: string) => {
      if (code === "overview") {
        focusRef.current = {
          code,
          camera: OVERVIEW_POSITION.clone(),
          target: OVERVIEW_TARGET.clone(),
        };
        return;
      }

      const point = focusPoints.get(code);
      if (!point) return;

      const offset = new THREE.Vector3(18, 15, 18);
      focusRef.current = {
        code,
        camera: point.clone().add(offset),
        target: point.clone(),
      };
    };

    return () => {
      cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
      renderer.domElement.removeEventListener("pointerup", handlePointerUp);
      renderer.domElement.removeEventListener("pointermove", handlePointerMove);
      controls.dispose();

      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const meshMaterial = object.material;
          if (Array.isArray(meshMaterial)) {
            meshMaterial.forEach((entry) => entry.dispose());
          } else {
            meshMaterial.dispose();
          }
        }
      });

      renderer.dispose();
      renderer.domElement.remove();
      beacons.clear();
      focusLookupRef.current = null;
    };
  }, []);

  useEffect(() => {
    for (const sector of sectors) {
      const beacon = beaconsRef.current.get(sector.code);
      if (!beacon) continue;

      const color = STATUS_COLOR[sector.status];
      const beaconMaterial = beacon.material as THREE.MeshStandardMaterial;
      beaconMaterial.color.setHex(color);
      beaconMaterial.emissive.setHex(color);
    }
  }, [sectors]);

  useEffect(() => {
    if (!focusRequest) return;
    focusLookupRef.current?.(focusRequest.code);
  }, [focusRequest]);

  return (
    <div
      ref={containerRef}
      className="h-[560px] w-full overflow-hidden rounded-2xl border border-black/[.08] bg-[#070b11] dark:border-white/[.145]"
      aria-label="Planta industrial 3D interactiva"
    />
  );
}
