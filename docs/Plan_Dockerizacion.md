# Plan: Dockerización "Cero Configuraciones" — IoT Energy Dashboard

## Context

El proyecto final (basado en `docs/Implementacion_cicd.md`) pide **transformar el proyecto existente en una solución de "cero configuraciones"**: cualquiera clona el repo y con un solo `docker-compose up` tiene todo funcionando. No se programa lógica de negocio nueva — el foco es **infraestructura y orquestación**.

El proyecto actual es un **Dashboard de Monitoreo de Energía Solar IoT**:
- **Frontend**: React 19 + Vite + TS + Tailwind (puerto dev 5173), Auth0, Axios, Socket.io-client, Recharts/Zustand.
- **Backend**: Express + TS (puerto 3001), Socket.io, PostgreSQL vía `pg` (sin ORM), Auth0 (JWT), endpoint público `/health`. Arquitectura limpia (domain/application/infrastructure/presentation).
- **Base de datos**: PostgreSQL, tablas `nodos` y `metricas_log`, migración en `backend/src/infrastructure/db/migrate.ts`.
- **Simulador**: `backend/simulator/simulator.js` — envía métricas cada 5s; ya soporta `SKIP_AUTH=true` (token dummy) y lee nodos de `NODO_IDS`.

**Requisitos obligatorios del entregable**: ≥3 contenedores (Frontend, Backend, DB), `networks` con aislamiento (el frontend NO debe alcanzar la red de la DB), `health checks` reales, `depends_on` con condición `service_healthy`, y `volumes` para persistencia de la DB.

**Decisiones tomadas con el usuario:**
1. **Auth**: modo demo por defecto (`SKIP_AUTH=true`) — el backend ya lo soporta; se agrega un pequeño bypass en el frontend para que el dashboard cargue sin login Auth0. Auth0 real queda configurable vía `.env`.
2. **Frontend**: servido con **Nginx + reverse proxy** (build estático; Nginx hace proxy de `/api` y `/socket.io` al backend → mismo origen, sin CORS ni URL del backend horneada).
3. **Datos demo**: incluir contenedor **simulador + seed** de nodos para que el dashboard muestre datos en vivo al arrancar (ideal para el video demostrativo).

**Resultado esperado**: `docker-compose up` levanta 4 contenedores (frontend, backend, db, simulator), corre migración + seed automáticamente, y muestra el dashboard con gráficas en vivo en `http://localhost:8080` sin ninguna configuración previa.

---

## Arquitectura de contenedores

```
                 host:8080
                     │
              ┌──────▼───────┐         frontend-net (bridge)
              │   frontend   │◄────────────────────┐
              │ (nginx:alpine)│                     │
              └──────┬───────┘                      │
        /api,/socket.io  proxy_pass                 │
                     │                              │
              ┌──────▼───────┐                ┌─────▼──────┐
              │   backend    │ backend-net    │ simulator  │
              │ (node:20)    │◄───────────────┤ (node:20)  │
              │  :3001       │                └────────────┘
              └──────┬───────┘   backend-net
                     │
              ┌──────▼───────┐   backend-net
              │      db       │  volume: pgdata
              │ (postgres:16) │  :5432 (no expuesto al host)
              └──────────────┘
```

- **frontend-net**: `frontend` + `backend`. El frontend habla con el backend solo por aquí.
- **backend-net**: `backend` + `db` + `simulator`. **El `frontend` NO está en esta red** → cumple el aislamiento (frontend sin acceso directo a la DB).
- **backend** es el único servicio en ambas redes (puente).
- Solo el puerto del `frontend` se expone al host (`8080`). DB y backend quedan internos (el backend se alcanza por el proxy de Nginx). Opcionalmente exponer `3001` del backend para pruebas directas de API.

---

## Archivos a crear

### Raíz del proyecto
- **`docker-compose.yml`** — 4 servicios, 2 redes bridge, 1 volumen. Detalle abajo.
- **`.env.example`** — variables consumidas por compose con defaults de demo (POSTGRES_*, `SKIP_AUTH=true`, `DEMO_MODE=true`, host ports). Compose usará `${VAR:-default}` para que funcione **sin** `.env`.
- **`README.md`** (sección de despliegue) — "un solo comando", requisitos (solo Docker), URLs, cómo activar Auth0 real.

