# Glosario técnico — P3-TimeTracker

Términos explicados en el momento en que los usamos por primera vez en el proyecto, en lenguaje simple, con foco en cómo se relacionan entre sí. Cada entrada incluye una comparación con cómo se resolvía lo mismo hace ~10 años, pensada para alguien con experiencia en servidores, servicios y protocolos "clásicos" (SQL Server, .NET/Java, IIS) pero nuevo en este stack específico.

---

## El cambio de fondo, antes de los detalles

Hace 10 años, una aplicación web típica era **un solo programa**: el servidor (IIS, Tomcat) generaba el HTML completo de cada página y se lo mandaba al navegador. Cuando hacías clic en algo, el navegador le pedía al servidor una página nueva completa (ASP.NET WebForms/MVC con Razor, JSP, PHP clásico). El navegador era básicamente un visor.

Este proyecto (y la gran mayoría del desarrollo web actual) separa eso en **dos programas independientes que se hablan por HTTP/JSON**, ni más ni menos que como dos servicios que antes hablarían por SOAP o una API REST corporativa:

- El **backend** (`backend/`) no genera HTML — solo expone datos en JSON, como cualquier Web API/WCF service que ya conoces.
- El **frontend** (`frontend/`) es un programa aparte que corre **dentro del navegador**, pide esos datos por HTTP, y arma la pantalla él mismo sin recargar la página (a esto se le llama **SPA — Single Page Application**).

Esa es la novedad conceptual más grande. El resto de esta guía son las piezas concretas de cómo se construye cada lado.

---

## El stack completo, de un vistazo

| Pieza | Qué es | Equivalente de hace ~10 años |
|---|---|---|
| Node.js | Runtime que ejecuta JS/TS fuera del navegador | La "plataforma" en general — comparable a tener el CLR (.NET) o la JVM (Java) instalados |
| TypeScript | JavaScript con tipos, compila a JS | C# o Java mismos — tipado fuerte que JS nunca tuvo por sí solo |
| Express | Framework para exponer una API HTTP | ASP.NET Web API / WCF REST, un Servlet de Java |
| Prisma + SQLite | ORM + motor de base de datos | Entity Framework/Hibernate + una base SQL Server instalada como servicio |
| React | Librería para construir la interfaz en el navegador | Razor Pages / JSP renderizando HTML en el servidor |
| Vite | Empaqueta y sirve el frontend en desarrollo | IIS Express / el servidor de desarrollo integrado en Visual Studio |
| Tailwind CSS | Estilos mediante clases utilitarias en el HTML | Hojas de estilo CSS separadas, o Bootstrap con sus propias clases de componente |
| React Router | Navegación entre "páginas" sin recargar el navegador | El enrutamiento de URLs a controladores en el servidor (ASP.NET MVC routing) |
| npm / package.json | Gestor y manifiesto de dependencias | NuGet + `.csproj`, o Maven/Gradle + `pom.xml` |
| ESLint / Prettier | Revisan y formatean el código automáticamente | FxCop/StyleCop (.NET), Checkstyle/PMD (Java) |
| Git + GitHub | Control de versiones (ya lo viste en la otra guía) | TFS/SVN eran más comunes hace 10 años; Git ya existía pero GitHub aún no dominaba tanto el mercado corporativo |

---

## Backend

### TypeScript

**Clasificación:** un lenguaje — específicamente, JavaScript **con tipos** agregados encima. Todo código TypeScript se convierte ("compila") a JavaScript normal antes de ejecutarse; el navegador y Node nunca entienden TypeScript directamente.

**Para qué se usa aquí:** todo el código de `backend/` y `frontend/` está escrito en TypeScript — así el editor te avisa de errores (como pasarle un texto a algo que espera un número) antes de ejecutar nada, igual que ya estás acostumbrado en C#/Java.

**Hace 10 años:** JavaScript no tenía tipos — cualquier variable podía cambiar de tipo silenciosamente, y los errores de tipo solo aparecían en tiempo de ejecución (a veces en producción). TypeScript existía pero recién empezaba a masificarse. Si vienes de C# o Java, TypeScript es lo que hace que JavaScript se sienta "serio" de la misma manera.

**Alternativas:** JavaScript puro (sin tipos), Flow (un competidor de Meta, hoy casi en desuso).

