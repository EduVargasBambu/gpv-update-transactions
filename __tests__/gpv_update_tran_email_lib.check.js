// Run: node __tests__/gpv_update_tran_email_lib.check.js
const assert = require('assert');
let tpl;
global.define = (_, factory) => { tpl = factory(); };
require('../src/FileCabinet/SuiteScripts/Libs/gpv_update_tran_email_lib.js');

const ok = tpl.build({ id: 12, saved: 3, failed: [], link: 'https://x/y?a=1&b=2' });
assert.match(ok.subject, /completada: 3/);
assert.doesNotMatch(ok.body, /Transacciones con error/);
assert.match(ok.body, /href="https:\/\/x\/y\?a=1&#38;b=2"/);

// Errors are escaped and capped
const failed = Array.from({ length: 55 }, (_, i) => ({ tran: `Pago #${i}`, error: '<script>x</script>' }));
const bad = tpl.build({ id: 13, saved: 1, failed, filters: 'Tipo: Pago', link: 'u' });
assert.match(bad.subject, /1 actualizadas, 55 con error/);
assert.doesNotMatch(bad.body, /<script>/);
assert.strictEqual((bad.body.match(/Pago #/g) || []).length, tpl.MAX_ERRORS);
assert.match(bad.body, /Y 5 más/);

console.log('gpv_update_tran_email_lib: OK');
