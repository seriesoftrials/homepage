// Local Next preview only. Production /api/* is forwarded to the member Worker
// by worker/index.mjs, so D1 remains owned by the existing member server.
export async function memberPreview(request: Request, path: string, maxBytes: number) {
  if (process.env.NODE_ENV !== 'development') return new Response(null, { status: 404 });
  const incoming = new URL(request.url);
  const previewOrigin = `${incoming.protocol}//${request.headers.get('host') || incoming.host}`;
  const write = request.method === 'POST';
  if (write && (request.headers.get('origin') !== previewOrigin || request.headers.get('sec-fetch-site') === 'cross-site')) {
    return Response.json({ error: 'invalid_origin' }, { status: 403 });
  }
  const origin = new URL(process.env.SERIAL_MEMBER_API_ORIGIN || 'http://localhost:4174');
  if (!['localhost', '127.0.0.1'].includes(origin.hostname)) {
    return Response.json({ error: 'invalid_preview_backend' }, { status: 503 });
  }
  try {
    let body: Uint8Array<ArrayBuffer> | undefined;
    if (write) {
      const reader = request.body?.getReader();
      if (!reader) return Response.json({ error: 'invalid_body' }, { status: 400 });
      const bytes = new Uint8Array(maxBytes);
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (size + value.byteLength > maxBytes) {
          await reader.cancel();
          return Response.json({ error: 'body_too_large' }, { status: 413 });
        }
        bytes.set(value, size);
        size += value.byteLength;
      }
      body = bytes.subarray(0, size);
    }
    const application = path.startsWith('/api/applications/');
    const editCookie = application && request.headers.get('cookie')?.split(/;\s*/)
      .find(value => /^serial_application_edit=[a-f0-9-]{36}$/.test(value));
    const response = await fetch(new URL(path, origin), {
      method: request.method,
      cache: 'no-store',
      headers: { 'content-type': request.headers.get('content-type') || '', origin: origin.origin,
        ...(editCookie ? { cookie: editCookie } : {}) },
      body,
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
    });
    const cookie = application && response.headers.get('set-cookie');
    return new Response(response.body, { status: response.status, headers: {
      ...(cookie && cookie.startsWith('serial_application_edit=') ? { 'set-cookie': cookie } : {}),
      'content-type': 'application/json', 'cache-control': 'no-store',
      ...(response.headers.has('retry-after') ? { 'retry-after': response.headers.get('retry-after')! } : {}),
    } });
  } catch {
    return Response.json({ error: 'temporarily_unavailable' }, { status: 503 });
  }
}
