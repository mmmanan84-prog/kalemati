/* يلا كلمات — service worker: يشتغل أوفلاين + تذكير يومي */
var CACHE = 'yalla-v12';
var CFG = 'yalla-cfg';
var FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];
self.addEventListener('install', function (e) {
    /* من غير skipWaiting: النسخة الجديدة تستنى لحد ما التابات تتقفل،
       عشان الصفحة المفتوحة ما تتغيّرش تحت إيد المستخدم وما يحصلش reload */
    e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).catch(function () {}));
});
self.addEventListener('activate', function (e) {
    e.waitUntil(caches.keys().then(function (keys) {
        return Promise.all(keys.map(function (k) { return (k === CACHE || k === CFG) ? null : caches.delete(k); }));
    }));
    /* من غير clients.claim: مش بناخد السيطرة على صفحة مفتوحة */
});
self.addEventListener('fetch', function (e) {
    if (e.request.method !== 'GET') return;
    if (new URL(e.request.url).origin !== location.origin) return; /* طلبات Supabase تروح للشبكة مباشرة، مش بتتخزّن */
    e.respondWith(
        fetch(e.request).then(function (res) {
            if (res && res.ok && new URL(e.request.url).origin === location.origin) {
                var copy = res.clone();
                caches.open(CACHE).then(function (c) { c.put(e.request, copy); }).catch(function () {});
            }
            return res;
        }).catch(function () {
            return caches.match(e.request).then(function (hit) { return hit || caches.match('./index.html'); });
        })
    );
});
function readCfg() {
    return caches.open(CFG).then(function (c) { return c.match('cfg'); }).then(function (r) { return r ? r.json() : {}; }).catch(function () { return {}; });
}
function writeCfg(o) {
    return caches.open(CFG).then(function (c) { return c.put('cfg', new Response(JSON.stringify(o))); });
}
function dayKey(d) { return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
function remind(force) {
    return readCfg().then(function (cfg) {
        if (!force) {
            if (!cfg.on) return;
            var d = new Date(), today = dayKey(d), hm = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
            if (hm < (cfg.time || '20:00') || cfg.notified === today) return;
            if (cfg.goalDone && cfg.today === today) return;
            cfg.notified = today;
        }
        return writeCfg(cfg).then(function () {
            return self.registration.showNotification('يلا كلمات', {
                body: 'لسه فيه كلمات على هدف النهاردة. دقيقتين وتخلّص 🔥',
                icon: 'icon-192.png', badge: 'icon-192.png', tag: 'yalla-daily', lang: 'ar', dir: 'rtl'
            });
        });
    });
}
self.addEventListener('periodicsync', function (e) { if (e.tag === 'yalla-remind') e.waitUntil(remind(false)); });
self.addEventListener('message', function (e) {
    var m = e.data || {};
    if (m.type === 'SKIP_WAITING') { self.skipWaiting(); return; }
    if (m.type === 'cfg') e.waitUntil(readCfg().then(function (old) { m.notified = old.notified; delete m.type; return writeCfg(m); }));
    if (m.type === 'test') e.waitUntil(remind(true));
});
self.addEventListener('notificationclick', function (e) {
    e.notification.close();
    e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
        for (var i = 0; i < list.length; i++) { if ('focus' in list[i]) return list[i].focus(); }
        return self.clients.openWindow('./');
    }));
});
