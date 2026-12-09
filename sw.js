const CACHE = "contodo-v20";
const CORE = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      // 同じドメインの別アプリ（DESK・メモなど）の保存版は消さない
      .then(keys => Promise.all(keys.filter(k => k.startsWith("contodo-") && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;

  // ページ本体: ネットから最新を取る（更新をすぐ反映）。つながらない・4秒で返ってこないときは保存版で開く
  if (req.mode === "navigate") {
    const net = fetch(req.url, { cache: "no-cache", credentials: "same-origin" })
      .then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put("./index.html", copy)); } return res; });
    const saved = () => caches.match("./index.html").then(hit => hit || net);
    e.respondWith(new Promise(resolve => {
      let done = false;
      const fin = p => { if (!done) { done = true; resolve(p); } };
      const t = setTimeout(() => fin(saved()), 4000);
      net.then(res => { clearTimeout(t); fin(res); }).catch(() => { clearTimeout(t); fin(saved()); });
    }));
    return;
  }

  // それ以外（フォント・アイコン）: 保存版優先、なければ取得して保存
  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok || res.type === "opaque") { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }))
  );
});

// タイマー終了の通知をタップしたら、アプリに戻る
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
      for (const c of list) { if ("focus" in c) return c.focus(); }
      return self.clients.openWindow("./");
    })
  );
});
