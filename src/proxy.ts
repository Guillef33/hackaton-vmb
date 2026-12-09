import { auth } from "@/lib/auth/server";

export default auth.middleware({
  loginUrl: "/login",
  // Cada entrada abre también sus subrutas. Sin sesión solo se ven la demo del
  // centro de distribución (empresa 3d), la cartografía pública, la planta 3D,
  // la verificación de remitos por QR y el login. Empresas, inventario, mapas
  // de flota, logística y cuenta exigen sesión.
  publicRoutes: [
    "/",
    "/presentacion",
    "/login",
    "/mapa/territorio",
    "/plantas",
    "/pitch",
    "/pitch2",
    "/pitch3",
    "/inventario",
    "/empresas",
    "/logistica",
    "/centro",
    "/v",
    "/api/health",
    "/api/shipments",
    "/api/inventory",
    "/api/inventory/movements",
    "/api/inventory/balances",
    "/api/inventory/transfers",
    "/api/inventory/counts",
    "/api/units",
    "/api/custody",
    "/api/admin",
    "/api/sites",
    "/api/vehicles",
    "/api/companies",
    "/api/members",
    "/api/items",
    "/api/compliance",
    "/api/remitos",
    "/api/trips",
    "/api/field-tickets",
    "/api/files",
    "/api/dc",
    // Las APIs validan la sesión en el handler para devolver 401 JSON
    // en vez de un redirect a /login.
    "/api/orders",
  ],
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
