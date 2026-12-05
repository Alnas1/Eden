/* EDEN 离线缓存 v27.1
 * v27.1：自动续播（无选项段落打完字自动播下一段，设置面板可关）。
 * 规则：网页本体=网络优先、失败回退缓存（改版能及时生效）；
 *       静态资源=先秒开缓存、后台悄悄更新写回（stale-while-revalidate）。
 */
const V = 'vneconv-32';
const CORE = ['./', './index.html', './style.css', './app.js', './radio.js', './data.js', './rules.js', './contract.js', './dev.html', './dev.js',
              './manifest.webmanifest', './icon.svg', './space.jpg', './umbilical.jpg', './greenhouse.jpg', './th.jpg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks =>
    Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))
  ).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;

  const isPage = event.request.mode === 'navigate' || /\.html$/.test(url.pathname) || url.pathname.endsWith('/');
  if (isPage) {
    // 页面：网络优先。缓存写入纳入响应 Promise，避免异步写入被浏览器提前终止。
    const networkFirst = fetch(event.request).then(async response => {
      if (response && response.ok) {
        try {
          const cache = await caches.open(V);
          await cache.put(event.request, response.clone());
        } catch (cacheError) {
          // Storage quota/privacy settings must not block a live network response.
        }
      }
      return response;
    });
    event.respondWith(networkFirst.catch(async error => {
      const cached = await caches.match(event.request, { ignoreSearch: true });
      if (cached) return cached;
      throw error;
    }));
    return;
  }

  // 静态资源：缓存优先，后台更新。waitUntil 在事件回调内同步登记。
  const update = fetch(event.request).then(async response => {
    if (response && response.ok) {
      try {
        const cache = await caches.open(V);
        await cache.put(event.request, response.clone());
      } catch (cacheError) {
        // A cache write failure is non-fatal; still return the network response.
      }
    }
    return response;
  });
  event.waitUntil(update.then(() => undefined).catch(() => undefined));
  event.respondWith((async () => {
    const cached = await caches.match(event.request);
    if (cached) return cached;
    const fresh = await update.catch(() => null);
    if (fresh) return fresh;
    throw new Error('资源不可用且缓存缺失：' + event.request.url);
  })());
});

