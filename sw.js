// Service worker: lưu file của app vào cache để mở được khi không có mạng.
// Khi thêm/bớt file của app: sửa danh sách ASSETS và tăng số version trong CACHE.
const CACHE_PREFIX = 'coc-timer-';
const CACHE = `${CACHE_PREFIX}v1`;
// Không có './index.html': một số static server redirect nó về './', mà response đã redirect
// thì không dùng được cho request điều hướng. './' đã là trang chính.
const ASSETS = [
  './',
  './style.css',
  './js/app.js',
  './js/parse.js',
  './js/estimate.js',
  './js/status.js',
  './js/names.js',
  './js/accounts.js',
  './js/format.js',
  './js/remote.js',
  './accounts.json',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' để lấy thẳng từ server, bỏ qua HTTP cache của trình duyệt.
  const requests = ASSETS.map((url) => new Request(url, { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(requests)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  // Chỉ xoá cache cũ của chính app này; cache của app khác cùng origin (vd: username.github.io) giữ nguyên.
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE).map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

// Network-first: có mạng thì luôn lấy bản mới nhất (và cập nhật cache), mất mạng thì dùng bản trong cache.
// Request tới jsDelivr là khác origin nên đi thẳng ra mạng; bảng tên đã cache trong localStorage.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(fromNetwork(event).catch(() => fromCache(request)));
});

async function fromNetwork(event) {
  const { request } = event;
  // cache: 'no-cache' bắt trình duyệt hỏi lại server, nên deploy xong là nhận bản mới ngay.
  const response = await fetch(request, { cache: 'no-cache' });
  if (response.ok) {
    // Ghi cache ở nền: lỗi ghi (hết chỗ, chế độ riêng tư…) không được biến response tải tốt thành lỗi.
    const copy = response.clone();
    event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {}));
  }
  return response;
}

async function fromCache(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
  if (cached) return cached;
  if (request.mode === 'navigate') return cache.match('./');
  return Response.error();
}
