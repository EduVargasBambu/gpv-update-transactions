// Regenera las vistas previas del correo con la plantilla actual.
// Run: node docs/disenos/generar-correo.js
const fs = require('fs');
const path = require('path');
let tpl;
global.define = (_, factory) => { tpl = factory(); };
require('../../src/FileCabinet/SuiteScripts/Libs/gpv_update_tran_email_lib.js');

const filters = 'Tipo: Pago a proveedor · Fechas: 01/12/2026 a 22/12/2026';
const samples = {
  'correo-completada.html': { id: 57, saved: 24, failed: [], filters, link: '#' },
  'correo-con-errores.html': {
    id: 58,
    saved: 21,
    failed: [
      { tran: 'Pago a proveedor #PP-1043', error: 'USER_ERROR: El periodo contable está bloqueado para Cuentas por pagar.' },
      { tran: 'Pago a proveedor #PP-1051', error: 'RCRD_HAS_BEEN_CHANGED: El registro fue modificado por otro usuario.' },
    ],
    filters,
    link: '#',
  },
};
Object.entries(samples).forEach(([file, data]) => fs.writeFileSync(path.join(__dirname, file), tpl.build(data).body));
console.log('Vistas previas generadas en', __dirname);
