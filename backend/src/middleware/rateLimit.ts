import { rateLimit } from "express-rate-limit";

// Ver checklist de seguridad en docs/arquitectura-y-requisitos.md §8 y
// docs/adr/0007-checklist-de-seguridad-pre-publicacion.md — límites generosos
// a propósito (esto es una app de un solo usuario por instancia, no un
// servicio multi-tenant de alto tráfico), pensados para frenar abuso
// automatizado (bots probando el endpoint público de login, o alguien
// scrapeando la API), no para limitar uso normal.

// Límite general para toda la API — cualquier endpoint que no tenga uno más
// estricto cae acá.
export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  limit: 300,
  standardHeaders: "draft-8", // agrega los headers RateLimit-* de la IETF
  legacyHeaders: false,
  message: { error: "Demasiadas solicitudes. Intenta de nuevo en unos minutos." },
});

// Límite más estricto para el intercambio de token con Trello (POST
// /auth/trello/session): es el endpoint que valida un token contra la API de
// Trello y crea/actualiza un usuario — el que más vale la pena frenar ante un
// intento de fuerza bruta o un token robado siendo probado repetidamente.
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Demasiados intentos de conexión con Trello. Intenta de nuevo en unos minutos." },
});
