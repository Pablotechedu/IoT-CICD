# 📋 Documentación — Dashboard de Monitoreo de Energía IoT

## Universidad Galileo · Ing. Alejandro Córdova · 2026

---

## 1. ¿Qué construimos?

Un **Dashboard de Monitoreo de Energía Solar en Tiempo Real**. El sistema recibe datos de nodos solares ficticios cada 5 segundos, los guarda en PostgreSQL y los muestra instantáneamente en gráficas interactivas sin recargar la página.

**Stack tecnológico:**
| Área | Tecnología |
|------|-----------|
| Backend | Node.js + Express + TypeScript |
| Base de datos | PostgreSQL |
| Tiempo real | Socket.io |
| Autenticación | Auth0 (JWT) |
| Frontend | React + Vite + TypeScript |
| Estado global | Zustand |
| Peticiones HTTP | Axios (con interceptores) |
| Gráficas | Recharts |

---

## 2. Arquitectura del Backend (Clean Architecture)

El backend está dividido en **4 capas** que nunca se saltan. Cada capa solo puede comunicarse con la capa inmediatamente interior a ella:

```
┌─────────────────────────────────────────────┐
│         PRESENTACIÓN (Rutas + Controladores) │  ← Sabe de HTTP y Express
│  src/presentation/routes/                    │
│  src/presentation/controllers/               │
├─────────────────────────────────────────────┤
│         APLICACIÓN (Servicios)               │  ← Sabe de lógica de negocio
│  src/application/services/                   │
├─────────────────────────────────────────────┤
│         DOMINIO (Interfaces + Entidades)     │  ← No sabe de NADA exterior
│  src/domain/repositories/  (interfaces)      │
│  src/domain/entities/      (tipos TypeScript)│
├─────────────────────────────────────────────┤
│         INFRAESTRUCTURA (Repositorios + DB)  │  ← Sabe de PostgreSQL
│  src/infrastructure/repositories/            │
│  src/infrastructure/db/                      │
│  src/infrastructure/middleware/              │
└─────────────────────────────────────────────┘
```

**La Regla de Dependencia:** Las flechas de dependencia siempre apuntan hacia adentro (hacia el Dominio). El Dominio no importa nada de Express ni de PostgreSQL.

---

## 3. Preguntas del Catedrático — Respuestas Completas

### P1: ¿Por qué usaste el Patrón Repositorio?

**Respuesta corta:** Para abstraer la base de datos y poder cambiarla sin tocar la lógica de negocio.

**Explicación:**

En lugar de esto (acoplado, incorrecto):

```typescript
// ❌ MAL: El servicio habla directamente con PostgreSQL
class MetricaLogService {
  async createMetrica(data) {
    const result = await pool.query(
      // ← PostgreSQL hardcodeado
      "INSERT INTO metricas_log ...",
      [data.nodo_id, data.vatios],
    );
    return result.rows[0];
  }
}
```

Hacemos esto (desacoplado, correcto):

```typescript
// ✅ BIEN: El servicio solo conoce la interfaz (contrato)
class MetricaLogService {
  constructor(private repo: IMetricaLogRepository) {} // ← Solo la interfaz

  async createMetrica(data) {
    return this.repo.create(data); // No sabe si es Postgres, Mongo, etc.
  }
}
```

La interfaz `IMetricaLogRepository` es el **contrato**:

```typescript
// src/domain/repositories/IMetricaLogRepository.ts
interface IMetricaLogRepository {
  create(data: CreateMetricaLogDto): Promise<MetricaLog>;
  findMany(filters: MetricaLogFilters): Promise<MetricaLog[]>;
  // ...más métodos
}
```

`PostgresMetricaLogRepository` **cumple** ese contrato con SQL real. Si mañana usamos MongoDB, solo creamos `MongoMetricaLogRepository` que también cumpla el contrato — **sin tocar el servicio**.

---

### P2: ¿Cómo funciona la Regla de Dependencia?

**Respuesta corta:** La comunicación va de afuera hacia adentro. El Dominio no conoce a nadie.

```
Controlador → Servicio → Interfaz ← Repositorio
(sabe de    (sabe de   (solo el    (implementa
 Express)    negocio)   contrato)   el SQL)
```

Ejemplo real del proyecto:

