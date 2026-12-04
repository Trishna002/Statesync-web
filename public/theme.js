// Light/dark toggle: remembers the choice, otherwise follows the system setting.
(function () {
    var K = 'statesync-theme', r = document.documentElement;
    try {
        var s = localStorage.getItem(K);
        if (s) {
            r.setAttribute('data-theme', s);
        }
    }
    catch (e) {
    }
    function cur() {
        return r.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    }
    document.addEventListener('DOMContentLoaded', function () {
        var b = document.createElement('button');
        b.type = 'button';
        function lab() {
            var d = cur() === 'dark';
            b.textContent = d ? '☀ Light' : '☾ Dark';
            b.setAttribute('aria-label', 'Switch to ' + (d ? 'light' : 'dark') + ' theme');
        }
        b.style.cssText = 'position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:50;font:600 14px Figtree,system-ui,sans-serif;padding:9px 14px;border-radius:99px;border:1px solid var(--line);background:var(--panel);color:var(--ink);cursor:pointer;box-shadow:0 6px 18px -8px rgba(0,0,0,.4)';
        b.onclick = function () {
            var n = cur() === 'dark' ? 'light' : 'dark';
            r.setAttribute('data-theme', n);
            try {
                localStorage.setItem(K, n);
            }
            catch (e) {
            }
            lab();
        };
        lab();
        document.body.appendChild(b);
    });
})();

