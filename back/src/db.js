import 'dotenv/config'
import pg from 'pg'

const { Pool } = pg

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL es obligatorio. Configura back/.env.')
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  application_name: 'gestion-inventario',
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
})

pool.on('error', (error) => {
  console.error('Error inesperado en una conexión inactiva de PostgreSQL:', error)
})
