import assert from 'node:assert/strict';
import test from 'node:test';
import { VideoSourceError, downloadYouTube } from './video-source.ts';

function streamResponse(lines, init = {}) {
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    start(controller) {
      for (const line of lines) controller.enqueue(encoder.encode(line + '\n'));
      controller.close();
    },
  });
  return new Response(body, { status: 200, ...init });
}

test('downloadYouTube streams progress and resolves the video info', async () => {
  const originalFetch = globalThis.fetch;
  let request;
  globalThis.fetch = async (input, init) => {
    request = { input, init };
    return streamResponse([
      JSON.stringify({ type: 'progress', percent: 25 }),
      JSON.stringify({ type: 'progress', percent: 100 }),
      JSON.stringify({ type: 'done', id: 'dQw4w9WgXcQ', title: 'Test video', duration: 42.5 }),
    ]);
  };
  try {
    const progress = [];
    const info = await downloadYouTube('https://youtu.be/dQw4w9WgXcQ', {
      signal: new AbortController().signal,
      onProgress: (value) => progress.push(value),
    });
    assert.deepEqual(info, { title: 'Test video', url: '/api/youtube/file/dQw4w9WgXcQ', duration: 42.5 });
    assert.deepEqual(progress, [0.25, 1]);
    assert.equal(request.input, '/api/youtube/download');
    assert.equal(request.init.method, 'POST');
    assert.equal(request.init.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(request.init.body), { url: 'https://youtu.be/dQw4w9WgXcQ' });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('downloadYouTube surfaces server error codes and malformed streams', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => streamResponse([JSON.stringify({ type: 'error', code: 'youtubeBusy' })]);
    await assert.rejects(downloadYouTube('x', { signal: new AbortController().signal, onProgress() {} }), (error) => error instanceof VideoSourceError && error.code === 'youtubeBusy');

    globalThis.fetch = async () => streamResponse([]);
    await assert.rejects(downloadYouTube('x', { signal: new AbortController().signal, onProgress() {} }), (error) => error instanceof VideoSourceError && error.code === 'youtubeFailed');

    globalThis.fetch = async () => new Response(JSON.stringify({ type: 'error', code: 'youtubeInvalid' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
    await assert.rejects(downloadYouTube('x', { signal: new AbortController().signal, onProgress() {} }), (error) => error instanceof VideoSourceError && error.code === 'youtubeInvalid');

    globalThis.fetch = async () => new Response('<!doctype html>', { status: 404 });
    await assert.rejects(downloadYouTube('x', { signal: new AbortController().signal, onProgress() {} }), (error) => error instanceof VideoSourceError && error.code === 'youtubeServer');

    globalThis.fetch = async () => { throw new TypeError('offline'); };
    await assert.rejects(downloadYouTube('x', { signal: new AbortController().signal, onProgress() {} }), (error) => error instanceof VideoSourceError && error.code === 'youtubeServer');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
