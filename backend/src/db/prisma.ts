import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { appConnection } from "./connection.js";

// Prisma 7 no abre la conexión por su cuenta: usa un "driver adapter", en este
// caso el de `pg`, que es JavaScript puro y no compila nada al instalarse.
const adapter = new PrismaPg({
  ...appConnection(),
  // El Session pooler del plan gratis admite pocas conexiones a la vez, y durante
  // un despliegue conviven la versión vieja y la nueva.
  max: 5,
  connectionTimeoutMillis: 10_000, // por defecto `pg` espera para siempre
});

// Instancia única compartida por toda la app, para tener un solo grupo de conexiones.
export const prisma = new PrismaClient({ adapter });