---

### Express

**Clasificación:** un framework — una librería que corre *encima* de Node.js para simplificar la construcción de una API HTTP (definir rutas, leer el body de una petición, etc.).

**Para qué se usa aquí:** es lo que atiende las peticiones del frontend (`GET /api/boards`, `POST /api/timer/start`, etc.) en `backend/src/app.ts`.

**Hace 10 años:** el equivalente directo era ASP.NET Web API o WCF REST en el mundo .NET, o un Servlet/Spring MVC en Java. El concepto — recibir una petición HTTP, ejecutar lógica, devolver JSON — es exactamente el mismo; cambia el lenguaje y la sintaxis, no la idea.

**Alternativas actuales:** Fastify, NestJS (más "empresarial", con inyección de dependencias al estilo Spring/.NET), Koa. Elegimos Express por ser el estándar más simple y extendido — coherente con "súper simple".

---

## Base de datos

### Motor de base de datos vs. ORM (SQLite vs. Prisma)

Son dos capas distintas, no lo mismo:

**Motor de base de datos** (ej. SQL Server, PostgreSQL, MySQL, **SQLite** — el que usamos aquí): el programa que realmente guarda y busca los datos. SQL Server corre como **servicio** (hay que instalarlo, corre en segundo plano, escucha un puerto). **SQLite es distinto a propósito: no es un servicio, no se instala aparte, no tiene puerto — la "base de datos" es un solo archivo** (`dev.db`) y el motor es solo una librería incluida al hacer `npm install`. Por eso encaja con el objetivo de costo cero y "súper simple".

**ORM — Object-Relational Mapper** (Prisma, en nuestro caso): una capa de traducción que se sienta *encima* del motor y te deja escribir código TypeScript normal (`prisma.timeEntry.create(...)`) en vez de SQL a mano. Equivalente conceptual: **Entity Framework** en .NET, **Hibernate** en Java. Prisma no reemplaza al motor, lo traduce — y por eso cambiar de motor más adelante (por ejemplo a PostgreSQL) es, en general, un cambio pequeño en la configuración, no una reescritura del código.

**Hace 10 años:** tú instalabas SQL Server Express como servicio de Windows y te conectabas con una cadena de conexión desde Entity Framework. Aquí, SQLite reemplaza a "SQL Server instalado" (sin instalación) y Prisma reemplaza a "Entity Framework" (con una sintaxis distinta pero el mismo rol).

**Lo que descarga `npx prisma generate`:** herramientas internas propias de Prisma para hacer esa traducción — no un servidor de base de datos.

---

## Frontend

### React

**Clasificación:** una librería (no un framework completo como Angular) para construir interfaces de usuario dentro del navegador, componiendo la pantalla en piezas reutilizables llamadas "componentes" (`TimerModal.tsx`, `Login.tsx`, etc.).

**Para qué se usa aquí:** arma toda la pantalla que el usuario ve — botones, formularios, el cronómetro — y la actualiza en vivo sin recargar la página.

**Hace 10 años:** el servidor generaba el HTML completo en cada petición (Razor Pages, JSP) o, si había interactividad en el navegador, se usaba jQuery para manipular el HTML directamente a mano. React (ya existía desde 2013, pero recién despegaba fuerte hacia 2016) cambió eso: en vez de manipular el HTML manualmente, describes "cómo se debe ver la pantalla dado el estado actual" y React se encarga de actualizar solo lo que cambió.

**Alternativas:** Vue, Angular, Svelte — todas resuelven el mismo problema con enfoques distintos. React es hoy el más usado en el mercado.

---

### Vite

**Clasificación:** una herramienta de construcción ("build tool") y servidor de desarrollo para proyectos de frontend.

**Para qué se usa aquí:** cuando corres `npm run dev` en `frontend/`, Vite es quien levanta el servidor local (`localhost:5173`), convierte TypeScript/JSX a algo que el navegador entiende, y refresca la pantalla al instante cada vez que guardas un archivo (sin perder el estado de lo que estabas viendo).

**Hace 10 años:** el "servidor de desarrollo" era IIS Express o el servidor embebido de Visual Studio — apretabas F5 y compilaba/recargaba todo el proyecto, más lento que hoy. En el mundo JS de esa época, la herramienta equivalente era Webpack (más lento y más complejo de configurar que Vite).