### Backend
- **`backend/Dockerfile`** — multi-stage:
  - *build*: `node:20-alpine`, `npm ci`, `npm run build` (tsc → `dist/`).
  - *runtime*: `node:20-alpine`, copia `dist/`, `node_modules` de producción (`npm ci --omit=dev`), `package.json`. Expone `3001`. Entrypoint vía script.
- **`backend/docker-entrypoint.sh`** — corre en orden: `node dist/infrastructure/db/migrate.js` → `node dist/infrastructure/db/seed.js` → `node dist/index.js`. (El `depends_on: service_healthy` garantiza que la DB ya esté lista, así que no se requiere lógica extra de espera; aun así el script tolera reintentos simples.)
- **`backend/.dockerignore`** — `node_modules`, `dist`, `.env*`, `simulator/.env*`.
- **`backend/src/infrastructure/db/seed.ts`** — **archivo nuevo**. Inserta 3–4 nodos con **UUIDs fijos** de forma idempotente (`INSERT ... ON CONFLICT (id) DO NOTHING`). Reutiliza el `pool` de `backend/src/infrastructure/db/pool.ts` (mismo patrón que `migrate.ts:1`). Los UUIDs fijos se pasan luego al simulador vía `NODO_IDS`. Compila a `dist/infrastructure/db/seed.js` con el `tsc` existente.

### Simulador
- **`backend/simulator/Dockerfile`** (o reusar imagen del backend) — `node:20-alpine`, copia `simulator/` + `node_modules` (necesita `dotenv`). `CMD ["node","simulator/simulator.js"]`. El simulador ya respeta `SKIP_AUTH=true` (`simulator.js:103`), así que no necesita Auth0.

### Frontend
- **`frontend/Dockerfile`** — multi-stage:
  - *build*: `node:20-alpine`, `npm ci`, `npm run build`. Recibe build-args: `VITE_DEMO_MODE=true`, `VITE_API_BASE_URL=/`, `VITE_SOCKET_URL=` (vacío → mismo origen). En modo demo los `VITE_AUTH0_*` no son necesarios.
  - *runtime*: `nginx:alpine`, copia `dist/` a `/usr/share/nginx/html`, copia `nginx.conf`.
- **`frontend/nginx.conf`** — server en `:80`:
  - `location / { try_files $uri /index.html; }` (SPA fallback).
  - `location /api/ { proxy_pass http://backend:3001; }`.
  - `location /socket.io/ { proxy_pass http://backend:3001; }` con headers de upgrade WebSocket (`Upgrade`, `Connection "upgrade"`, `proxy_http_version 1.1`).
- **`frontend/.dockerignore`** — `node_modules`, `dist`, `.env*`.

---

## Cambios mínimos en el frontend (modo demo)

El frontend hoy fuerza login Auth0 (`App.tsx:38`) y `DashboardPage.tsx` depende de `useAuth0()` (`DashboardPage.tsx:20,37`). Se introduce un flag de build `VITE_DEMO_MODE` y una pequeña abstracción de auth, sin tocar la lógica del dashboard:

1. **`frontend/src/hooks/useAppAuth.ts`** (nuevo) — abstracción de auth:
   - Si `import.meta.env.VITE_DEMO_MODE === 'true'`: devuelve `{ isAuthenticated: true, isLoading: false, getToken: async () => 'demo-token', user: { email: 'demo@local' }, logout: () => {} }` **sin** llamar `useAuth0()`.
   - Si no: delega en `useAuth0()` (token vía `getAccessTokenSilently`). El flag es constante en build, por lo que la llamada condicional al hook es estable entre renders (cumple las reglas de hooks).
2. **`frontend/src/App.tsx`** — usar `useAppAuth()`; en demo, no renderizar `Auth0Provider` (evita inicializar Auth0 con dominio vacío) y saltar la pantalla de login → renderizar `<DashboardPage/>`.
3. **`frontend/src/pages/DashboardPage.tsx`** — reemplazar `useAuth0()` por `useAppAuth()`; `setAccessToken('demo-token')` en demo en vez de `getAccessTokenSilently` (`DashboardPage.tsx:36-42`).
4. **`frontend/src/services/api.ts`** — sin cambio si se hornea `VITE_API_BASE_URL=/` (baseURL `/` → rutas relativas a través de Nginx). El interceptor (`api.ts:21`) seguirá funcionando con `getToken`.
5. **`frontend/src/hooks/useSocket.ts:28`** — cambiar fallback a `import.meta.env.VITE_SOCKET_URL || window.location.origin` para que el socket use el mismo origen (Nginx proxy) cuando la var esté vacía.

