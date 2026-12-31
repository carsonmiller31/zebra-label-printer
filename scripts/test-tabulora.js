'use strict';
/*
 * Pasting a Tabulora count into the Bottle Label tab.
 *
 *     node scripts/test-tabulora.js
 */
const assert = require('assert');
const Tabulora = require('../public/bottle/tabulora.js');

const bottle = (over) => ({
  bottle: 1, lot: 'A24C871', expiration: '2027-03-31', serial: '100000482913',
  gtin: '00368180518019', packaged: null, barcode: '0100368180518019', ...over,
});
const count = (over) => JSON.stringify({
  format: 'tabulora.count', version: 1, recordId: 'abc123',
  capturedAt: '2026-11-03T15:00:00.000Z', voided: false,
  rxNumber: '4471882', quantity: 90,
  drug: {
    name: 'Atorvastatin Calcium', genericName: 'Atorvastatin', strength: 'Atorvastatin 20 mg',
    form: 'TABLET', manufacturer: 'Lupin Pharmaceuticals',
  },
  ndcs: [{ ndc: '68180-518-01', ndc11: '68180051801', quantity: 90, bottles: [bottle()] }],
  ...over,
}, null, 2);

const one = Tabulora.read(count());
assert.deepStrictEqual(one.drug, {
  name: 'Atorvastatin Calcium', ingredient: 'Atorvastatin', generic: '', strength: '20 mg', form: 'Tablet',
  labeler: 'Lupin Pharmaceuticals',
});
assert.deepStrictEqual(one.entries, [{
  ndc: '68180-518-01', lot: 'A24C871', exp: '03/31/2027', serial: '100000482913', qty: '90', shared: null,
}]);

// Two bottles under one NDC: two labels to choose from, no invented quantity.
const two = Tabulora.read(count({
  ndcs: [{ ndc: '68180-518-01', ndc11: '68180051801', quantity: 90, bottles: [bottle(), bottle({ bottle: 2, lot: 'B1' })] }],
}));
assert.deepStrictEqual(two.entries.map((e) => [e.lot, e.qty]), [['A24C871', ''], ['B1', '']]);

// No printed NDC: the bottle's GTIN settles it. Nothing recorded stays empty.
const bare = Tabulora.read(count({
  ndcs: [{ ndc: null, ndc11: null, quantity: 90, bottles: [bottle({ gtin: '00368180518013', lot: null, expiration: null, serial: null })] }],
}));
assert.deepStrictEqual(bare.entries[0], { ndc: '6818051801', lot: '', exp: '', serial: '', qty: '90', shared: null });

// The FDA naming a different drug for the NDC is flagged; a brand isn't.
assert.ok(Tabulora.differs(one.drug, { name: 'Lisinopril and Hydrochlorothiazide' }));
assert.ok(!Tabulora.differs(one.drug, { name: 'Lipitor', generic: 'atorvastatin calcium' }));
assert.ok(!Tabulora.differs(one.drug, { name: 'Atorvastatin Calcium' }));

assert.ok(Tabulora.looksLike(count()));
assert.ok(!Tabulora.looksLike('0093-7180-56'));
assert.ok(Tabulora.read(count().slice(0, 80)).error);
assert.ok(Tabulora.read(count({ version: 2 })).error);
console.log('Tabulora paste: all passed');
