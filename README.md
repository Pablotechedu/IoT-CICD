# IoT Energy Monitoring Dashboard

Dashboard de monitoreo en tiempo real para nodos IoT de energía solar. Visualiza la
generación de vatios, el voltaje y las alertas críticas de cada nodo mediante gráficas
en vivo alimentadas por WebSockets.

La aplicación está totalmente dockerizada: con **un solo comando** se levantan los 4
servicios y el dashboard funciona de inmediato, sin necesidad de configuración ni de
credenciales de Auth0 (viene con un **modo demo** activado).

## Arquitectura

El sistema se compone de 4 contenedores orquestados con Docker Compose:

| Servicio    | Tecnología         | Rol                                                             |
|-------------|--------------------|----------------------------------------------------------------|
| `db`        | PostgreSQL 16      | Almacena nodos y el log de métricas. Volumen persistente.      |
| `backend`   | Node 20 + Express  | API REST + Socket.io. Ejecuta migraciones y seed al iniciar.   |
| `simulator` | Node 20            | Emula 4 nodos solares que envían métricas cada ~5 s.           |
| `frontend`  | React 19 + nginx   | SPA servida por nginx; hace de proxy inverso hacia el backend. |

**Redes:** `backend-net` (db ↔ backend ↔ simulator) y `frontend-net` (backend ↔ frontend).
El backend no expone puertos al host; se accede a través del proxy de nginx del frontend.

## Requisitos

- [Docker](https://docs.docker.com/get-docker/) y Docker Compose v2+

No se necesita Node, PostgreSQL ni ninguna otra dependencia instalada localmente:
todo corre dentro de contenedores.

## Cómo ejecutar

```bash
git clone git@github.com:Pablotechedu/IoT-CICD.git
cd IoT-CICD
git checkout feature/dockerizacion   # hasta que se fusione a main
docker compose up --build
```

Cuando todos los contenedores estén saludables, abre el dashboard en:

```
http://localhost:8080
```

El dashboard carga **sin login** (modo demo) y las gráficas se actualizan en vivo a
medida que el simulador genera métricas.

Para detener todo:

```bash
docker compose down        # detiene y elimina contenedores (conserva los datos)
docker compose down -v     # además elimina el volumen de la base de datos
```

## Configuración (opcional)

La aplicación funciona con valores por defecto, por lo que **no necesitas crear un
archivo `.env`**. Si deseas personalizar credenciales o el puerto, copia la plantilla:

```bash
cp .env.example .env
```

| Variable           | Por defecto      | Descripción                          |
|--------------------|------------------|--------------------------------------|
| `POSTGRES_USER`    | `iot_user`       | Usuario de PostgreSQL                |
| `POSTGRES_PASSWORD`| `iot_pass`       | Contraseña de PostgreSQL             |
| `POSTGRES_DB`      | `iot_dashboard`  | Nombre de la base de datos           |
| `FRONTEND_PORT`    | `8080`           | Puerto del dashboard en el host      |

### Modo demo vs. Auth0

Por defecto, `docker-compose.yml` corre con `SKIP_AUTH=true` (backend) y
`VITE_DEMO_MODE=true` (frontend), lo que omite Auth0 para una demo sin fricción. Para
usar autenticación real con Auth0, desactiva esos flags y define las variables
`AUTH0_*` / `VITE_AUTH0_*` (ver `.env.example`).

## Desarrollo local (sin Docker)

```bash
# Backend
cd backend && npm install && npm run dev

# Frontend (en otra terminal)
cd frontend && npm install && npm run dev
```

Scripts útiles del backend: `npm run db:migrate` (crea el esquema) y `npm run db:seed`
(inserta los 4 nodos de ejemplo).
