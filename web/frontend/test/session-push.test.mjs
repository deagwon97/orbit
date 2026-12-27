import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

test('PWA navigation fetches the current document and remembers it for offline launch', async () => {
  const handlers = new Map();
  const shells = new Map([['/index.html', new Response('old app')]]);
  const origin = 'https://orbit.example.com';
  let offline = false;
  runInNewContext(readFileSync(new URL('../public/service-worker.js', import.meta.url), 'utf8'), {
    URL, Response,
    location: { origin },
    self: { addEventListener: (type, handler) => handlers.set(type, handler) },
    caches: { open: async () => ({
      put: async (path, response) => shells.set(path, response),
      match: async path => shells.get(path)?.clone(),
    }) },
    fetch: async (_request, options) => {
      assert.equal(options.cache, 'no-store');
      if (offline) throw new Error('offline');
      return new Response('new app', { headers: { 'Content-Type': 'text/html' } });
    },
  });
  function fetchEvent(request) {
    let response;
    handlers.get('fetch')({ request, respondWith: promise => { response = promise; } });
    return response;
  }
  const request = { method: 'GET', mode: 'navigate', url: origin + '/' };
  assert.equal(await (await fetchEvent(request)).text(), 'new app');
  offline = true;
  assert.equal(await (await fetchEvent(request)).text(), 'new app');
  assert.equal(fetchEvent({ method: 'GET', cache: 'no-store', url: origin + '/index.html' }), undefined);
});

test('push displays a completion notification and only opens an Orbit URL', async () => {
  const handlers = new Map();
  const notifications = [];
  const opened = [];
  const origin = 'https://orbit.example.com';
  runInNewContext(readFileSync(new URL('../public/service-worker.js', import.meta.url), 'utf8'), {
    URL,
    self: {
      location: { origin },
      addEventListener: (type, handler) => handlers.set(type, handler),
      registration: { showNotification: async (title, options) => notifications.push({ title, ...options }) },
      clients: { matchAll: async () => [], openWindow: async href => opened.push(href) },
    },
  });
  async function dispatch(type, event) {
    let pending;
    handlers.get(type)({ ...event, waitUntil: value => { pending = value; } });
    await pending;
  }
  const path = '/?orbitSession=demo&orbitConnection=local';
  await dispatch('push', { data: { json: () => ({ tag: 'demo-turn', path }) } });
  assert.equal(notifications[0].title, 'Orbit · 작업 완료');
  assert.equal(notifications[0].tag, 'demo-turn');
  assert.equal(notifications[0].data.path, path);
  await dispatch('notificationclick', { notification: { close() {}, data: notifications[0].data } });
  await dispatch('notificationclick', { notification: { close() {}, data: { path: 'https://elsewhere.example/' } } });
  await dispatch('notificationclick', { notification: { close() {}, data: { path: 'https://[' } } });
  assert.deepEqual(opened, [origin + path, origin + '/', origin + '/']);
});

test('installed PWA reads current manifest online and keeps an offline copy', async () => {
  const handlers = new Map();
  const origin = 'https://orbit.example.com';
  let saved = new Response('old manifest');
  let offline = false;
  runInNewContext(readFileSync(new URL('../public/service-worker.js', import.meta.url), 'utf8'), {
    URL, Response,
    location: { origin },
    self: { addEventListener: (type, handler) => handlers.set(type, handler) },
    caches: { open: async () => ({
      put: async (_request, response) => { saved = response; },
      match: async () => saved.clone(),
    }) },
    fetch: async (_request, options) => {
      assert.equal(options.cache, 'no-cache');
      if (offline) throw new Error('offline');
      return new Response('current manifest');
    },
  });
  async function manifest() {
    let response;
    handlers.get('fetch')({
      request: { method: 'GET', url: origin + '/manifest.json' },
      respondWith: promise => { response = promise; },
    });
    return (await response).text();
  }
  assert.equal(await manifest(), 'current manifest');
  offline = true;
  assert.equal(await manifest(), 'current manifest');
});
