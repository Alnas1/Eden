/* EDEN 离线缓存 v35
 * v35：关系图标出不可达与断链；获得物品移到常用编辑区。
 * v34：旧章物品条件与 VNE 写作台增强（条件模块、关系图、许愿、GitHub 草稿）。
 * v33：残响第一章《潮噪》——封面/游戏层/剧情数据/美术全部进离线缓存，旧章文件不动。
 * v30：舰内日常层——回舰后 C 区走廊变成可反复走动的枢纽（船医/医务室/食堂/舷窗/舰桥/广播室），舰内补三台电台。
 * v31：背包图标点击放大查看试作——白玫瑰换成像素图，两张图片进离线缓存。
 * v32：手绘像素皮肤——三张手绘底图的细像素版进离线缓存（原图继续保留）。
 * 规则：网页本体=网络优先、失败回退缓存（改版能及时生效）；
 *       静态资源=先秒开缓存、后台悄悄更新写回（stale-while-revalidate）。
 */
const V = 'eden-v35';
const CORE = ['./', './index.html', './style.css', './app.js', './radio.js', './data.js', './rules.js', './contract.js', './conditions.js', './dev.html', './dev.js', './dev-repo.js', './dev-extras.js',
              './horror.css', './horror-data.js', './horror-art.js', './horror.js',
              './manifest.webmanifest', './icon.svg', './space.jpg', './umbilical.jpg', './greenhouse.jpg',
              './space_pixel.png', './umbilical_pixel.png', './greenhouse_pixel.png', './th.jpg',
              './rose_pixel_64.png', './rose_pixel_320.png'];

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
