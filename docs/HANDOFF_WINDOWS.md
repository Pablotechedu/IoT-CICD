# Handoff: Dockerización IoT Energy Dashboard

> Pegar este documento al inicio de un nuevo chat en Windows. El plan está aprobado. Empieza la implementación directamente.

---

## Repositorio

```
git clone git@github.com:Pablotechedu/IoT-CICD.git
cd IoT-CICD
git checkout feature/dockerizacion
```

## Stack

- **Frontend**: React 19 + Vite + TypeScript + Auth0 + Socket.io-client — carpeta `frontend/`
- **Backend**: Express + TypeScript + PostgreSQL + Socket.io — carpeta `backend/`, puerto 3001, endpoint `/health` público
- **Simulador**: `backend/simulator/simulator.js`, soporta `SKIP_AUTH=true` y lee nodos de `NODO_IDS`

## Objetivo

`docker compose up --build` desde la raíz → 4 contenedores levantan, `http://localhost:8080` carga el dashboard con gráficas en vivo sin login, sin configuración previa.

---

## Arquitectura de contenedores

```
         host:8080
             │
      ┌──────▼───────┐      frontend-net
      │   frontend   │◄──────────────────┐
      │ (nginx:alpine)│                   │
      └──────┬───────┘                   │
  /api, /socket.io proxy                 │
             │                           │
      ┌──────▼───────┐           ┌───────┴──────┐
      │   backend    │ backend-  │  simulator   │
      │ (node:20)    │ net       │  (node:20)   │
      │  :3001       │◄──────────┤              │
      └──────┬───────┘           └──────────────┘
             │  backend-net
      ┌──────▼───────┐
      │      db      │  volumen: pgdata
      │ (postgres:16)│  puerto 5432 (no expuesto)
      └──────────────┘
```

- **frontend-net**: `frontend` + `backend`
- **backend-net**: `backend` + `db` + `simulator`
- El frontend NO tiene acceso directo a la DB (aislamiento requerido)

---

## Decisiones clave

| Decisión | Detalle |
|---|---|
| Auth demo | `SKIP_AUTH=true` por defecto; backend ya lo soporta. Auth0 real configurable vía `.env` |
| Frontend | Nginx + reverse proxy (mismo origen → sin CORS, sin URL horneada en build) |
| Datos en vivo | Simulador como 4to contenedor + seed de nodos al arrancar |
| Network isolation | `frontend` en `frontend-net` únicamente; `db` en `backend-net` únicamente |
| Health checks | `pg_isready` en db; `wget /health` en backend. `depends_on: service_healthy` en todos |

---

## UUIDs fijos del seed (usar exactamente estos)

```
a1b2c3d4-e5f6-0001-0001-000000000001  →  Nodo Solar Norte   (Zona Norte - Edificio A)
a1b2c3d4-e5f6-0001-0001-000000000002  →  Nodo Solar Sur     (Zona Sur - Edificio B)
a1b2c3d4-e5f6-0001-0001-000000000003  →  Nodo Solar Este    (Zona Este - Techo Principal)
a1b2c3d4-e5f6-0001-0001-000000000004  →  Nodo Solar Oeste   (Zona Oeste - Parking)
```

Estos UUIDs van también en `NODO_IDS` del simulador en `docker-compose.yml`.

---

## Archivos a crear (todos nuevos salvo donde se indica)

### Raíz
- **`docker-compose.yml`** — 4 servicios, 2 redes bridge, 1 volumen
- **`.env.example`** — defaults de demo (sin Auth0)

### Backend
- **`backend/Dockerfile`** — multi-stage: build con `tsc` → runtime `node:20-alpine`
- **`backend/docker-entrypoint.sh`** — `node migrate.js` → `node seed.js` → `node index.js`
- **`backend/.dockerignore`** — `node_modules`, `dist`, `.env*`, `simulator/.env*`
- **`backend/src/infrastructure/db/seed.ts`** — 4 nodos con UUIDs fijos, `ON CONFLICT DO NOTHING`

### Simulador
- **`backend/simulator/Dockerfile`** — `node:20-alpine`, `CMD ["node","simulator/simulator.js"]`
  - Build context: `./backend`, dockerfile: `simulator/Dockerfile`

