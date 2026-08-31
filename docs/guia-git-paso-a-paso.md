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

## 0.1 Regla de oro: un comando a la vez

En Git Bash (MINGW64) sobre Windows, pegar **varias líneas de comandos juntas** a veces falla silenciosamente: la terminal no interpreta bien el pegado multilínea y aparecen caracteres de control sueltos, tipo:
```
bash: $'\E[200~cd': command not found
```
Cuando eso pasa, el comando que creías que se ejecutó (por ejemplo un `cd`) en realidad **no se ejecutó**, y los comandos siguientes corren en el lugar equivocado — esto es exactamente lo que nos pasó en la puesta en marcha de este proyecto: un `cd` fallido hizo que `git init` creara el repositorio en la carpeta de usuario en vez de en `P3-TimeTracker`.

**Regla para toda esta guía y de ahí en adelante:** copia o escribe **un solo comando**, presiona Enter, espera a que termine, revisa el resultado, y recién ahí sigue con el siguiente. Nunca pegues un bloque de 2 o más líneas juntas en esta terminal.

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

Sigue la regla de oro (§0.1): un comando por vez, verificando cada uno antes de seguir.

**4.1 — Muévete a la carpeta del proyecto** (comando 1, solo):
```
cd "D:/jlye/OneDrive/PortafolioIT/P3-TimeTracker"
```
(Con barras `/` en vez de `\` — a Git Bash le cuesta menos pegar el camino así.)

**4.2 — Confirma que quedaste en el lugar correcto ANTES de seguir** (comando 2, solo):
```
pwd
```
Tiene que mostrar algo como `/d/jlye/OneDrive/PortafolioIT/P3-TimeTracker`. Si muestra otra cosa (por ejemplo tu carpeta de usuario `/c/Users/jlye`), el `cd` no funcionó — repite el paso 4.1 antes de seguir. **No continúes al siguiente comando hasta ver la ruta correcta aquí.**

**4.3 — Inicializa el repo** (comando 3, solo):
```
git init
```

**4.4 — Nombra la rama principal `main`** (comando 4, solo):
```
git branch -M main
```
Esto asegura que la rama principal se llame `main` (el estándar actual de GitHub) en vez del viejo `master`.

**4.5 — Confirma dónde quedó el repo** (opcional pero recomendable la primera vez):
```
git rev-parse --show-toplevel
```
Debe mostrar la misma ruta del paso 4.2. Si alguna vez ves que Git dice `Initialized empty Git repository in C:/Users/...` en vez de tu carpeta de proyecto, es la señal de que el `cd` falló — mira §"Errores comunes" más abajo, sección "Se inicializó el repo en el lugar equivocado", para arreglarlo sin perder nada.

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

GitHub te muestra una URL como `https://github.com/<tu-usuario>/p3-timetracker.git`. Cópiala y ejecuta, un comando a la vez:

```
git remote add origin https://github.com/<tu-usuario>/p3-timetracker.git
```
```
git push -u origin main
```

**Qué esperar en Windows con Git for Windows (lo que realmente pasó en este proyecto):** al hacer `push` por primera vez, la terminal muestra `info: please complete authentication in your browser...` y **se abre sola una pestaña del navegador** para completar el login con GitHub (lo hace el Git Credential Manager que viene instalado junto con Git for Windows — no hay que configurar nada aparte). Después de autenticarte, esa pestaña puede quedar **en blanco** — es normal, ya cumplió su función, ciérrala sin preocuparte.

**Cómo confirmar que el push funcionó de verdad** (mira la terminal, no la pestaña del navegador): busca estas líneas al final:
```
 * [new branch]      main -> main
branch 'main' set up to track 'origin/main'.
```
Si las ves, el push fue exitoso — recarga la página del repo en GitHub para comprobarlo.

Si en cambio la terminal pide usuario/contraseña directamente y la contraseña falla: GitHub ya no acepta la contraseña de la cuenta por línea de comandos, hay que generar un Personal Access Token en Settings → Developer settings → Personal access tokens y usarlo como contraseña.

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

- **`bash: $'\E[200~cd': command not found` (o cualquier comando con caracteres raros al pegar)** → pegaste más de una línea de una vez y la terminal no la interpretó bien (ver §0.1). El comando afectado NO se ejecutó. Escríbelo o pégalo de nuevo, solo, y confirma con `pwd` o `git status` antes de seguir.
- **Se inicializó el repo en el lugar equivocado** (ejemplo real: `git init` mostró `Initialized empty Git repository in C:/Users/jlye/.git/` en vez de tu carpeta de proyecto — pasa cuando un `cd` falló silenciosamente por el motivo anterior y quedaste en tu carpeta de usuario). Se arregla sin perder nada, porque un repo recién creado sin commits no tiene nada que perder:
  ```
  rm -rf ~/.git
  ```
  Después repite el paso 4 completo, verificando `pwd` **antes** de `git init` esta vez.
- **`fatal: not a git repository`** → no estás parado en la carpeta correcta, o falta el `git init`.
- **`fatal: 'main~' is not a valid branch name` o similar, con caracteres pegados al nombre** → mismo problema de pegado multilínea que el primer punto. Vuelve a escribir el comando solo, sin nada pegado antes o después.
- **`warning: ... LF will be replaced by CRLF ...` al hacer `git add`** → es solo una advertencia de Windows sobre finales de línea, no un error. `git add` sí funcionó, sigue normalmente al `commit`.
- **Aparece una ventana de Windows tipo "Program Compatibility Assistant" o sobre algún `.dll` bloqueado (por ejemplo de Bonjour) justo después de un `push`** → es una notificación de seguridad de Windows sobre otro programa instalado en tu equipo, no tiene relación con Git ni con GitHub. Coincide en el tiempo, pero es independiente. Dale Cancelar y sigue revisando la terminal.
- **Después de `git push`, se abre una pestaña del navegador y luego queda en blanco** → normal, es el login de GitHub a través del Git Credential Manager (ver paso 9). Ciérrala; lo que importa es lo que dice la terminal.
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
