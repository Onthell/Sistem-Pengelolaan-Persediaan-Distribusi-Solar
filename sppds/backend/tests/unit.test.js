const test = require('node:test');
const assert = require('node:assert/strict');

const { canTransition, assertTransition } = require('../src/helpers/statusTransitions');
const { getPasswordMinLength, validatePasswordPolicy } = require('../src/helpers/passwordPolicy');
const { calcSelisih } = require('../src/helpers/calcSelisih');

test('statusTransitions: allows valid transition', () => {
  assert.deepEqual(canTransition('pengiriman', 'belum_berangkat', 'dalam_perjalanan'), { ok: true });
  assert.equal(assertTransition('pengiriman', 'belum_berangkat', 'dalam_perjalanan'), null);
});

test('statusTransitions: rejects invalid transition', () => {
  const r = canTransition('pengiriman', 'belum_berangkat', 'tiba');
  assert.equal(r.ok, false);
  const err = assertTransition('pengiriman', 'belum_berangkat', 'tiba');
  assert.equal(err.error, 'INVALID_TRANSITION');
});

test('statusTransitions: same status is ok', () => {
  assert.deepEqual(canTransition('loading', 'proses', 'proses'), { ok: true, same: true });
});

test('statusTransitions: unknown entity does not block', () => {
  assert.deepEqual(canTransition('unknown_entity', 'a', 'b'), { ok: true });
});

test('passwordPolicy: min length from settings with floor', () => {
  assert.equal(getPasswordMinLength({ panjang_password_min: '8' }), 8);
  assert.equal(getPasswordMinLength({ panjang_password_min: '2' }), 4);
  assert.equal(getPasswordMinLength({}), 6);
});

test('passwordPolicy: rejects invalid passwords', () => {
  assert.equal(validatePasswordPolicy('', {}).ok, false);
  assert.equal(validatePasswordPolicy('abcdef', { minLength: 6 }).ok, false); // no number
  assert.equal(validatePasswordPolicy('123456', { minLength: 6 }).ok, false); // no letter
  assert.equal(validatePasswordPolicy('abc123', { username: 'abc123', minLength: 6 }).ok, false); // same as username
  assert.equal(validatePasswordPolicy(' Abc123 ', { minLength: 6 }).ok, false); // surrounding spaces
});

test('passwordPolicy: accepts valid password', () => {
  const r = validatePasswordPolicy('Abc12345', { minLength: 8, username: 'user1' });
  assert.equal(r.ok, true);
  assert.equal(r.value, 'Abc12345');
});

test('calcSelisih: within tolerance is normal', () => {
  const r = calcSelisih(1000, 1005, { selisih_toleransi_liter: '10', selisih_toleransi_persen: '0', selisih_wajib_alasan: '1' });
  assert.equal(r.selisih, 5);
  assert.equal(r.perluPenjelasan, false);
  assert.equal(r.status, 'normal');
});

test('calcSelisih: beyond tolerance needs explanation', () => {
  const r = calcSelisih(1000, 1025, { selisih_toleransi_liter: '10', selisih_toleransi_persen: '0', selisih_wajib_alasan: '1' }, '');
  assert.equal(r.selisih, 25);
  assert.equal(r.perluPenjelasan, true);
  assert.equal(r.status, 'perlu_penjelasan');
});

test('calcSelisih: beyond tolerance with reason is explained', () => {
  const r = calcSelisih(1000, 1025, { selisih_toleransi_liter: '10', selisih_toleransi_persen: '0', selisih_wajib_alasan: '1' }, 'Susut penguapan');
  assert.equal(r.status, 'dijelaskan');
});
