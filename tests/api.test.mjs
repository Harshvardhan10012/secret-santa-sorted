import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../src/core.mjs';
import { memoryStore } from '../src/store-memory.mjs';

function client() {
  const store = memoryStore();
  return (method, path, body, headers = {}) =>
    handle({ method, path, headers, body: body ? JSON.stringify(body) : undefined, store });
}

test('full flow: create, join, exclude, draw, reveal, gift ready', async () => {
  const call = client();
  const created = await call('POST', '/api/groups', { name: 'Hostel C', organiserName: 'Priya', budget: '₹500', exchangeDate: '2026-12-25', wishlist: 'Books' });
  assert.equal(created.status, 200);
  const { groupId, adminToken } = created.body;
  const admin = { 'x-admin-token': adminToken };
  const people = { Priya: created.body };

  for (const name of ['Rahul', 'Ananya', 'Kabir', 'Meera']) {
    const r = await call('POST', `/api/groups/${groupId}/members`, { name, wishlist: `${name} likes tea` });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    people[name] = r.body;
  }
  const dup = await call('POST', `/api/groups/${groupId}/members`, { name: 'rahul' });
  assert.equal(dup.status, 409);

  const pub = await call('GET', `/api/groups/${groupId}`);
  assert.equal(pub.body.members.length, 5);
  assert.ok(!JSON.stringify(pub.body).includes('tea'), 'public view hides wishlists');
  assert.ok(!JSON.stringify(pub.body).includes('Hash'), 'public view hides token hashes');

  // non-admin cannot draw
  assert.equal((await call('POST', `/api/groups/${groupId}/draw`, null, { 'x-admin-token': 'nope' })).status, 403);

  const ex = await call('PUT', `/api/groups/${groupId}/exclusions`, { exclusions: [[people.Rahul.memberId, people.Ananya.memberId]] }, admin);
  assert.equal(ex.status, 200);

  assert.equal((await call('POST', `/api/groups/${groupId}/draw`, null, admin)).status, 200);
  assert.equal((await call('POST', `/api/groups/${groupId}/draw`, null, admin)).status, 409, 'cannot draw twice');
  assert.equal((await call('POST', `/api/groups/${groupId}/members`, { name: 'Late' })).status, 409, 'no joining after draw');

  const receivers = [];
  for (const [name, p] of Object.entries(people)) {
    const me = await call('GET', `/api/groups/${groupId}/me`, null, { 'x-member': `${p.memberId}.${p.memberToken}` });
    assert.equal(me.status, 200);
    assert.equal(me.body.me.name, name);
    assert.ok(me.body.receiver, 'has a match');
    assert.notEqual(me.body.receiver.name, name);
    if (name === 'Rahul') assert.notEqual(me.body.receiver.name, 'Ananya');
    if (name === 'Ananya') assert.notEqual(me.body.receiver.name, 'Rahul');
    receivers.push(me.body.receiver.name);
  }
  assert.deepEqual(receivers.sort(), Object.keys(people).sort());

  // the organiser view never reveals pairs
  const adminView = await call('GET', `/api/groups/${groupId}/admin`, null, admin);
  assert.ok(!JSON.stringify(adminView.body).includes('receiver'));

  const ready = await call('PUT', `/api/groups/${groupId}/me`, { giftReady: true }, { 'x-member': `${people.Kabir.memberId}.${people.Kabir.memberToken}` });
  assert.equal(ready.body.group.giftsReady, 1);

  // wrong token for a real member is rejected
  const bad = await call('GET', `/api/groups/${groupId}/me`, null, { 'x-member': `${people.Kabir.memberId}.wrong` });
  assert.equal(bad.status, 403);

  // reset clears the draw
  assert.equal((await call('POST', `/api/groups/${groupId}/reset`, null, admin)).status, 200);
  const after = await call('GET', `/api/groups/${groupId}/me`, null, { 'x-member': `${people.Kabir.memberId}.${people.Kabir.memberToken}` });
  assert.equal(after.body.receiver, null);
});

test('validation errors are friendly', async () => {
  const call = client();
  assert.equal((await call('POST', '/api/groups', { organiserName: 'X' })).status, 400);
  assert.equal((await call('POST', '/api/groups', { name: 'G', organiserName: 'X', exchangeDate: '25/12' })).status, 400);
  assert.equal((await call('GET', '/api/groups/doesnotexist')).status, 404);
  const g = await call('POST', '/api/groups', { name: 'G', organiserName: 'X' });
  const r = await call('POST', `/api/groups/${g.body.groupId}/draw`, null, { 'x-admin-token': g.body.adminToken });
  assert.equal(r.status, 409, 'needs 3 people');
});

test('impossible exclusions give a clear error', async () => {
  const call = client();
  const g = await call('POST', '/api/groups', { name: 'G', organiserName: 'A' });
  const { groupId, adminToken, memberId: a } = g.body;
  const b = (await call('POST', `/api/groups/${groupId}/members`, { name: 'B' })).body.memberId;
  const c = (await call('POST', `/api/groups/${groupId}/members`, { name: 'C' })).body.memberId;
  const admin = { 'x-admin-token': adminToken };
  await call('PUT', `/api/groups/${groupId}/exclusions`, { exclusions: [[a, b], [a, c]] }, admin);
  const r = await call('POST', `/api/groups/${groupId}/draw`, null, admin);
  assert.equal(r.status, 409);
  assert.match(r.body.error, /exclusions/);
});
