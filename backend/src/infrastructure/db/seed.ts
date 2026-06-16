import { pool } from './pool';

const NODOS = [
  {
    id: 'a1b2c3d4-e5f6-0001-0001-000000000001',
    nombre: 'Nodo Solar Norte',
    ubicacion: 'Zona Norte - Edificio A',
    version_fw: 'v2.1.0',
  },
  {
    id: 'a1b2c3d4-e5f6-0001-0001-000000000002',
    nombre: 'Nodo Solar Sur',
    ubicacion: 'Zona Sur - Edificio B',
    version_fw: 'v2.1.0',
  },
  {
    id: 'a1b2c3d4-e5f6-0001-0001-000000000003',
    nombre: 'Nodo Solar Este',
    ubicacion: 'Zona Este - Techo Principal',
    version_fw: 'v2.0.5',
  },
  {
    id: 'a1b2c3d4-e5f6-0001-0001-000000000004',
    nombre: 'Nodo Solar Oeste',
    ubicacion: 'Zona Oeste - Parking',
    version_fw: 'v2.0.5',
  },
];

async function seed(): Promise<void> {
  const client = await pool.connect();
  try {
    for (const nodo of NODOS) {
      await client.query(
        `INSERT INTO nodos (id, nombre, ubicacion, version_fw)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (id) DO NOTHING`,
        [nodo.id, nodo.nombre, nodo.ubicacion, nodo.version_fw]
      );
    }
    console.log(`[Seed] ✅ ${NODOS.length} nodos insertados/verificados correctamente.`);
  } catch (error) {
    console.error('[Seed] ❌ Error durante el seed:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
