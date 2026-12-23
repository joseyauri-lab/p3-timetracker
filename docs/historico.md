# Horas anteriores a Supabase

Las horas registradas mientras la app usaba Turso se conservan en el esquema `historico` de la base de Supabase. La app no las lee: los totales en pantalla empiezan en cero y el histórico se consulta solo desde la base (ver [ADR-0009](adr/0009-postgres-en-supabase.md)).

## Consultar

En el panel de Supabase, **SQL Editor**. La vista `historico.horas` tiene un registro por fila, con nombres en vez de ids:

```sql
-- Todo, del más reciente al más antiguo
SELECT * FROM historico.horas ORDER BY registrado DESC;

-- Horas por tarjeta
SELECT tablero, tarjeta, round(sum(minutos) / 60.0, 2) AS horas
FROM historico.horas
GROUP BY tablero, tarjeta
ORDER BY tablero, tarjeta;
```

`minutos` puede ser negativo: es una corrección manual que restó tiempo. `origen` dice de qué ambiente vino cada registro; hoy siempre es `produccion`.

Las tablas originales están en `historico.usuarios`, `tableros`, `tarjetas` y `registros`, sin los tokens de Trello. `tarjetas.accumulated_minutes` es el total que mostraba la app; puede no coincidir con la suma de los registros, porque antes se guardaba aparte.

## Copiar desde Turso

Se hace una sola vez, después de pasar la app a Supabase. El script lee Turso con `DATABASE_URL` y `TURSO_AUTH_TOKEN`, las variables que el backend ya tenía en Render, y no modifica nada allí.

Desde Render, sin instalar nada ni sacar claves de ahí:

1. En el backend, **Settings → Build Command**, agrega al final ` && npm run historico:copiar`.
2. **Manual Deploy → Deploy latest commit**.
3. En el log del build deben aparecer las filas y los minutos de los dos lados y, al final, `Copia verificada y guardada.` Si algo no coincide, no se guarda nada, el build falla y la versión anterior sigue funcionando.
4. Vuelve a dejar el Build Command como estaba.

Se puede repetir sin duplicar: cada copia reemplaza la anterior del mismo origen.

**No borres la base de Turso** hasta haber revisado la copia en Supabase: es la única otra copia de esas horas, y lo que permite volver a la versión anterior.
