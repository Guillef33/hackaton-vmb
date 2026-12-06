import { auth } from "@/lib/auth/server";

export default auth.middleware({
  loginUrl: "/login",
  publicRoutes: [
    "/",
    "/login",
    "/mapa",
    "/api/health",
    "/api/shipments",
    // Las APIs validan la sesión en el handler para devolver 401 JSON
    // en vez de un redirect a /login.
    "/api/orders",
  ],
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