- `MetricaLogController` conoce a `MetricaLogService` ✅
- `MetricaLogService` conoce a `IMetricaLogRepository` (interfaz) ✅
- `MetricaLogService` NO sabe que existe `pool.query` ni PostgreSQL ✅
- `MetricaLogService` NO sabe que existe `express` ni `req/res` ✅

Si abres `src/application/services/MetricaLogService.ts`, no encontrarás ni un solo `import` de `pg`, `express`, o Socket.io. Solo conoce las interfaces del Dominio.

---

### P3: ¿Cómo inyectaste las dependencias?

**Respuesta corta:** En los archivos de rutas, se construye la cadena completa antes de manejar peticiones.

```typescript
// src/presentation/routes/nodo.routes.ts

// PASO 1: Crear el repositorio (sabe de PostgreSQL)
const nodoRepository = new PostgresNodoRepository();

// PASO 2: Inyectar el repositorio en el servicio
// El servicio recibe el repositorio como parámetro — no lo crea él mismo
const nodoService = new NodoService(nodoRepository);

// PASO 3: Inyectar el servicio en el controlador
const nodoController = new NodoController(nodoService);
```

**¿Por qué es útil?** Si queremos cambiar de PostgreSQL a MongoDB, solo cambiamos la línea 1:

```typescript
const nodoRepository = new MongoNodoRepository(); // ← Una sola línea
```

El servicio y el controlador no cambian absolutamente nada.

---

### P4: ¿Por qué UUIDs en lugar de IDs autoincrementables?

Los IDs autoincrementables (`1, 2, 3, ...`) tienen problemas en producción:

1. **Límite de tamaño:** Un entero de 32 bits llega hasta ~2,147 millones. En sistemas IoT con millones de lecturas, esto puede agotarse.
2. **Predecibilidad:** Si el endpoint es `GET /api/nodos/5`, un atacante puede intentar `GET /api/nodos/1`, `GET /api/nodos/2`, etc. (enumeración de recursos).
3. **Fusión de bases de datos:** Si dos bases de datos tienen registros con `id=1`, ¿cuál prevalece? Con UUID v4 los IDs son únicos universalmente — nunca habrá colisión aunque se unan bases de datos de distintos servidores.

Los UUIDs en nuestro proyecto se generan automáticamente con `gen_random_uuid()` en PostgreSQL.

---

### P5: ¿Por qué Soft Deletes (borrado lógico)?

En lugar de `DELETE FROM nodos WHERE id = $1` (borra físicamente el registro), usaríamos una columna `deleted_at TIMESTAMP` y solo marcaríamos el registro como eliminado.

**¿Por qué es mala práctica el DELETE físico?**

1. **Pérdida de historial:** Si eliminas un nodo solar, también pierdes toda su historia de métricas. Eso rompe los reportes históricos.
2. **Datos huérfanos:** Si eliminas un nodo sin borrar sus métricas en cascada, quedan registros en `metricas_log` apuntando a un `nodo_id` que ya no existe.
3. **Auditoría:** En entornos corporativos, la ley puede requerir mantener registros por X años. El DELETE físico viola eso.
4. **Recuperación:** Con Soft Delete puedes "restaurar" un registro. Con DELETE físico es imposible (sin backups).

---

### P6: ¿Cómo aseguraste el WebSocket con Auth0?

El flujo es:

```
1. Usuario inicia sesión en el frontend con Auth0
2. Auth0 devuelve un JWT (JSON Web Token) firmado digitalmente
3. El frontend guarda ese JWT
4. Al conectar el WebSocket, el frontend envía el JWT en el handshake:
   socket = io(URL, { auth: { token: jwtToken } })
5. El backend intercepta ese handshake ANTES de aceptar la conexión
6. El backend verifica la firma del JWT contra las llaves públicas de Auth0
7. Si el JWT es válido → se acepta la conexión
8. Si el JWT es inválido o ausente → la conexión se rechaza (error 401)
```

El backend nunca guarda usuarios ni contraseñas. Auth0 es el único que sabe quién es cada usuario. El backend solo verifica "¿este ticket fue emitido por Auth0?".

---

### P7: ¿Cómo integraste Socket.io sin variables globales?

**La forma incorrecta (variable global):**

