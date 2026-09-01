// SQLite no soporta enums nativos en Prisma (ver prisma/schema.prisma), así que
// el campo `tipo` de TimeEntry se guarda como texto plano y este es el único
// lugar que define qué valores son válidos — usarlo en vez de escribir el
// string a mano evita typos silenciosos.
export type TimeEntryType = "contabilizado" | "actualizacion";
