// Base Postgres local para desarrollo, sin Docker ni cuenta de Neon.
// Levanta PGlite (Postgres en WASM) en el puerto de DATABASE_URL y guarda los
// datos en .pglite/. Usuario y contraseña de la URL se ignoran.
//
//   npm run db:local          # dejar corriendo en otra terminal
//   npm run db:migrate        # crea tablas y siembra la demo (incluye /centro)
//   npm run db:seed-demo

import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const url = new URL(process.env.DATABASE_URL ?? "postgresql://local@127.0.0.1:55483/app");
const port = Number(url.port || 5432);
const host = url.hostname || "127.0.0.1";
if (!["127.0.0.1", "localhost", "::1"].includes(host)) {
  console.error(`DATABASE_URL apunta a ${host}: db:local solo levanta una base local.`);
  process.exit(1);
}

const db = await PGlite.create(new URL("../.pglite", import.meta.url).pathname.replace(/^\/(\w:)/, "$1"));
// Neon Auth guarda usuarios en neon_auth."user". El esquema lo consulta, así
// que en local alcanza con una tabla vacía con las columnas que usa.
await db.exec(`
  create schema if not exists neon_auth;
  create table if not exists neon_auth."user" (
    id uuid primary key default gen_random_uuid(),
    email text not null unique,
    name text,
    role text
  );
`);

const server = new PGLiteSocketServer({ db, port, host, maxConnections: 20 });
await server.start();
console.log(`Postgres local (PGlite) en ${host}:${port}, datos en .pglite/`);

const stop = async () => {
  await server.stop();
  await db.close();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