```typescript
// ❌ MAL — archivo global.ts
export const io = new SocketServer(server);
// Cualquier archivo puede importar esto y usarlo sin control
```

**La forma correcta del proyecto (inyección en Express):**

```typescript
// ✅ BIEN — src/index.ts
const io = new SocketServer(httpServer);
app.set('io', io); // Guardado en el ciclo de vida de Express

// ✅ BIEN — En cualquier controlador
async create(req, res) {
  const metrica = await this.service.createMetrica(data);
  const io = req.app.get('io'); // Se recupera sin variable global
  io.emit('nueva_metrica', metrica); // Se emite DESPUÉS de guardar en BD
}
```

Ventajas: es testeable, escalable (funciona con múltiples instancias del servidor), y el evento solo se emite si la persistencia en BD fue exitosa.

---

### P8: Librerías del Frontend y por qué

| Librería               | Uso             | ¿Por qué esta y no otra?                                                                                                        |
| ---------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Zustand**            | Estado global   | Mucho más simple que Redux. Sin boilerplate. Sin reducers, sin actions, sin dispatch.                                           |
| **Axios**              | Peticiones HTTP | Permite interceptores. El token JWT se inyecta automáticamente en cada petición sin que los componentes lo manejen manualmente. |
| **Socket.io Client**   | WebSockets      | Pares con el servidor. Maneja reconexión automática.                                                                            |
| **Recharts**           | Gráficas        | Basado en componentes React. Declarativo y con buen soporte TypeScript.                                                         |
| **Formik + Yup**       | Formularios     | Formik maneja el estado del formulario. Yup valida con esquemas. Evita el "código espagueti" de validaciones manuales.          |
| **@auth0/auth0-react** | Autenticación   | SDK oficial de Auth0. Provee `useAuth0()` hook con `getAccessTokenSilently()`.                                                  |

---

### P9: ¿Por qué repositorios separados (no monorepo)?

El catedrático pide repositorios separados por el **Principio de Mínima Exposición**:

- Un desarrollador frontend solo necesita acceder al código de React. No tiene por qué ver las variables de entorno del backend (`DATABASE_URL`, `AUTH0_CLIENT_SECRET`, etc.).
- Si frontend y backend están en el mismo repositorio, un accidente (push incorrecto, permisos mal configurados) podría exponer credenciales de la base de datos al equipo frontend.
- En empresas reales, el equipo de frontend y el de backend tienen repositorios, permisos de CI/CD y pipelines de deployment completamente separados.
- Además, permite que cada servicio tenga su propio ciclo de releases independiente.

---

## 4. Estructura de Archivos

```
Proyecto2/
├── backend/                    # Repositorio del servidor
│   ├── src/
│   │   ├── domain/             # Núcleo: interfaces y entidades TypeScript
│   │   │   ├── entities/       # Tipos: Nodo.ts, MetricaLog.ts
│   │   │   └── repositories/   # Contratos: INodoRepository, IMetricaLogRepository
│   │   ├── application/        # Lógica de negocio pura (sin SQL, sin Express)
│   │   │   └── services/       # NodoService.ts, MetricaLogService.ts
│   │   ├── infrastructure/     # Detalles técnicos (PostgreSQL, Auth0)
│   │   │   ├── db/             # pool.ts (conexión), migrate.ts (esquema)
│   │   │   ├── middleware/      # auth.middleware.ts (checkJwt)
│   │   │   └── repositories/   # PostgresNodoRepository, PostgresMetricaLogRepository
│   │   ├── presentation/       # API REST (HTTP)
│   │   │   ├── controllers/    # NodoController, MetricaLogController
│   │   │   └── routes/         # nodo.routes.ts, metrica.routes.ts
│   │   ├── config/             # env.ts (variables de entorno tipadas)
│   │   ├── app.ts              # Configuración de Express
│   │   └── index.ts            # Punto de entrada (Bootstrap)
│   └── simulator/              # Script IoT simulador de nodos
│       └── simulator.js        # Envía POST cada 5 segundos
│
└── frontend/                   # Repositorio del cliente web
    └── src/
        ├── components/
        │   ├── charts/         # LineChartRealTime, BarChartHistorico, DonutChartEstado
        │   └── tables/         # LogTable (con filtros)
        ├── hooks/              # useSocket.ts (gestión de WebSocket)
        ├── pages/              # DashboardPage.tsx (página principal)
        ├── services/           # api.ts (Axios con interceptores JWT)
        ├── store/              # dashboardStore.ts (Zustand)
        └── types/              # index.ts (tipos TypeScript compartidos)
```

