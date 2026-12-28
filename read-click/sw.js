/* 읽기클릭(ReadClick) 서비스 워커 — 오프라인에서도 읽기 훈련
   · 껍데기(HTML·CSS·JS·data.js·cloud.js·아이콘)를 미리 캐시하고
   · MP3는 처음 들을 때 캐시에 담아 두어 두 번째부터는 인터넷 없이 재생한다.
   · 다른 사이트(말문클릭·영고·배틀링고) 요청은 절대 가로채지 않는다.
   · v1.1.0 — 📤 공유 · ⭐ 별점/한 줄 후기 · 👤 한 아이디 통합 로그인/이력 합산 · cloud.js 추가
   · v1.1.1 — 통합 이력이 말문클릭·영고 각자의 프로젝트(unified_rewards)에 쓴 보상 칸도 모두 읽어 합침 */
const VERSION = 'readclick-v1.1.2';
const CACHE = 'readclick-shell-' + VERSION;
const AUDIO_CACHE = 'readclick-audio-v1';

const SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './cloud.js',
  './data.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

const OFFLINE_HTML =
  '<!DOCTYPE html><html lang="ko"><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<title>읽기클릭 · 오프라인</title>' +
  '<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;' +
  'font-family:-apple-system,\'Apple SD Gothic Neo\',sans-serif;background:#eef1ff;color:#1b2140;text-align:center;padding:24px">' +
  '<div><div style="font-size:56px">📖</div><h1 style="font-size:22px;margin:10px 0 6px">인터넷이 잠시 끊겼어요</h1>' +
  '<p style="font-size:16px;color:#5b657f;line-height:1.6;margin:0">연결이 돌아오면 <b>다시 시도</b>를 눌러 주세요.<br>이미 들은 지문은 오프라인에서도 들려요.</p>' +
  '<button onclick="location.reload()" style="margin-top:18px;padding:14px 24px;border:0;border-radius:14px;' +
  'background:#5b5bd6;color:#fff;font-weight:900;font-size:17px">다시 시도</button></div></body></html>';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.all(
        SHELL.map((url) =>
          fetch(new Request(url, { cache: 'reload' }))
            .then((res) => (res && res.ok ? cache.put(url, res) : null))
            .catch(() => null)
        )
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.map((k) => {
          if (k === CACHE || k === AUDIO_CACHE) return null;
          if (k.startsWith('readclick-')) return caches.delete(k);
          return null;
        })
      );
      await self.clients.claim();
    })()
  );
});

function isAudio(url) {
  return /\/audio\/.+\.mp3$/i.test(url.pathname);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 외부 사이트는 건드리지 않음
  if (!url.pathname.includes('/read-click/') && !url.pathname.endsWith('/read-click')) {
    // 로컬 테스트(루트 서빙)일 때도 동작하도록 scope 안의 요청만 처리
    if (!self.registration.scope || !req.url.startsWith(self.registration.scope)) return;
  }

  // 1) MP3: 캐시 우선 + 처음 들을 때 런타임 캐시
  if (isAudio(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(AUDIO_CACHE);
        const hit = await cache.match(req);
        if (hit) return hit;
        try {
          const res = await fetch(req);
          if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
          return res;
        } catch (e) {
          return new Response('', { status: 504, statusText: 'offline' });
        }
      })()
    );
    return;
  }

  // 2) 페이지 이동: 네트워크 우선 → 실패하면 캐시된 index.html
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          if (res && res.ok) {
            const cache = await caches.open(CACHE);
            cache.put('./index.html', res.clone()).catch(() => {});
            return res;
          }
          throw new Error('bad status');
        } catch (e) {
          const cache = await caches.open(CACHE);
          const hit = (await cache.match('./index.html')) || (await cache.match('./'));
          return hit || new Response(OFFLINE_HTML, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
        }
      })()
    );
    return;
  }

  // 3) 나머지 정적 파일: 캐시 우선 + 뒤에서 최신본 갱신(stale-while-revalidate)
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(req);
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
          return res;
        })
        .catch(() => null);
      return hit || (await network) || new Response('', { status: 504 });
    })()
  );
});
