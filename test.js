process.env.DATA_FILE = require('path').join(require('os').tmpdir(), 'statesync-test-' + process.pid + '.json');
const test = require('node:test'),
    assert = require('node:assert/strict'),
    E = require('./public/engine.js'),
    { start } = require('./server.js');
let srv, base;
const post = async (p, b, t) => (await fetch(base + p + (t ? '?token=' + t : ''), {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b)
})).json();
const get = async (p, t) => (await fetch(base + p + '?token=' + t)).json();
test.before(async () => {
    srv = await start(0);
    base = 'http://localhost:' + srv.address().port;
});
test.after(() => srv.close());
test('permissions are enforced on the server, not the UI', async () => {
    const A = await post('/api/space', { name: 'Laptop A' }),
        codes = (await get('/api/state', A.token)).codes;
    const B = await post('/api/join', { code: codes.editor, name: 'Tablet B' }),
        C = await post('/api/join', { code: codes.viewer, name: 'Phone C' });
    assert.deepEqual([A.role, B.role, C.role], ['owner', 'editor', 'viewer']);
    const hl = d => E.next('', d);
    assert.equal((await post('/api/push', { changes: [{ k: 'title', x: 'nope', hlc: hl(C.dev), base: '' }] }, C.token)).denied.length, 1, 'viewer blocked');
    assert.equal((await post('/api/push', { changes: [{ k: 'pub', x: 3, hlc: hl(B.dev), base: '' }] }, B.token)).denied.length, 1, 'editor cannot go live');
    assert.equal((await post('/api/push', { changes: [{ k: 'pub', x: 3, hlc: hl(A.dev), base: '' }] }, A.token)).applied[0], 'pub', 'owner can');
});
test('concurrent edits: same field conflicts (newer wins), different widgets merge cleanly', async () => {
    const A = await post('/api/space', { name: 'A' }),
        codes = (await get('/api/state', A.token)).codes,
        B = await post('/api/join', { code: codes.editor, name: 'B' });
    const seed = (await get('/api/state', A.token)).fields.title.hlc;
    const ha = E.next('', A.dev);
    await new Promise(r => setTimeout(r, 5));
    const hb = E.next('', B.dev);
    await post('/api/push', { changes: [{ k: 'title', x: 'From A', hlc: ha, base: seed }, { k: 'w.w3', x: true, hlc: ha, base: seed }] }, A.token);
    const r = await post('/api/push', { changes: [{ k: 'title', x: 'From B', hlc: hb, base: seed }, { k: 'w.w4', x: true, hlc: hb, base: seed }] }, B.token);
    assert.equal(r.conflicts.length, 1);
    assert.equal(r.conflicts[0].k, 'title');
    assert.equal(r.conflicts[0].kept, 'mine');
    assert.equal(r.fields.title.x, 'From B');
    assert.equal(r.fields['w.w3'].x, true);
    assert.equal(r.fields['w.w4'].x, true);
});
test('a returning device is told what changed while it was away', async () => {
    const A = await post('/api/space', { name: 'A' }),
        codes = (await get('/api/state', A.token)).codes,
        B = await post('/api/join', { code: codes.editor, name: 'B' });
    await get('/api/state', A.token);
    await new Promise(r => setTimeout(r, 20));
    await post('/api/push', { changes: [{ k: 'stage', x: 2, hlc: E.next('', B.dev), base: '' }] }, B.token);
    const s = await get('/api/state', A.token);
    assert.ok(s.since.length >= 1 && s.since[0].by === B.dev);
});

