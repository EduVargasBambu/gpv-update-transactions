// Run: node __tests__/gpv_update_tran_lib.check.js
const assert = require('assert');
let lib;
global.define = (_, factory) => { lib = factory(); };
require('../src/FileCabinet/SuiteScripts/Libs/gpv_update_tran_lib.js');

const p = (o = {}) => ({ closed: false, allLocked: false, apLocked: false, arLocked: false, ...o });

// Period rules
assert.strictEqual(lib.isPeriodBlocked(p(), 'AP'), false);
assert.strictEqual(lib.isPeriodBlocked(p({ closed: 'T' }), 'AP'), true);
assert.strictEqual(lib.isPeriodBlocked(p({ allLocked: true }), 'AR'), true);
assert.strictEqual(lib.isPeriodBlocked(p({ apLocked: true }), 'AP'), true);
assert.strictEqual(lib.isPeriodBlocked(p({ apLocked: true }), 'AR'), false);
assert.strictEqual(lib.isPeriodBlocked(p({ arLocked: 'T' }), 'AR'), true);

// Split: busy ids dropped, blocked ones apart
const rows = [
  { id: '1', period: p() },
  { id: '2', period: p({ closed: true }) },
  { id: '3', period: p({ apLocked: 'T' }) },
  { id: '4', period: p() },
];
const { open, unavailable } = lib.splitRows(rows, 'VendPymt', new Set(['4']));
assert.deepStrictEqual(open.map((r) => r.id), ['1']);
assert.deepStrictEqual(unavailable.map((r) => r.id), ['2', '3']);

// Filters
assert.deepStrictEqual(lib.validateFilters({ typeKey: 'VendBill', startDate: new Date(2026, 0, 1), endDate: new Date(2026, 0, 31) }), []);
assert.strictEqual(lib.validateFilters({ typeKey: 'X', startDate: null, endDate: null }).length, 2);
assert.deepStrictEqual(lib.validateFilters({ typeKey: 'VendBill', startDate: new Date(2026, 1, 1), endDate: new Date(2026, 0, 1) }), ['La fecha inicial debe ser anterior o igual a la final.']);

// Percent
assert.strictEqual(lib.percent(0, 0), 0);
assert.strictEqual(lib.percent(1, 3), 33);
assert.strictEqual(lib.percent(3, 3), 100);

// Subsidiary: the chosen one, or the user's own
assert.strictEqual(lib.resolveSubsidiary('5', { subsidiary: 2 }), '5');
assert.strictEqual(lib.resolveSubsidiary('', { subsidiary: 2 }), '2');

console.log('gpv_update_tran_lib: OK');