**Alternativas:** Webpack, Parcel, esbuild (Vite en realidad usa esbuild y Rollup por debajo). Vite es hoy el estándar por su velocidad.

---

### Tailwind CSS

**Clasificación:** un framework de estilos — pero de un tipo particular ("utility-first"): en vez de escribir CSS en un archivo aparte, aplicas clases pequeñas y predefinidas directamente en el HTML/JSX (`className="rounded bg-blue-600 px-4 py-2"`).

**Para qué se usa aquí:** todo el diseño visual de las pantallas (`Login.tsx`, `TimerModal.tsx`, etc.) — sin escribir un solo archivo `.css` propio.

**Hace 10 años:** o escribías CSS a mano en hojas de estilo separadas, o usabas Bootstrap con sus componentes predefinidos (`btn btn-primary`). Tailwind está a medio camino: te da piezas pequeñas (no componentes completos) para armar tu propio diseño más rápido que CSS puro, sin la rigidez visual de Bootstrap.

**Alternativas:** CSS/SASS tradicional, Bootstrap, Material UI (componentes ya armados en vez de utilidades).

---

### React Router

**Clasificación:** una librería de enrutamiento *del lado del navegador* — decide qué componente mostrar según la URL, sin pedirle nada al servidor.

**Para qué se usa aquí:** cuando la URL es `/boards/123/cards/456`, React Router es quien decide mostrar la pantalla `CardDetail` en vez de `Login` — todo en `frontend/src/App.tsx`.

**Hace 10 años:** el enrutamiento vivía en el servidor (ASP.NET MVC routing, Spring MVC) — cada URL distinta implicaba una petición nueva al servidor que devolvía una página HTML distinta. Aquí la URL cambia, pero el navegador nunca vuelve a pedir una página completa; React Router simula la navegación dentro de la misma SPA.

---

## Herramientas transversales

### npm y `package.json`

**Clasificación:** npm es un gestor de paquetes (descarga e instala librerías); `package.json` es el archivo manifiesto que declara cuáles y en qué versión.

**Para qué se usa aquí:** cada carpeta (`backend/`, `frontend/`) tiene su propio `package.json` — por eso `npm install` se corre una vez en cada una, no en la raíz.

**Hace 10 años:** el equivalente exacto es **NuGet** + `.csproj`/`packages.config` en .NET, o **Maven/Gradle** + `pom.xml` en Java. Mismo concepto: un archivo que lista dependencias y una herramienta que las descarga a una carpeta local (`node_modules/`, el equivalente del `packages/` de NuGet).

---

### ESLint, Prettier y oxlint

**Clasificación:** herramientas de calidad de código. ESLint/oxlint son **linters** (detectan errores y malas prácticas sin ejecutar el código); Prettier es un **formateador** (ordena espacios, comillas, indentación de forma automática y consistente).

**Para qué se usa aquí:** `npm run lint` en cada carpeta.

**Hace 10 años:** FxCop y StyleCop en .NET, Checkstyle y PMD en Java — la misma idea de "revisar el código automáticamente antes de que un humano lo revise", ya existía en el mundo enterprise, solo que integrada de otra forma (dentro de Visual Studio/Eclipse en vez de como paquetes npm independientes).

---

### tsx (el ejecutor de desarrollo del backend)

**Clasificación:** una herramienta que ejecuta archivos TypeScript directamente, sin un paso de compilación manual previo — convierte y corre al vuelo.

**Para qué se usa aquí:** `npm run dev` en el backend usa `tsx watch`, que además reinicia el servidor solo cada vez que guardas un cambio.

**Hace 10 años:** en .NET, Visual Studio compilaba y recargaba (o usabas herramientas como Edit & Continue); en Java, algo como JRebel. La idea de "guardar el archivo y ver el cambio reflejado sin reiniciar todo a mano" no es nueva — tsx es la versión ligera de eso para Node/TypeScript.

**Nota:** en producción no se usa tsx — ahí se compila una vez con `npm run build` (TypeScript → JavaScript puro) y se ejecuta el resultado con `node`, igual que compilarías un `.exe`/`.jar` para desplegar.
