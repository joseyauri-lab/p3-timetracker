# Guía de Git paso a paso, desde cero — P3-TimeTracker

Esta guía asume que nunca has usado Git. Cubre primero la puesta en marcha de este proyecto específico, y al final deja un flujo de trabajo diario y un cheat-sheet para consultar de ahí en adelante.

---

## 0. Conceptos mínimos antes de tocar la terminal

| Término | Qué es |
|---|---|
| Repositorio (repo) | La carpeta del proyecto, con todo su historial de cambios guardado |
| Commit | Una "foto" de tus archivos en un momento dado, con un mensaje que explica qué cambió |
| Staging area (`git add`) | La sala de espera antes del commit — eliges qué cambios entran en la próxima foto |
| Remoto (remote) | La copia del repo alojada en GitHub |
| `push` / `pull` | Subir tus commits a GitHub / traer commits nuevos desde GitHub |
| Rama (branch) | Una línea de desarrollo independiente. Para v1 trabajamos todo en `main`, sin ramas — es más simple y suficiente para un proyecto de una sola persona |

---

## 1. Instalar Git (si no lo tienes)

Abre PowerShell y escribe:
```
git --version
```
Si responde con un número de versión, ya lo tienes y puedes saltar al paso 2. Si no, descarga el instalador desde `git-scm.com/download/win` e instala con las opciones por defecto (no hace falta cambiar nada durante la instalación).

## 2. Configurar tu identidad (una sola vez por máquina)

```
git config --global user.name "Jose Yauri"
git config --global user.email "jose.yauri@gmail.com"
```
Usa el mismo email con el que vayas a crear/usar tu cuenta de GitHub, así los commits quedan asociados a tu perfil público.

## 3. Cuenta de GitHub

Si no la tienes: github.com → "Sign up". Si ya la tienes, sigue al paso 4.

## 4. Inicializar el repo local

```
cd "D:\jlye\OneDrive\PortafolioIT\P3-TimeTracker"
git init
git branch -M main
```
`git branch -M main` asegura que la rama principal se llame `main` (el estándar actual de GitHub).

## 5. Ver qué detecta Git

```
git status
```
Vas a ver los archivos en rojo, como "sin trackear". Es normal — todavía no le dijiste a Git cuáles guardar.

## 6. Primer commit

```
git add .
git commit -m "docs: arquitectura y requisitos iniciales"
```
`git add .` prepara todo lo que hay en la carpeta. `git commit` toma la foto con ese mensaje.

## 7. Verificar el historial

```
git log --oneline
```
Deberías ver una línea con el commit recién hecho.

## 8. Crear el repositorio remoto en GitHub

1. github.com → botón **New repository**.
2. Nombre sugerido: `p3-timetracker`.
3. Visibilidad: **Público** si quieres que se vea en tu portafolio, o Privado si prefieres compartirlo solo bajo pedido.
4. **No marques** "Add a README", "Add .gitignore" ni "Choose a license" — eso ya lo traemos/creamos nosotros localmente, para evitar conflictos con lo que ya existe en la carpeta.
5. **Create repository**.

## 9. Conectar tu repo local con GitHub

GitHub te muestra una URL como `https://github.com/<tu-usuario>/p3-timetracker.git`. Cópiala y ejecuta:

```
git remote add origin https://github.com/<tu-usuario>/p3-timetracker.git
git push -u origin main
```

La primera vez te va a pedir autenticarte (se abre el navegador, o pide usuario/token según cómo tengas configurado Git en Windows — si pide contraseña y falla, GitHub ya no acepta la contraseña de la cuenta directamente, hay que generar un Personal Access Token en Settings → Developer settings → Personal access tokens y usarlo como contraseña).

## 10. Verificar

Recarga la página del repo en GitHub — deberías ver el documento de arquitectura ahí.

---

## Flujo del día a día (de ahora en adelante)

Cada vez que agregues o cambies código:

```
git status                 # qué cambió desde el último commit
git add .                  # o git add archivo-especifico.ts para ser más selectivo
git commit -m "feat: agrega endpoint de login con Trello"
git push
```

## Convención de mensajes de commit

(Ya la mencionamos en el documento de arquitectura — Conventional Commits)

| Prefijo | Cuándo usarlo |
|---|---|
| `feat:` | Nueva funcionalidad |
| `fix:` | Corrección de un bug |
| `docs:` | Cambios de documentación |
| `chore:` | Mantenimiento (configuración, dependencias) |
| `refactor:` | Cambio de código que no agrega funcionalidad ni corrige bugs |

Ejemplo real para este proyecto:
```
git commit -m "feat: agrega listado de tarjetas abiertas por tablero"
```

## Errores comunes de principiante (y cómo salir)

- **`fatal: not a git repository`** → no estás parado en la carpeta correcta, o falta el `git init`.
- **Te olvidaste de algo en el commit anterior** → simplemente `git add .` + `git commit -m "..."` de nuevo. No pasa nada por hacer muchos commits chicos.
- **Quieres deshacer cambios de un archivo antes de hacer commit** → `git restore nombre-archivo`.
- **Te arrepentiste del mensaje del último commit y todavía no hiciste `push`** → `git commit --amend -m "nuevo mensaje"`.
- **`git push` pide usuario/contraseña y falla** → usa un Personal Access Token de GitHub en vez de tu contraseña (ver paso 9).

## Cheat-sheet rápido

| Comando | Qué hace |
|---|---|
| `git status` | Qué cambió desde el último commit |
| `git add .` | Prepara todos los cambios para el próximo commit |
| `git commit -m "..."` | Guarda una foto con mensaje |
| `git log --oneline` | Historial resumido |
| `git push` | Sube tus commits a GitHub |
| `git pull` | Trae cambios nuevos desde GitHub |
| `git diff` | Qué cambió línea por línea, antes de hacer `add` |

---

## Nota sobre el acceso de Claude a este repositorio

Hoy no tengo un conector de GitHub activo — no aparece en el directorio de conectores de tu cuenta. Lo que sí puedo hacer sin nada adicional: leer cualquier archivo de esta carpeta en tu equipo cuando lo necesites revisar, en cualquier momento de la conversación.

Si más adelante quieres que también vea el repositorio remoto (historial de commits, PRs, issues en github.com), la vía documentada por GitHub es distinta a la de un conector normal: no se agrega desde Configuración → Conectores de claude.ai, sino editando la configuración de tu app de escritorio de Claude con un token de acceso personal de GitHub. Es opcional y no bloquea nada de lo que estamos haciendo ahora — lo detallamos si en algún momento lo necesitas.
