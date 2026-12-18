/* 영상 스튜디오 서비스워커 — 네트워크 우선(항상 최신 번들) + 오프라인 최소 폴백
   · 외부 API(성우 TTS·무료 AI)와 GET 이외 요청은 가로채지 않고 그대로 통과시킵니다.
   · 온라인일 때는 항상 네트워크 응답을 먼저 쓰고, 성공한 응답만 곁가지로 캐시에 둡니다.
     → 번들을 새로 올려도 캐시 고착이 생기지 않습니다. */
const CACHE = "video-studio-shell-v26";
const CORE = [
  "./",
  "./index.html",
  "./manifest.json",
  "./assets/css/style.css?v=26",
  "./assets/js/app.js?v=26",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.allSettled(CORE.map((u) => cache.add(u))))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith("video-studio-") && k !== CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  let url;
  try { url = new URL(req.url); } catch (_) { return; }
  if (url.origin !== self.location.origin) return; // 성우 TTS·무료 AI 등 외부 API는 그대로 통과
  if (url.pathname.endsWith("/sw.js") || url.pathname.endsWith("/manifest.json")) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(async () => {
        const cache = await caches.open(CACHE);
        const exact = await cache.match(req);
        if (exact) return exact;
        const loose = await cache.match(req, { ignoreSearch: true });
        if (loose) return loose;
        if (req.mode === "navigate") {
          const shell = (await cache.match("./index.html")) || (await cache.match("./"));
          if (shell) return shell;
        }
        return new Response("offline", { status: 503, statusText: "offline" });
      })
  );
});
