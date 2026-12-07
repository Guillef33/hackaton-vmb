// Smoke test for the public surface and auth guards.
// Usage: BASE_URL=https://hackaton-vmb.vercel.app npm run smoke

const base = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");

const publicRoutes = [
  "/",
  "/empresas/vmb",
  "/empresas/vmb/inventario",
  "/empresas/vmb/mapa",
  "/empresas/andes",
  "/empresas/andes/mapa",
  "/login",
  "/plano-vmb.svg",
];

const guardedRoutes = [
  { method: "POST", path: "/api/items" },
  { method: "POST", path: "/api/companies" },
  { method: "POST", path: "/api/sites" },
  { method: "POST", path: "/api/vehicles" },
  { method: "POST", path: "/api/orders" },
  { method: "POST", path: "/api/inventory/movements" },
  { method: "POST", path: "/api/vehicles/00000000-0000-0000-0000-000000000000/position" },
  { method: "POST", path: "/api/shipments" },
];

let failures = 0;

function check(label, condition, detail = "") {
  if (condition) {
    console.log(`✓ ${label}`);
  } else {
    failures += 1;
    console.error(`✗ ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

async function main() {
  const health = await fetch(`${base}/api/health`);
  check("GET /api/health → 200", health.status === 200, String(health.status));
  const healthBody = await health.json().catch(() => null);
  check(
    "health status ok",
    healthBody?.status === "ok",
    JSON.stringify(healthBody),
  );
  check(
    "health no expone infraestructura",
    !("database" in (healthBody ?? {})) && !("branch" in (healthBody ?? {})),
    JSON.stringify(healthBody),
  );

  for (const path of publicRoutes) {
    const response = await fetch(`${base}${path}`, { redirect: "manual" });
    check(
      `GET ${path} → 200`,
      response.status === 200,
      String(response.status),
    );
  }

  for (const route of guardedRoutes) {
    const response = await fetch(`${base}${route.path}`, {
      method: route.method,
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    check(
      `${route.method} ${route.path} sin sesión → 401`,
      response.status === 401,
      String(response.status),
    );
  }

  const badUuid = await fetch(`${base}/api/vehicles/not-a-uuid/position`);
  check("uuid inválido → 400", badUuid.status === 400, String(badUuid.status));

  if (failures > 0) {
    console.error(`\n${failures} checks fallaron.`);
    process.exit(1);
  }

  console.log("\nTodo OK.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
