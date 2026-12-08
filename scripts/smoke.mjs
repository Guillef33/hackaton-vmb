// Smoke test for the public surface and auth guards.
// Usage: BASE_URL=https://hackaton-vmb.vercel.app npm run smoke

const base = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");

const publicRoutes = [
  "/",
  "/empresas/3d",
  "/empresas/3d/inventario",
  "/empresas/3d/mapa",
  "/empresas/andes",
  "/empresas/andes/mapa",
  "/login",
  "/plano-3d.svg",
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
  { method: "POST", path: "/api/inventory/transfers" },
  { method: "POST", path: "/api/inventory/counts" },
  {
    method: "GET",
    path: "/api/inventory/balances?companyId=00000000-0000-0000-0000-000000000000",
  },
  {
    method: "GET",
    path: "/api/inventory?companyId=00000000-0000-0000-0000-000000000000",
  },
  {
    method: "GET",
    path: "/api/inventory/movements?companyId=00000000-0000-0000-0000-000000000000",
  },
  {
    method: "GET",
    path: "/api/vehicles/00000000-0000-0000-0000-000000000000/position",
  },
  {
    method: "GET",
    path: "/api/compliance/documents?companyId=00000000-0000-0000-0000-000000000000",
  },
  {
    method: "POST",
    path: "/api/compliance/documents",
  },
  {
    method: "GET",
    path: "/api/compliance/requirements?companyId=00000000-0000-0000-0000-000000000000",
  },
  {
    method: "POST",
    path: "/api/compliance/gate",
  },
  {
    method: "GET",
    path: "/api/remitos?companyId=00000000-0000-0000-0000-000000000000",
  },
  {
    method: "POST",
    path: "/api/remitos",
  },
  {
    method: "GET",
    path: "/api/trips?companyId=00000000-0000-0000-0000-000000000000",
  },
  {
    method: "POST",
    path: "/api/trips",
  },
  {
    method: "POST",
    path: "/api/field-tickets",
  },
  {
    method: "PATCH",
    path: "/api/compliance/gate/00000000-0000-0000-0000-000000000000",
  },
  {
    method: "GET",
    path: "/api/files/00000000-0000-0000-0000-000000000000?companyId=00000000-0000-0000-0000-000000000000",
  },
  { method: "POST", path: "/api/custody/transfers" },
  {
    method: "GET",
    path: "/api/custody/transfers?companyId=00000000-0000-0000-0000-000000000000",
  },
  { method: "GET", path: "/api/admin/overview" },
  { method: "POST", path: "/api/admin/users" },
  { method: "DELETE", path: "/api/admin/companies/00000000-0000-0000-0000-000000000000" },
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
    const hasBody = route.method !== "GET" && route.method !== "HEAD";
    const response = await fetch(`${base}${route.path}`, {
      method: route.method,
      headers: hasBody ? { "Content-Type": "application/json" } : undefined,
      body: hasBody ? "{}" : undefined,
    });
    check(
      `${route.method} ${route.path} sin sesión → 401`,
      response.status === 401,
      String(response.status),
    );
  }

  const badUuid = await fetch(`${base}/api/vehicles/not-a-uuid/position`);
  check(
    "uuid inválido sin sesión → 400/401",
    badUuid.status === 400 || badUuid.status === 401,
    String(badUuid.status),
  );

  // Con PPR la página responde 200 con el shell y redirige en la parte
  // dinámica, así que lo que importa es que no filtre datos.
  const control = await fetch(`${base}/empresas/3d/inventario/control`);
  const controlBody = await control.text();
  check(
    "control de stock sin sesión no expone datos",
    !controlBody.includes("Saldos por ubicación") &&
      !controlBody.includes("Conteos cíclicos"),
    String(control.status),
  );

  const custody = await fetch(`${base}/empresas/3d/custodia`);
  const custodyBody = await custody.text();
  check(
    "custodia sin sesión no expone datos",
    !custodyBody.includes("Quién responde por cada bulto") &&
      !custodyBody.includes("Cadena de custodia"),
    String(custody.status),
  );

  const trips = await fetch(`${base}/empresas/3d/viajes`);
  const tripsBody = await trips.text();
  check(
    "viajes sin sesión no expone datos",
    !tripsBody.includes("Un viaje, toda la evidencia") &&
      !tripsBody.includes("Documentación pendiente"),
    String(trips.status),
  );

  const verifyRemito = await fetch(`${base}/v/R-1-00000001`, {
    redirect: "manual",
  });
  check(
    "verificación pública no redirige a login",
    verifyRemito.status === 200 || verifyRemito.status === 404,
    String(verifyRemito.status),
  );

  const oldSlug = await fetch(`${base}/empresas/vmb`, { redirect: "manual" });
  check(
    "slug viejo vmb redirige a 3d",
    oldSlug.status >= 300 && oldSlug.status < 400,
    String(oldSlug.status),
  );

  const adminPage = await fetch(`${base}/admin`, { redirect: "manual" });
  check(
    "/admin sin sesión redirige a login",
    adminPage.status >= 300 && adminPage.status < 400,
    String(adminPage.status),
  );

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
