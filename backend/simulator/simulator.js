/**
 * Simulador de Tráfico IoT — Dashboard de Monitoreo de Energía
 * =============================================================
 * Emula contadores eléctricos solares enviando métricas ficticias
 * al backend cada 5 segundos vía HTTP POST.
 *
 * Uso:
 *   1. Copia .env.simulator.example a .env.simulator y configura las variables.
 *   2. node simulator/simulator.js
 *
 * IMPORTANTE: Necesita un token válido de Auth0 (Client Credentials Flow)
 * para pasar el middleware checkJwt del backend.
 */

const https = require("https");
const http = require("http");
require("dotenv").config({ path: "./simulator/.env.simulator" });

// ─── Configuración ────────────────────────────────────────────────────────────
const API_BASE_URL = process.env.API_BASE_URL || "http://localhost:3001";
const AUTH0_DOMAIN = process.env.AUTH0_DOMAIN || "";
const AUTH0_CLIENT_ID = process.env.AUTH0_CLIENT_ID || "";
const AUTH0_CLIENT_SECRET = process.env.AUTH0_CLIENT_SECRET || "";
const AUTH0_AUDIENCE = process.env.AUTH0_AUDIENCE || "";
const INTERVAL_MS = 5000; // 5 segundos

// IDs de nodos pre-existentes en la BD (deben crearse antes de correr el simulador)
// El simulador los lee de las variables de entorno o usa estos por defecto
const NODO_IDS = (process.env.NODO_IDS || "").split(",").filter(Boolean);

if (NODO_IDS.length === 0) {
  console.error(
    "❌ Error: Define NODO_IDS en simulator/.env.simulator (UUIDs separados por comas)",
  );
  process.exit(1);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Genera un número aleatorio entre min y max (inclusive) */
function randomBetween(min, max) {
  return Math.random() * (max - min) + min;
}

/** Selecciona un elemento aleatorio de un array */
function randomFrom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Genera una métrica ficticia de un nodo solar.
 * Simula distintos escenarios: operación normal, baja eficiencia y fallas.
 */
function generateMetrica(nodo_id) {
  const escenario = Math.random();

  if (escenario < 0.7) {
    // 70% — Operación normal
    return {
      nodo_id,
      vatios_generados: randomBetween(180, 450).toFixed(2),
      voltaje: randomBetween(220, 240).toFixed(2),
      status_code: 200,
      criticidad: "info",
      mensaje: `Generación óptima. Irradiancia: ${randomBetween(700, 1000).toFixed(0)} W/m²`,
    };
  } else if (escenario < 0.9) {
    // 20% — Baja eficiencia
    return {
      nodo_id,
      vatios_generados: randomBetween(50, 180).toFixed(2),
      voltaje: randomBetween(200, 220).toFixed(2),
      status_code: 400,
      criticidad: "warning",
      mensaje: `Baja eficiencia detectada. Posible sombra parcial o degradación de panel.`,
    };
  } else {
    // 10% — Falla crítica
    return {
      nodo_id,
      vatios_generados: 0,
      voltaje: randomBetween(0, 50).toFixed(2),
      status_code: 500,
      criticidad: "error",
      mensaje: `¡FALLA CRÍTICA! Inversor sin respuesta. Código interno: ERR-${Math.floor(randomBetween(1000, 9999))}`,
    };
  }
}

// ─── Auth0 Token Cache ─────────────────────────────────────────────────────────

let cachedToken = null;
let tokenExpiresAt = 0;

/**
 * Obtiene un Access Token de Auth0 usando Client Credentials Flow.
 * Cachea el token hasta que expire para no hacer una petición en cada ciclo.
 *
 * En desarrollo con SKIP_AUTH=true, retorna un token dummy ya que el backend
 * no valida el JWT. En producción, obtiene el token real de Auth0.
 */
async function getAuth0Token() {
  if (process.env.SKIP_AUTH === "true") {
    return "dev-skip-auth-token";
  }

  if (cachedToken && Date.now() < tokenExpiresAt) {
    return cachedToken;
  }

  console.log("[Auth0] Obteniendo nuevo token de acceso...");

  const body = JSON.stringify({
    client_id: AUTH0_CLIENT_ID,
    client_secret: AUTH0_CLIENT_SECRET,
    audience: AUTH0_AUDIENCE,
    grant_type: "client_credentials",
  });

  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: AUTH0_DOMAIN,
        path: "/oauth/token",
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
        },
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          try {
            const parsed = JSON.parse(data);
            if (parsed.access_token) {
              cachedToken = parsed.access_token;
              // Expirar 60 segundos antes para evitar tokens a punto de expirar
              tokenExpiresAt = Date.now() + (parsed.expires_in - 60) * 1000;
              console.log(
                "[Auth0] ✅ Token obtenido. Expira en:",
                parsed.expires_in,
                "segundos",
              );
              resolve(cachedToken);
            } else {
              reject(new Error(`Auth0 error: ${JSON.stringify(parsed)}`));
            }
          } catch (e) {
            reject(e);
          }
        });
      },
    );
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