---

## 5. Flujo de Datos Completo (De punta a punta)

```
Simulador (cada 5s)
    │
    │  POST /api/metricas  { nodo_id, vatios, voltaje, status_code }
    │  Header: Authorization: Bearer <JWT de Auth0>
    ▼
[checkJwt Middleware]  ← Verifica que el JWT sea válido
    │
    ▼
[MetricaLogController.create()]
    │  Llama al servicio con los datos del body
    ▼
[MetricaLogService.createMetrica()]
    │  Evalúa: ¿es alerta crítica? (status >= 400 o criticidad = 'error')
    │  Llama al repositorio para persistir
    ▼
[PostgresMetricaLogRepository.create()]
    │  Ejecuta: INSERT INTO metricas_log ...
    │  Retorna el registro guardado con timestamp de BD
    ▼
[MetricaLogController] ← Recibe la métrica guardada + flag esAlertaCritica
    │
    ├─ io.emit('nueva_metrica', metrica)    ← Siempre (después de guardar en BD)
    │
    └─ io.emit('alerta_critica', payload)   ← Solo si esAlertaCritica = true
         │
         ▼
   [Frontend — useSocket.ts]
         │
         ├─ 'nueva_metrica' → addMetricaReciente() → Zustand actualiza el store
         │                                         → LineChartRealTime se re-renderiza
         │
         └─ 'alerta_critica' → addAlertaCritica()  → Badge de alertas se actualiza
                             → fetch /api/metricas/estado-nodos → DonutChart se actualiza
```

---

## 6. Endpoints de la API

| Método | Ruta                               | Descripción                                   | Auth       |
| ------ | ---------------------------------- | --------------------------------------------- | ---------- |
| GET    | `/health`                          | Estado del servidor                           | ❌ Público |
| GET    | `/api/nodos`                       | Lista todos los nodos                         | ✅ JWT     |
| GET    | `/api/nodos/:id`                   | Busca nodo por UUID                           | ✅ JWT     |
| POST   | `/api/nodos`                       | Crea un nuevo nodo                            | ✅ JWT     |
| DELETE | `/api/nodos/:id`                   | Elimina un nodo                               | ✅ JWT     |
| POST   | `/api/metricas`                    | Registra una métrica (usada por el simulador) | ✅ JWT     |
| GET    | `/api/metricas`                    | Lista métricas con filtros                    | ✅ JWT     |
| GET    | `/api/metricas/recientes/:nodo_id` | Últimas métricas de un nodo (5 min)           | ✅ JWT     |
| GET    | `/api/metricas/agregada`           | Generación total por día o mes                | ✅ JWT     |
| GET    | `/api/metricas/estado-nodos`       | Estado actual de cada nodo                    | ✅ JWT     |

---

## 7. Esquema de la Base de Datos

```sql
-- Tabla de nodos solares
CREATE TABLE nodos (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre      VARCHAR(255) NOT NULL,
  ubicacion   VARCHAR(255) NOT NULL,
  version_fw  VARCHAR(50)  NOT NULL DEFAULT '1.0.0',
  created_at  TIMESTAMPTZ  DEFAULT NOW()
);

-- Tabla de métricas/logs
CREATE TABLE metricas_log (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  timestamp        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  nodo_id          UUID NOT NULL REFERENCES nodos(id),
  vatios_generados FLOAT NOT NULL,
  voltaje          FLOAT NOT NULL,
  status_code      INT NOT NULL,
  criticidad       VARCHAR(10) NOT NULL CHECK (criticidad IN ('info','warning','error')),
  mensaje          TEXT
);
-- Índice para acelerar consultas por nodo y tiempo (filtros del dashboard)
CREATE INDEX idx_metricas_nodo_timestamp ON metricas_log (nodo_id, timestamp DESC);
```

**¿Por qué UUID y no INTEGER?** Ver Pregunta P4 — los UUIDs son únicos universalmente y no tienen límite de tamaño.

---
