import { ipKeyGenerator, rateLimit } from "express-rate-limit";

// Ver docs/adr/0007-checklist-de-seguridad-pre-publicacion.md y ADR-0010. Los límites
// son generosos a propósito: frenan abuso automatizado, no el uso normal.
const common = {
  windowMs: 15 * 60 * 1000, // 15 minutos
  standardHeaders: "draft-8", // agrega los headers RateLimit-* de la IETF
  legacyHeaders: false,
} as const;

// Límite general. Con sesión se cuenta por persona: toda una oficina sale a internet
// con la misma IP, y a través de la regla /api/* de Render la IP puede ser compartida.
export const apiRateLimiter = rateLimit({
  ...common,
  limit: 300,
  keyGenerator: (req, res) => (res.locals.user ? `user:${res.locals.user.id}` : ipKeyGenerator(req.ip ?? "")),
  message: { error: "Demasiadas solicitudes. Intenta de nuevo en unos minutos." },
});

// Más estricto para el inicio de sesión, donde alguien podría probar tokens robados.
// Solo cuenta los intentos fallidos, así un equipo entero puede entrar a la vez.
export const authRateLimiter = rateLimit({
  ...common,
  limit: 20,
  skipSuccessfulRequests: true,
  message: { error: "Demasiados intentos de conexión. Intenta de nuevo en unos minutos." },
});
