# Dockerización — IoT Energy Dashboard

## Contexto y Objetivos

La dockerización transforma el proyecto en una solución de **"cero configuraciones"**: cualquier persona clona el repositorio y con un único comando `docker compose up --build` obtiene el sistema completo funcionando localmente. No se requiere instalar Node.js, PostgreSQL ni configurar variables de entorno.

**Objetivos cumplidos:**
- Entorno reproducible e independiente del sistema operativo del desarrollador
- Aislamiento de redes entre servicios (frontend sin acceso directo a la base de datos)
- Migración y seed de datos automáticos al arrancar
- Datos en vivo desde el primer momento (simulador incluido)
- Modo demo por defecto (sin Auth0 requerido); Auth0 real configurable vía variables de entorno

---

## Arquitectura de Contenedores

```
         host:8080
             │
      ┌──────▼───────┐      frontend-net (bridge)
      │   frontend   │◄──────────────────────────┐
      │ (nginx:alpine)│                            │
      └──────┬───────┘                            │
  /api, /socket.io                                │
  → proxy_pass http://backend:3001                │
             │                                    │
      ┌──────▼───────┐  backend-net     ┌─────────┴────┐
      │   backend    │  (bridge)        │  simulator   │
      │ (node:20)    │◄─────────────────┤  (node:20)   │
      │  puerto 3001 │                  └──────────────┘
      └──────┬───────┘
             │  backend-net
      ┌──────▼───────┐
      │      db      │  volumen persistente: pgdata
      │ (postgres:16)│  puerto 5432 (no expuesto al host)
      └──────────────┘
```

| Servicio | Imagen base | Red(es) | Puerto host |
|---|---|---|---|
| `frontend` | nginx:alpine | frontend-net | 8080 |
| `backend` | node:20-alpine | frontend-net, backend-net | — |
| `db` | postgres:16-alpine | backend-net | — |
| `simulator` | node:20-alpine | backend-net | — |

**Principio de aislamiento:** El servicio `frontend` únicamente pertenece a `frontend-net`. La base de datos únicamente pertenece a `backend-net`. El `backend` es el único servicio en ambas redes, actuando como puente. Esto garantiza que el frontend nunca puede alcanzar directamente la base de datos.

---

## Variables de Entorno

### Base de datos (`db`)

| Variable | Default demo | Descripción |
|---|---|---|
| `POSTGRES_USER` | `iot_user` | Usuario de PostgreSQL |
| `POSTGRES_PASSWORD` | `iot_pass` | Contraseña |
| `POSTGRES_DB` | `iot_dashboard` | Nombre de la base de datos |

### Backend

| Variable | Default demo | Descripción |
|---|---|---|
| `DB_HOST` | `db` | Hostname del contenedor de base de datos |
| `DB_PORT` | `5432` | Puerto de PostgreSQL |
| `DB_USER` | `iot_user` | Debe coincidir con `POSTGRES_USER` |
| `DB_PASSWORD` | `iot_pass` | Debe coincidir con `POSTGRES_PASSWORD` |
| `DB_NAME` | `iot_dashboard` | Debe coincidir con `POSTGRES_DB` |
| `PORT` | `3001` | Puerto donde escucha el backend |
| `SKIP_AUTH` | `true` | Omite validación JWT (modo demo) |
| `FRONTEND_URL` | `http://localhost:8080` | Origen permitido por CORS |

### Simulador

| Variable | Default demo | Descripción |
|---|---|---|
| `API_BASE_URL` | `http://backend:3001` | URL del backend dentro de la red Docker |
| `SKIP_AUTH` | `true` | Usa token dummy en vez de Auth0 |
| `NODO_IDS` | *(4 UUIDs fijos)* | IDs de los nodos seedeados en la BD |

### Frontend (build args de Vite)

| Variable | Valor Docker | Descripción |
|---|---|---|
| `VITE_DEMO_MODE` | `true` | Activa modo demo (sin Auth0) |
| `VITE_API_BASE_URL` | `/` | Rutas relativas → Nginx hace proxy |
| `VITE_SOCKET_URL` | *(vacío)* | Socket usa `window.location.origin` |

---

## Archivos Creados

### Raíz del proyecto

| Archivo | Propósito |
|---|---|
| `docker-compose.yml` | Orquestación de los 4 servicios, redes y volúmenes |
| `.env.example` | Plantilla de variables de entorno con valores demo |

### Backend

| Archivo | Propósito |
|---|---|
| `backend/Dockerfile` | Build multi-stage: compilación TypeScript → imagen runtime mínima |
| `backend/docker-entrypoint.sh` | Ejecuta migración → seed → servidor al iniciar el contenedor |
| `backend/.dockerignore` | Excluye `node_modules`, `dist` y archivos `.env` del contexto de build |
| `backend/src/infrastructure/db/seed.ts` | Inserta 4 nodos con UUIDs fijos de forma idempotente |