### Frontend
- **`frontend/Dockerfile`** — multi-stage: build Vite → runtime `nginx:alpine`
  - Build args: `VITE_DEMO_MODE=true`, `VITE_API_BASE_URL=/`, `VITE_SOCKET_URL=`
- **`frontend/nginx.conf`** — SPA fallback + proxy `/api/` y `/socket.io/` a `backend:3001` con headers WebSocket
- **`frontend/.dockerignore`** — `node_modules`, `dist`, `.env*`

### Cambios de código frontend (mínimos)
- **`frontend/src/hooks/useAppAuth.ts`** (nuevo) — si `VITE_DEMO_MODE=true`: devuelve `{ isAuthenticated: true, isLoading: false, getToken: async () => 'demo-token', user: { email: 'demo@local' }, logout: () => {} }` sin llamar `useAuth0()`; si no: delega en `useAuth0()`
- **`frontend/src/App.tsx`** (modificar) — si demo mode: renderizar `<DashboardPage/>` directamente sin `Auth0Provider`. Si no: comportamiento actual.
- **`frontend/src/pages/DashboardPage.tsx`** (modificar) — reemplazar `useAuth0()` por `useAppAuth()`; `getToken()` en vez de `getAccessTokenSilently()`
- **`frontend/src/hooks/useSocket.ts`** (modificar, línea 28) — cambiar fallback de `'http://localhost:3001'` a `window.location.origin`

---

## docker-compose.yml (estructura de referencia)

```yaml
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: ${POSTGRES_USER:-iot_user}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-iot_pass}
      POSTGRES_DB: ${POSTGRES_DB:-iot_dashboard}
    volumes: [pgdata:/var/lib/postgresql/data]
    networks: [backend-net]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER:-iot_user} -d ${POSTGRES_DB:-iot_dashboard}"]
      interval: 5s
      timeout: 5s
      retries: 10

  backend:
    build: ./backend
    environment:
      DB_HOST: db
      DB_PORT: 5432
      DB_USER: ${POSTGRES_USER:-iot_user}
      DB_PASSWORD: ${POSTGRES_PASSWORD:-iot_pass}
      DB_NAME: ${POSTGRES_DB:-iot_dashboard}
      PORT: 3001
      SKIP_AUTH: "true"
      FRONTEND_URL: http://localhost:8080
    networks: [backend-net, frontend-net]
    depends_on:
      db: { condition: service_healthy }
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:3001/health"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 15s

  simulator:
    build:
      context: ./backend
      dockerfile: simulator/Dockerfile
    environment:
      API_BASE_URL: http://backend:3001
      SKIP_AUTH: "true"
      NODO_IDS: "a1b2c3d4-e5f6-0001-0001-000000000001,a1b2c3d4-e5f6-0001-0001-000000000002,a1b2c3d4-e5f6-0001-0001-000000000003,a1b2c3d4-e5f6-0001-0001-000000000004"
    networks: [backend-net]
    depends_on:
      backend: { condition: service_healthy }

  frontend:
    build:
      context: ./frontend
      args:
        VITE_DEMO_MODE: "true"
        VITE_API_BASE_URL: "/"
        VITE_SOCKET_URL: ""
    ports: ["${FRONTEND_PORT:-8080}:80"]
    networks: [frontend-net]
    depends_on:
      backend: { condition: service_healthy }

networks:
  frontend-net:
    driver: bridge
  backend-net:
    driver: bridge

volumes:
  pgdata:
```

---

## Verificación final

```bash
# Arranque limpio
docker compose down -v
docker compose up --build

# Dashboard accesible
open http://localhost:8080          # debe cargar sin login

# Health checks
docker inspect --format '{{.State.Health.Status}}' $(docker compose ps -q backend)
curl http://localhost:8080/api/nodos   # JSON con 4 nodos

# Aislamiento de red (frontend NO debe alcanzar db)
docker compose exec frontend sh -c 'wget -qO- db:5432' 2>&1   # debe FALLAR
docker compose exec backend sh -c 'pg_isready -h db'            # debe OK

# Persistencia
docker compose restart db
curl http://localhost:8080/api/nodos   # nodos siguen presentes
```

En ~10s las gráficas deben poblarse con datos del simulador vía WebSocket.
