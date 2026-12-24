-- Las sesiones duraban 30 días y ahora 12 horas sin uso (ver ADR-0012). Las anteriores se
-- cierran para que todas las personas entren de nuevo y vean con qué cuenta lo hacen. No
-- toca los cronómetros ni las horas.
DELETE FROM "sessions";