#### Nodos del seed

| UUID | Nombre | Ubicación |
|---|---|---|
| `a1b2c3d4-e5f6-0001-0001-000000000001` | Nodo Solar Norte | Zona Norte - Edificio A |
| `a1b2c3d4-e5f6-0001-0001-000000000002` | Nodo Solar Sur | Zona Sur - Edificio B |
| `a1b2c3d4-e5f6-0001-0001-000000000003` | Nodo Solar Este | Zona Este - Techo Principal |
| `a1b2c3d4-e5f6-0001-0001-000000000004` | Nodo Solar Oeste | Zona Oeste - Parking |

### Simulador

| Archivo | Propósito |
|---|---|
| `backend/simulator/Dockerfile` | Imagen standalone del simulador basada en `node:20-alpine` |

### Frontend

| Archivo | Propósito |
|---|---|
| `frontend/Dockerfile` | Build multi-stage: Vite build → Nginx con archivos estáticos |
| `frontend/nginx.conf` | Servidor Nginx: SPA fallback + proxy `/api/` y `/socket.io/` al backend |
| `frontend/.dockerignore` | Excluye `node_modules`, `dist` y `.env` del contexto de build |

### Cambios de código frontend (modo demo)

| Archivo | Cambio |
|---|---|
| `frontend/src/hooks/useAppAuth.ts` | Nuevo hook: abstrae Auth0; en demo devuelve auth falso sin inicializar Auth0 |
| `frontend/src/App.tsx` | En demo mode: renderiza `<DashboardPage/>` directamente sin `Auth0Provider` |
| `frontend/src/pages/DashboardPage.tsx` | Reemplaza `useAuth0()` por `useAppAuth()`; token `'demo-token'` en demo |
| `frontend/src/hooks/useSocket.ts` | Línea 28: fallback de `'http://localhost:3001'` a `window.location.origin` |

---

## Instrucciones de Uso

### Requisitos

- Docker Desktop (Mac/Windows/Linux) — única dependencia

### Arranque

```bash
# Desde la raíz del repositorio
docker compose up --build
```

El orden de arranque es automático:
1. `db` arranca y pasa health check (`pg_isready`)
2. `backend` ejecuta migración + seed → arranca Express → pasa health check (`/health`)
3. `simulator` y `frontend` arrancan en paralelo una vez el backend está healthy

Dashboard disponible en: **http://localhost:8080**

### Detener y limpiar

```bash
# Detener sin borrar datos
docker compose down

# Detener y borrar volumen (datos de BD se pierden)
docker compose down -v

# Rebuild completo desde cero
docker compose down -v && docker compose up --build
```

---

## Activar Auth0 Real

Para usar Auth0 real en vez del modo demo:

1. Copiar `.env.example` a `.env`
2. Completar las variables de Auth0:
   ```
   SKIP_AUTH=false
   AUTH0_DOMAIN=tu-tenant.auth0.com
   AUTH0_AUDIENCE=https://tu-api
   AUTH0_CLIENT_ID=...
   AUTH0_CLIENT_SECRET=...
   ```
3. En `docker-compose.yml`, cambiar los build args del frontend:
   ```yaml
   args:
     VITE_DEMO_MODE: "false"
     VITE_AUTH0_DOMAIN: "${AUTH0_DOMAIN}"
     VITE_AUTH0_CLIENT_ID: "${AUTH0_CLIENT_ID}"
     VITE_AUTH0_AUDIENCE: "${AUTH0_AUDIENCE}"
   ```
4. Reconstruir: `docker compose up --build`

---

## Checklist de Verificación

```bash
# 1. Los 4 contenedores están corriendo
docker compose ps

# 2. Backend y DB tienen estado "healthy"
docker inspect --format '{{.Name}} → {{.State.Health.Status}}' \
  $(docker compose ps -q backend) $(docker compose ps -q db)

# 3. Dashboard carga sin login
curl -s -o /dev/null -w "%{http_code}" http://localhost:8080   # 200

# 4. API accesible a través del proxy de Nginx
curl http://localhost:8080/api/nodos   # JSON con 4 nodos

# 5. Aislamiento de red (el frontend NO puede alcanzar la DB)
docker compose exec frontend sh -c 'wget -qO- db:5432 2>&1'   # Connection refused / bad address

# 6. Backend sí puede alcanzar la DB
docker compose exec backend sh -c 'wget -qO- http://localhost:3001/health'   # {"status":"OK"...}

# 7. Datos en vivo: abrir http://localhost:8080 y esperar ~10s
#    Las gráficas de línea deben actualizarse automáticamente vía WebSocket

# 8. Persistencia: reiniciar DB y verificar que los datos siguen
docker compose restart db
curl http://localhost:8080/api/nodos   # mismo resultado
```
