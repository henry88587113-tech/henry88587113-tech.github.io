/* 읽기클릭(ReadClick) 서비스 워커 — 오프라인에서도 읽기 훈련
   · 껍데기(HTML·CSS·JS·data.js·cloud.js·아이콘)를 미리 캐시하고
   · MP3는 처음 들을 때 캐시에 담아 두어 두 번째부터는 인터넷 없이 재생한다.
   · 다른 사이트(말문클릭·영고·배틀링고) 요청은 절대 가로채지 않는다.
   · v1.1.0 — 📤 공유 · ⭐ 별점/한 줄 후기 · 👤 한 아이디 통합 로그인/이력 합산 · cloud.js 추가
   · v1.1.1 — 통합 이력이 말문클릭·영고 각자의 프로젝트(unified_rewards)에 쓴 보상 칸도 모두 읽어 합침
   · v1.1.3 — 근본 수리: 구 캐시(v1.0 CSS/JS)와 새 HTML 혼용 차단
       - index.html·CSS·JS 는 전부 network-first (네트워크가 되면 항상 최신본, 오프라인일 때만 캐시)
       - 버전은 index.html 의 ?v=1.1.3 쿼리 + SW 캐시 이름 readclick-v1.1.3 이중으로 고정
       - activate 때 readclick-* 구 캐시 전부 삭제 + skipWaiting + clients.claim
       - 페이지 쪽에서 controllerchange 시 1회 자동 새로고침(구 SW → 새 SW 인계)
   · v1.1.4 — iOS Safari 마이크·다음 지문 수리: 버전 쿼리/캐시 readclick-v1.1.4 로 범프(HTML·CSS·JS 전부 network-first 유지)
   · v1.1.5 — 🎵 읽기 훈련 중 은은한 앰비언트 배경음악(Web Audio 합성 · ₩0 · bgmEngine.js) + 듣기 MP3/TTS 덕킹 + 따라 말하기(마이크) 중 음소거 + 상단 🎵/🔇 토글
   · v1.1.6 — 🔊 BGM 3배 증폭(calm 0.26 · duck 0.06) + DynamicsCompressor 리미터 + 고음 배음 보강 · 첫 탭이 🎵 토글 버튼일 때 곧바로 🔇(음소거)로 꺼지던 버그 수리(첫 탭은 켜기만) · click·touchend 제스처 추가
   · v1.1.7 — 🎤 15초 듀엣 챌린지(#/duet) 추가 · 버전 쿼리/캐시 readclick-v1.1.7 로 범프(HTML·CSS·JS 전부 network-first 유지)
   · v1.1.8 — live_activity 익명 3칸(시간대 tz · 언어 lang · 유입경로 src(?from=/?utm_source=)) 추가
   · v1.1.9 — live_activity 익명 방문자 ID vid(localStorage bl_vid · 'v'+무작위 16진수 20자리) · visit 문서에만 returning(D1+ 재방문) · is_internal(운영진·검수·로봇) 추가 · 버전 쿼리/캐시 readclick-v1.1.9 로 범프 */
const VERSION = 'readclick-v1.1.9';
const CACHE = 'readclick-shell-' + VERSION;
const AUDIO_CACHE = 'readclick-audio-v1';
const ASSET_V = '?v=1.1.9';

/* 미리 담아 둘 껍데기 — index.html 이 실제로 요청하는 버전 쿼리 URL 그대로 캐시한다 */
const SHELL = [
  './',
  './index.html',
  './styles.css' + ASSET_V,
  './app.js' + ASSET_V,
  './bgmEngine.js' + ASSET_V,
  './cloud.js' + ASSET_V,
  './data.js' + ASSET_V,
  './manifest.json' + ASSET_V,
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
          if (k.startsWith('readclick-')) return caches.delete(k); // v1.0·v1.1.0~1.1.2 껍데기 캐시 전부 삭제
          return null;
        })
      );
      await self.clients.claim();
      // 열려 있는 페이지에도 새 버전을 알린다(페이지 쪽 controllerchange 가드와 함께 이중 안전장치)
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      wins.forEach((c) => { try { c.postMessage({ type: 'READCLICK_SW_ACTIVATED', version: VERSION }); } catch (e) { /* */ } });
    })()
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (data === 'SKIP_WAITING' || (data && data.type === 'SKIP_WAITING')) {
    self.skipWaiting();
  }
});

function isAudio(url) {
  return /\/audio\/.+\.mp3$/i.test(url.pathname);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 외부 사이트는 건드리지 않음
  // scope 안의 요청만 처리(로컬 테스트 루트 서빙 포함)
  const scope = self.registration.scope;
  if (scope && !req.url.startsWith(scope)) return;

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

  // 2) 페이지 이동(HTML): network-first → 실패하면 캐시된 index.html → 오프라인 안내
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(new Request(req.url, { cache: 'no-store', credentials: 'same-origin' }));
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

  // 3) 나머지 정적 파일(HTML·CSS·JS·manifest·아이콘 등): network-first
  //    · 네트워크가 되면 항상 최신본을 받아(조건부 요청 → 바뀐 게 없으면 304 로 빠름) 캐시에 넣고,
  //    · 오프라인일 때만 캐시를 쓴다. (stale-while-revalidate 였던 v1.1.2 이하의 구/신 혼용을 원천 차단)
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(req, { cache: 'no-cache' });
        if (res && res.ok) {
          cache.put(req, res.clone()).catch(() => {});
          return res;
        }
        throw new Error('bad status ' + (res && res.status));
      } catch (e) {
        const hit = (await cache.match(req)) || (await cache.match(req, { ignoreSearch: true }));
        if (hit) return hit;
        return new Response('', { status: 504, statusText: 'offline' });
      }
    })()
  );
});
