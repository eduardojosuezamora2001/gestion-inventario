import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { pool } from './db.js'

const directory = new URL('../db/', import.meta.url)

try {
  const schema = await readFile(
    fileURLToPath(new URL('schema.sql', directory)),
    'utf8',
  )
  const seed = await readFile(
    fileURLToPath(new URL('seed.sql', directory)),
    'utf8',
  )

  await pool.query(schema)
  await pool.query(seed)
  console.log('Esquema creado y datos de demostración cargados.')
} catch (error) {
  console.error('No se pudo preparar la base de datos:', error)
  process.exitCode = 1
} finally {
  await pool.end()
}
