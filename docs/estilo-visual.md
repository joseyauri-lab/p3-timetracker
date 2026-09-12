# Estilo visual — paleta personal y tipografía

Este documento fija el "look & feel" de P3-TimeTracker: la paleta de color y la tipografía personal de Jose (distinta de la marca de GIQ-XR), pensada para reutilizarse gradualmente en sus próximos proyectos de portafolio.

Implementado como tokens de Tailwind CSS v4 en `frontend/src/index.css` (bloque `@theme`), lo que genera automáticamente las clases de utilidad (`bg-primary`, `text-ink-soft`, `font-heading`, etc.) usadas en todos los componentes.

## Paleta de color

| Token | Hex | Rol |
|---|---|---|
| `primary` | `#3E6C93` | Azul templado — color de acción principal (botones primarios, enlaces) |
| `primary-dark` | `#294F6E` | Variante hover/activo del azul |
| `primary-tint` | `#E3ECF2` | Fondo suave para hover sobre tarjetas/filas |
| `secondary` | `#5F8869` | Verde salvia — acciones secundarias/positivas (ej. "Actualizar") |
| `secondary-dark` | `#45684D` | Variante hover/activo del verde |
| `secondary-tint` | `#E5EEE4` | Fondo suave para botones secundarios |
| `warm` | `#BE744A` | Terracota — reservado a lo que pide atención (cronómetro corriendo, "Detener") |
| `warm-dark` | `#965A38` | Variante hover/activo del cálido |
| `ink` | `#1C2B33` | Texto principal |
| `ink-soft` | `#57666D` | Texto secundario/metadatos |
| `surface` | `#FFFFFF` | Fondo de tarjetas/formularios |
| `surface-2` | `#EDF2F3` | Fondo alterno (filas, hover neutro) |
| `bg` | `#F4F7F8` | Fondo general de la app |
| `border` | `#DCE4E7` | Bordes y líneas divisorias |

Los errores usan el rojo estándar de Tailwind (`text-red-600`) — es un color semántico (éxito/error/advertencia), separado a propósito del acento de marca.

## Tipografía

| Uso | Fuente | Token Tailwind |
|---|---|---|
| Títulos (`h1`, `h2`, `h3`) | Outfit | `font-heading` |
| Texto de cuerpo (por defecto en `<body>`) | IBM Plex Sans | `font-body` |
| Cifras y tiempos (duraciones, ids) | IBM Plex Mono | `font-mono` |

Las tres se cargan gratis desde Google Fonts (ver `<link>` en `frontend/index.html`) — sin costo de licencia, consistente con el resto del stack.

## Dónde se aplica hoy

- `Login.tsx`, `Boards.tsx`, `Cards.tsx`, `CardDetail.tsx`, `AuthCallback.tsx` — colores de texto, bordes y fondos.
- `TimerModal.tsx` — el cronómetro en `font-mono`, botón "Detener" en `warm`.
- `ManualUpdateForm.tsx` — inputs de horas/minutos en `font-mono`, botón principal en `primary`.

## Pendiente (fuera del alcance de este ajuste)

- Modo oscuro: los tokens hoy solo cubren el tema claro. Si más adelante se quiere soporte de modo oscuro, se agregarían los mismos tokens redefinidos bajo `@media (prefers-color-scheme: dark)`.