> Estos cambios preservan intacto el camino Auth0 real (con `VITE_DEMO_MODE` ausente/false).

---

## docker-compose.yml (estructura)

```yaml
services:
  db:
    image: postgres:16-alpine
    environment: [POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB=iot_dashboard]
    volumes: [pgdata:/var/lib/postgresql/data]
    networks: [backend-net]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $POSTGRES_USER -d iot_dashboard"]
      interval: 5s, timeout: 5s, retries: 10

  backend:
    build: ./backend
    environment: [DB_HOST=db, DB_PORT=5432, DB_USER, DB_PASSWORD, DB_NAME, PORT=3001, SKIP_AUTH=true, FRONTEND_URL=http://localhost:8080]
    networks: [backend-net, frontend-net]
    depends_on: { db: { condition: service_healthy } }
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:3001/health"]
      interval: 10s, timeout: 5s, retries: 5, start_period: 15s

  simulator:
    build: ./backend (Dockerfile del simulador)
    environment: [API_BASE_URL=http://backend:3001, SKIP_AUTH=true, NODO_IDS=<uuids fijos del seed>]
    networks: [backend-net]
    depends_on: { backend: { condition: service_healthy } }

  frontend:
    build:
      context: ./frontend
      args: [VITE_DEMO_MODE=true, VITE_API_BASE_URL=/, VITE_SOCKET_URL=]
    ports: ["8080:80"]
    networks: [frontend-net]
    depends_on: { backend: { condition: service_healthy } }

networks:
  frontend-net: { driver: bridge }
  backend-net:  { driver: bridge }
volumes:
  pgdata:
```

(Valores sensibles con defaults vía `${VAR:-default}` para que arranque sin `.env`.)

---

## Verificación (end-to-end)

1. **Arranque limpio**: desde la raíz, `docker compose down -v` y luego `docker compose up --build`. Confirmar que los 4 contenedores arrancan y `backend`/`db` pasan a estado `healthy`.
2. **Orden y resiliencia**: en los logs, verificar que `backend` espera a `db` healthy, corre migración + seed, y que `simulator` espera a `backend` healthy.
3. **Dashboard**: abrir `http://localhost:8080` → debe cargar SIN login y mostrar nodos seedeados; en ~5–10s las gráficas (línea en tiempo real, dona, barras) deben poblarse con datos del simulador vía WebSocket.
4. **Health checks**: `docker inspect --format '{{.State.Health.Status}}' <backend>` → `healthy`; `curl http://localhost:8080/api/nodos` (a través del proxy) → JSON con nodos.
5. **Aislamiento de red**: `docker compose exec frontend sh -c 'wget -qO- db:5432'` (o ping a `db`) debe **fallar** (frontend no está en `backend-net`); `docker compose exec backend sh -c 'pg_isready -h db'` debe **funcionar**.
6. **Persistencia**: `docker compose restart db` (o `down` sin `-v` y `up`) → los nodos seedeados y métricas previas siguen presentes (volumen `pgdata`).
7. **Auth0 real (opcional)**: con `SKIP_AUTH=false` y `VITE_DEMO_MODE` ausente + credenciales Auth0 en `.env`, el flujo de login original sigue operando.

---

## Notas / riesgos

- **Imagen del simulador**: lo más simple es reusar el `Dockerfile` del backend con un `command` distinto, o un Dockerfile dedicado en `simulator/`. Decidir en implementación (reusar reduce duplicación).
- **`migrate.ts` llama `pool.end()`** al terminar — correcto para procesos separados (migrate, seed e index corren como pasos secuenciales en el entrypoint, cada uno con su propio ciclo de pool si aplica; `index.ts` usa su propio pool de larga vida).
- **WebSocket por Nginx**: imprescindibles los headers de upgrade en `location /socket.io/`, de lo contrario el socket cae a polling o falla.
- **`VITE_*` se hornean en build**: por eso el proxy de Nginx (mismo origen) es clave — evita hornear `http://localhost:3001` y problemas de CORS.
