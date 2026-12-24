// 오프라인 캐시 (2026-11-28, 출시 전 점검 ★업데이트 기록 · 인터넷 없음)
//
// 한 번 연 앱은 인터넷이 끊겨도 열리게 합니다.
// - 캐시 이름은 앱 버전을 따라갑니다. 앱이 `sw.js?v=<APP_VERSION>`으로 등록하고 여기서 그 값을 읽습니다.
//   버전이 바뀌면 새 캐시를 만들고 옛 캐시는 지웁니다.
// - 첫 화면(index.html)은 **인터넷 먼저**: 새로 올린 것이 바로 보이고, 끊겼을 때만 캐시를 씁니다.
// - 코드 · 그림 · 글꼴은 **캐시 먼저**: 파일 이름에 내용 지문(hash)이 들어 있어 바뀌면 이름도 바뀝니다.
const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const PREFIX = 'world-casino-';
const CACHE = PREFIX + VERSION;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // 첫 화면과 그 화면이 부르는 코드를 미리 받아 둡니다. 첫 방문에는 이 일꾼이 아직 화면을 맡지 않아서입니다.
    const response = await fetch('./', { cache: 'no-store' });
    if (!response.ok) return;
    const html = await response.clone().text();
    await cache.put('./', response);
    const urls = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((match) => match[1]);
    await Promise.all(urls.map((url) => cache.add(url).catch(() => {})));
  })());
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

const isStatic = (url) => url.origin === self.location.origin && /\/(_expo|assets)\/|\/(icon\.png|manifest\.json|casino-entrance[^/]*)$/.test(url.pathname);
const isFont = (url) => url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        // GitHub Pages는 첫 화면을 10분 동안 다시 묻지 말라고 합니다. 그대로 두면 새로 올려도 10분은 옛 화면이 나옵니다.
        // `no-cache`는 열 때마다 바뀌었는지 물어봅니다(안 바뀌었으면 다시 받지 않습니다).
        const fresh = await fetch(request, { cache: 'no-cache' });
        if (fresh.ok) cache.put('./', fresh.clone());
        return fresh;
      } catch {
        return (await cache.match('./')) || (await cache.match(request, { ignoreSearch: true })) || Response.error();
      }
    })());
    return;
  }

  if (isStatic(url) || isFont(url)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(request);
      if (hit) return hit;
      try {
        const fresh = await fetch(request);
        if (fresh.ok || fresh.type === 'opaque') cache.put(request, fresh.clone());
        return fresh;
      } catch {
        return Response.error();
      }
    })());
  }
});
