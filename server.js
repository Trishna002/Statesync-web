// StateSync server: zero dependencies. REST + Server-Sent Events + static files + JSON persistence.
const http = require('http'),
    fs = require('fs'),
    path = require('path'),
    os = require('os'),
    crypto = require('crypto');
const E = require('./public/engine.js');
const FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json'),
    PUB = path.join(__dirname, 'public');
let DB = { spaces: {}, codes: {}, tokens: {} };
try {
    DB = JSON.parse(fs.readFileSync(FILE, 'utf8'));
}
catch (e) {
}
let tm;
const save = () => {
    clearTimeout(tm);
    tm = setTimeout(() => fs.writeFile(FILE, JSON.stringify(DB), () => {
    }), 300);
};
const rid = n => crypto.randomBytes(n).toString('hex'), streams = new Map();
const MIME = {
    '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml'
};
function newSpace() {
    const id = rid(3), fields = {};
    for (const k in E.DEF) {
        fields[k] = { x: E.DEF[k], hlc: '0000000000000.0000.sys', by: 'sys' };
    }
    const sp = DB.spaces[id] = { id, fields, hist: [], devices: {}, codes: {} };
    for (const r of ['owner', 'editor', 'viewer']) {
        const c = rid(3);
        sp.codes[r] = c;
        DB.codes[c] = { s: id, role: r };
    }
    return sp;
}
function addDev(sp, name, role) {
    const id = rid(2), token = rid(16);
    sp.devices[id] = { id, name: String(name || 'Device').slice(0, 24), role, seen: Date.now() };
    DB.tokens[token] = { s: sp.id, d: id };
    return { token, dev: id, space: sp.id, role, name: sp.devices[id].name };
}
const online = sid => [...new Set([...(streams.get(sid) || [])].map(c => c.dev))];
const devList = sp => Object.values(sp.devices).map(d => ({
    id: d.id, name: d.name, role: d.role, seen: d.seen, online: online(sp.id).includes(d.id)
}));
function broadcast(sid, msg) {
    for (const c of streams.get(sid) || []) {
        c.res.write('data: ' + JSON.stringify(msg) + '\n\n');
    }
}
function auth(u) {
    const t = DB.tokens[u.searchParams.get('token')];
    if (!t || !DB.spaces[t.s]) {
        return null;
    }
    const sp = DB.spaces[t.s];
    return { sp, dev: t.d, me: sp.devices[t.d] };
}
const json = (res, code, o) => {
    res.writeHead(code, { 'content-type': 'application/json' });
    res.end(JSON.stringify(o));
};
const body = req => new Promise((ok, no) => {
    let s = '';
    req.on('data', d => {
        s += d;
        if (s.length > 1e6) {
            req.destroy();
        }
    });
    req.on('end', () => {
        try {
            ok(s ? JSON.parse(s) : {});
        }
        catch (e) {
            no(e);
        }
    });
});
async function api(req, res, u, p) {
    const b = req.method === 'POST' ? await body(req) : {};
    if (p === '/api/health') {
        return json(res, 200, { ok: true });
    }
    if (p === '/api/space') {
        const sp = newSpace();
        const d = addDev(sp, b.name, 'owner');
        save();
        return json(res, 200, d);
    }
    if (p === '/api/join') {
        const c = DB.codes[String(b.code || '').trim().toLowerCase()];
        if (!c) {
            return json(res, 404, { error: 'That code doesn’t match any workspace.' });
        }
        const d = addDev(DB.spaces[c.s], b.name, c.role);
        broadcast(c.s, { type: 'devices', devices: devList(DB.spaces[c.s]) });
        save();
        return json(res, 200, d);
    }
    const a = auth(u);
    if (!a) {
        return json(res, 401, { error: 'Session expired. Join again.' });
    }
    const { sp, dev, me } = a;
    if (p === '/api/state') {
        const lastSeen = me.seen,
            since = sp.hist.filter(h => h.t > lastSeen && h.by !== dev).slice(0, 50);
        me.seen = Date.now();
        save();
        return json(res, 200, {
            fields: sp.fields, hist: sp.hist.slice(0, 30), since, lastSeen, devices: devList(sp), codes: me.role === 'owner' ? sp.codes : null
        });
    }
    if (p === '/api/push') {
        const r = E.merge(sp, me.role, dev, Array.isArray(b.changes) ? b.changes : []);
        me.seen = Date.now();
        if (r.applied.length) {
            const f = {};
            r.applied.forEach(k => f[k] = sp.fields[k]);
            broadcast(sp.id, { type: 'change', by: dev, fields: f, hist: sp.hist.slice(0, r.applied.length) });
            save();
        }
        return json(res, 200, { ...r, fields: sp.fields });
    }
    if (p === '/api/events') {
        res.writeHead(200, {
            'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive'
        });
        const c = { res, dev };
        if (!streams.has(sp.id)) {
            streams.set(sp.id, new Set());
        }
        streams.get(sp.id).add(c);
        res.write(': hi\n\n');
        broadcast(sp.id, { type: 'devices', devices: devList(sp) });
        const ping = setInterval(() => res.write(': ping\n\n'), 20000);
        req.on('close', () => {
            clearInterval(ping);
            streams.get(sp.id).delete(c);
            me.seen = Date.now();
            broadcast(sp.id, { type: 'devices', devices: devList(sp) });
            save();
        });
        return;
    }
    json(res, 404, { error: 'Not found' });
}
function serve(res, p) {
    if (p === '/') {
        p = '/index.html';
    }
    const f = path.join(PUB, path.normalize(p));
    if (!f.startsWith(PUB)) {
        return json(res, 403, { error: 'No' });
    }
    fs.readFile(f, (e, d) => {
        if (e) {
            return json(res, 404, { error: 'Not found' });
        }
        res.writeHead(200, { 'content-type': (MIME[path.extname(f)] || 'application/octet-stream') + '; charset=utf-8' });
        res.end(d);
    });
}
function start(port) {
    const s = http.createServer(async (req, res) => {
        const u = new URL(req.url, 'http://x');
        try {
            u.pathname.startsWith('/api/') ? await api(req, res, u, u.pathname) : serve(res, u.pathname);
        }
        catch (e) {
            json(res, 500, { error: e.message });
        }
    });
    return new Promise(ok => s.listen(port, '0.0.0.0', () => ok(s)));
}
module.exports = { start };
if (require.main === module) {
    const port = +process.env.PORT || 3000;
    start(port).then(() => {
        console.log('\n  StateSync running\n  Local:   http://localhost:' + port);
        for (const l of Object.values(os.networkInterfaces()).flat()) {
            if (l.family === 'IPv4' && !l.internal) {
                console.log('  Network: http://' + l.address + ':' + port + '  (open this on your tablet/phone)');
            }
        }
        console.log('');
    });
}