// ─── HTTP POST al Backend ──────────────────────────────────────────────────────

/**
 * Envía una métrica al endpoint POST /api/metricas del backend.
 * Incluye el Bearer token de Auth0 en el header Authorization.
 */
async function sendMetrica(metrica) {
  const token = await getAuth0Token();
  const body = JSON.stringify(metrica);

  const url = new URL(`${API_BASE_URL}/api/metricas`);
  const isHttps = url.protocol === "https:";
  const transport = isHttps ? https : http;

  return new Promise((resolve, reject) => {
    const req = transport.request(
      {
        hostname: url.hostname,
        port: url.port || (isHttps ? 443 : 80),
        path: url.pathname,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
          Authorization: `Bearer ${token}`,
        },
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          if (res.statusCode === 201) {
            resolve(JSON.parse(data));
          } else {
            reject(new Error(`API respondió ${res.statusCode}: ${data}`));
          }
        });
      },
    );
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

// ─── Bucle Principal ───────────────────────────────────────────────────────────

console.log("╔════════════════════════════════════════════════╗");
console.log("║    Simulador IoT — Dashboard de Energía      ║");
console.log("╠════════════════════════════════════════════════╣");
console.log(`║  API:     ${API_BASE_URL.padEnd(37)}║`);
console.log(`║  Nodos:   ${String(NODO_IDS.length).padEnd(37)}║`);
console.log(
  `║  Intervalo: cada ${INTERVAL_MS / 1000}s                          ║`,
);
console.log("╚════════════════════════════════════════════════╝\n");

async function runSimulationCycle() {
  // Seleccionar un nodo aleatorio en cada ciclo
  const nodo_id = randomFrom(NODO_IDS);
  const metrica = generateMetrica(nodo_id);

  try {
    const response = await sendMetrica(metrica);
    const savedMetrica = response.data;
    const icon =
      savedMetrica.criticidad === "error"
        ? "🔴"
        : savedMetrica.criticidad === "warning"
          ? "🟡"
          : "🟢";

    console.log(
      `${icon} [${new Date().toLocaleTimeString()}] Nodo: ${nodo_id.substring(0, 8)}... | ` +
        `${savedMetrica.vatios_generados}W | ${savedMetrica.voltaje}V | ` +
        `HTTP ${savedMetrica.status_code} | ${savedMetrica.criticidad.toUpperCase()}`,
    );
  } catch (error) {
    console.error(
      `❌ [${new Date().toLocaleTimeString()}] Error enviando métrica:`,
      error.message,
    );
  }
}

// Ejecutar inmediatamente al iniciar, luego cada INTERVAL_MS
runSimulationCycle();
setInterval(runSimulationCycle, INTERVAL_MS);
