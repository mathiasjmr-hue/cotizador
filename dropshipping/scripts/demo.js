// Modo demo: arranca la plataforma con pagos simulados y datos de ejemplo para probarla de punta a punta.
// Uso: npm run demo            (reutiliza los datos de la demo anterior)
//      npm run demo -- --reset (borra la demo y empieza de cero)
// Los datos van en data/demo.db, separados de la base real. Nunca se cobra dinero.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../src/db.js';
import { createUser } from '../src/app.js';

if (process.env.NODE_ENV === 'production') {
  console.error('El modo demo no se puede usar en producción.');
  process.exit(1);
}

const here = path.dirname(fileURLToPath(import.meta.url));
const file = path.join(here, '..', 'data', 'demo.db');
if (process.argv.includes('--reset')) {
  for (const f of [file, `${file}-wal`, `${file}-shm`]) fs.rmSync(f, { force: true });
}

export const DEMO_PASSWORD = 'demo12345';
const ADMIN_PASSWORD = 'demo-admin-12345';

const db = openDb(file);
if (!db.prepare('SELECT 1 FROM users LIMIT 1').get()) {
  const now = Date.now();
  createUser(db, { email: 'admin@demo.py', password: ADMIN_PASSWORD, name: 'Administración', country: 'PY', role: 'admin' }, now);
  const prov = createUser(db, { email: 'proveedor@demo.py', password: DEMO_PASSWORD, name: 'Importadora Demo', country: 'PY', role: 'proveedor' }, now);
  const vend = createUser(db, { email: 'vendedor@demo.py', password: DEMO_PASSWORD, name: 'Vendedora Demo', country: 'AR', role: 'vendedor', storeName: 'Tienda Demo' }, now);

  // Identidad ya verificada y cuenta de cobro cargada, para poder probar los retiros sin pasos previos.
  const ready = db.prepare(
    `UPDATE users SET kyc_status = 'verificado', kyc_legal_name = ?, kyc_doc_type = 'CI', kyc_doc_number = ?, payout_method = ? WHERE id = ?`
  );
  ready.run('Importadora Demo S.A.', '80000000-1', 'Banco de prueba · cuenta 0000-0001', prov.id);
  ready.run('Vendedora Demo', '1234567', 'Banco de prueba · cuenta 0000-0002', vend.id);
  db.prepare(`UPDATE users SET kyc_status = 'verificado' WHERE role = 'admin'`).run();

  const addProduct = db.prepare(
    `INSERT INTO products (supplier_id, title, description, wholesale_pyg, shipping_pyg, stock, ships_to, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const products = [
    ['Termo de acero 1 L', 'Mantiene el agua fría 24 horas. Ideal para tereré.', 120000, 25000, 30, 'PY,AR,BR'],
    ['Auriculares inalámbricos', 'Bluetooth 5.3, estuche de carga, 20 horas de batería.', 90000, 20000, 50, '*'],
    ['Mochila urbana', 'Impermeable, con compartimento para notebook de 15".', 150000, 30000, 15, 'PY'],
  ].map((p) => Number(addProduct.run(prov.id, ...p, now).lastInsertRowid));

  // La tienda de la vendedora ya tiene dos productos publicados; el tercero queda en el catálogo para probar "Vender".
  const addListing = db.prepare('INSERT INTO listings (seller_id, product_id, retail_pyg, created_at) VALUES (?, ?, ?, ?)');
  addListing.run(vend.id, products[0], 249000, now);
  addListing.run(vend.id, products[1], 189000, now);

  // En la demo el dinero se libera apenas el comprador confirma la entrega (por defecto la garantía es de 7 días)
  // y el retiro mínimo es más bajo, para poder retirar después de una sola venta. Se cambian en Administración > Ajustes.
  const set = db.prepare('UPDATE settings SET value = ? WHERE key = ?');
  set.run('0', 'hold_days');
  set.run('50000', 'withdraw_min_pyg');
  console.log('Demo creada con datos de ejemplo.');
}
db.close();

const port = process.env.PORT ?? '3000';
Object.assign(process.env, { GATEWAY_SIMULATOR: '1', DB_FILE: file, PORT: port });

console.log(`
  Dropshipping PY · MODO DEMO (pagos simulados, no se cobra dinero)

  Abrí en el navegador:  http://localhost:${port}
  Tienda de ejemplo:     http://localhost:${port}/#/t/tienda-demo

  Cuentas de prueba:
    Vendedor       vendedor@demo.py    ${DEMO_PASSWORD}
    Proveedor      proveedor@demo.py   ${DEMO_PASSWORD}
    Administrador  admin@demo.py       ${ADMIN_PASSWORD}

  Para cerrar: Ctrl + C. Para empezar de cero: npm run demo -- --reset
`);

await import('../server.js');
