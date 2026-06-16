# Proyecto 2 – Dashboard de Monitoreo de Energía IoT
**Curso:** Desarrollo de Aplicaciones  
**Universidad:** Galileo  
**Catedrático:** Ing. Alejandro Córdova  
**Fecha:** 14 de abril de 2026  
**Alumno:** Pablo Aguilar

---

## Descripción del Proyecto

Se desarrolló un **Dashboard de Monitoreo de Energía IoT en Tiempo Real** que recibe datos de nodos solares ficticios a través de una API REST, los persiste en una base de datos PostgreSQL y notifica instantáneamente al Dashboard mediante WebSockets. La seguridad de toda la plataforma es delegada a **Auth0**.

---

## Arquitectura del Sistema

El sistema está compuesto por dos repositorios completamente independientes (Frontend y Backend), tal como lo exige una arquitectura moderna de microservicios.

El flujo de datos sigue el diagrama revisado en clase:

1. El **Frontend** (React) se autentica con **Auth0** y obtiene un token JWT.
2. El **Script Simulador** (Device) envía métricas reales con el token al **Backend**.
3. El **Backend** (Node.js / Express) valida el JWT, guarda los datos en **PostgreSQL** y dispara un evento al servidor de **WebSockets**.
4. El servidor de **WebSockets** (Socket.io) emite 2 eventos (`nueva_metrica`, `alerta_critica`) al **Frontend**.
5. El **Frontend** actualiza las gráficas y la tabla en **tiempo real**, sin necesidad de recargar la página.

---

## Stack Tecnológico

| Capa | Tecnología |
|---|---|
| Frontend | React + Vite + TypeScript |
| Estado Global | Zustand |
| HTTP Client | Axios (con interceptores JWT) |
| Formularios | Formik + Yup |
| Tiempo Real | Socket.io Client |
| Backend | Node.js + Express + TypeScript |
| Base de Datos | PostgreSQL |
| Autenticación | Auth0 (RS256 / JWKS) |
| WebSockets | Socket.io |
| Ejecución Dev | tsx |

---

## Repositorios de GitHub

- **Backend:** https://github.com/Pablotechedu/IoTbackend
- **Frontend:** https://github.com/Pablotechedu/IoTfrontend

> **Nota:** Los archivos `.env` con las credenciales reales **no están en GitHub** por seguridad. Se comparten por separado en Google Drive (ver link a continuación).

---

## Variables de Entorno (Google Drive)

Las credenciales reales del proyecto (tokens de Auth0, URL de base de datos, etc.) se encuentran en el siguiente Google Drive:

> **[INSERTAR LINK DE GOOGLE DRIVE AQUÍ]**

Los archivos incluidos son:

| Archivo | Descripción |
|---|---|
| `backend/.env` | Variables del servidor: DB, Auth0 Domain, Audience |
| `backend/simulator/.env.simulator` | Token M2M del simulador IoT para Auth0 |
| `frontend/.env` | Variables del cliente React: Auth0 Domain, Client ID |

---

## Instrucciones de Instalación

### Backend
```bash
cd backend
npm install
npm run migrate      # Crea las tablas en PostgreSQL
npm run dev          # Inicia el servidor en puerto 3001
```

### Simulador (en una terminal separada)
```bash
cd backend
node simulator/simulator.js  # Envía métricas cada 5 segundos
```

### Frontend
```bash
cd frontend
npm install
npm run dev          # Inicia el dashboard en puerto 5173
```

---

## Componentes del Dashboard

1. **Gráfica de Línea (Tiempo Real):** Evolución de vatios generados por nodo en los últimos 5 minutos. Se actualiza con cada evento WebSocket.
2. **Gráfica de Barras (Histórica):** Generación total comparada por día, calculada con agregación SQL en el backend.
3. **Gráfica de Dona (Estado):** Distribución de nodos según su estado: Online, Offline, Alerta.
4. **Tabla de Logs:** Historial detallado con filtros por rango de fechas (Hoy, Ayer, Mes), criticidad (Info, Warning, Error) y buscador por ID de nodo o ubicación.

---

## Puntos Técnicos Clave

- **Patrón Repositorio:** El backend usa interfaces (`INodoRepository`, `IMetricaLogRepository`) que desacoplan completamente la lógica de negocio de la base de datos. Si se cambiara PostgreSQL por MongoDB, solo habría que reemplazar el repositorio concreto.
- **Socket.io sin variables globales:** La instancia de Socket.io se inyecta en la aplicación Express (`app.set('io', io)`) y los controladores la recuperan con `req.app.get('io')`. Los eventos solo se emiten **después** de confirmar la escritura exitosa en la base de datos.
- **Seguridad Zero Trust:** Toda ruta HTTP está protegida con el middleware JWT de Auth0. Adicionalmente, el **handshake** de WebSocket valida la firma RS256 del token usando las llaves JWKS públicas de Auth0 antes de aceptar cualquier conexión.
