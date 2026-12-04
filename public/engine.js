// Shared by server (merge + permissions) and browser (clock + labels). No dependencies.
(function (root) {
    const J = JSON.stringify, E = {};
    E.WIDGETS = {
        w1: ['Revenue', '₹48.2L'], w2: ['Orders', '1,284'], w3: ['Churn', '2.1%'], w4: ['Traffic', '31.4k'], w5: ['Support', '96% CSAT'], w6: ['Uptime', '99.98%']
    };
    E.DEF = {
        stage: 0, nav: 'design', title: 'Q4 revenue overview', source: 'Stripe export', accent: '#2f5bea', growth: 12, note: '', pub: 0
    };
    for (const w in E.WIDGETS) {
        E.DEF['w.' + w] = w === 'w1' || w === 'w2';
    } // one field per widget => concurrent adds never clash
    const NAMES = {
        stage: 'workflow step', nav: 'view', title: 'title', source: 'data source', accent: 'accent colour', growth: 'growth assumption', note: 'scratch note', pub: 'publish progress'
    };
    E.label = k => k.startsWith('w.') ? 'widget “' + E.WIDGETS[k.slice(2)][0] + '”' : NAMES[k] || k;
    // Hybrid logical clock: wall time, but never goes backwards and breaks ties by counter + device id.
    E.next = (last, dev) => {
        const now = Date.now();
        let t = now, c = 0;
        if (last) {
            const lt = +last.slice(0, 13), lc = +last.slice(14, 18);
            if (lt >= now) {
                t = lt;
                c = lc + 1;
            }
        }
        return String(t).padStart(13, '0') + '.' + String(c).padStart(4, '0') + '.' + dev;
    };
    // Server-side merge. Last-writer-wins per field, plus conflict reports when both sides changed the same field.
    E.merge = (sp, role, dev, changes) => {
        const applied = [], conflicts = [], denied = [];
        for (const c of changes) {
            if (!(c.k in E.DEF)) {
                denied.push({ k: c.k, why: 'Unknown field' });
                continue;
            }
            if (role === 'viewer') {
                denied.push({ k: c.k, why: 'Viewers can only look' });
                continue;
            }
            if (c.k === 'pub' && c.x >= 3 && role !== 'owner') {
                denied.push({ k: c.k, why: 'Only the owner can go live' });
                continue;
            }
            const cur = sp.fields[c.k];
            if (cur && J(cur.x) === J(c.x)) {
                continue;
            }
            const concurrent = cur && cur.by !== dev && cur.hlc > (c.base || '');
            const wins = !cur || c.hlc > cur.hlc;
            if (concurrent) {
                conflicts.push({ k: c.k, mine: c.x, theirs: cur.x, by: cur.by, kept: wins ? 'mine' : 'theirs' });
            }
            if (wins) {
                sp.fields[c.k] = { x: c.x, hlc: c.hlc, by: dev };
                sp.hist.unshift({ t: Date.now(), by: dev, k: c.k, x: c.x });
                applied.push(c.k);
            }
        }
        sp.hist.length = Math.min(sp.hist.length, 300);
        return { applied, conflicts, denied };
    };
    if (typeof module !== 'undefined') {
        module.exports = E;
    }
    else {
        root.E = E;
    }
})(this);

