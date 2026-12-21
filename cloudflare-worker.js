const ALLOWED_ORIGINS = new Set([
  'https://lixiwhy126-netizen.github.io',
  'http://127.0.0.1:8899',
  'http://localhost:8899'
]);

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.has(origin) ? origin : 'null',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
}

function jsonResponse(origin, status, data) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders(origin), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

export default {
  async fetch(request) {
    const origin = request.headers.get('Origin') || '';
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });
    if (request.method !== 'POST') return jsonResponse(origin, 405, { error: 'Method not allowed' });

    let input;
    try {
      input = await request.json();
    } catch {
      return jsonResponse(origin, 400, { error: 'Invalid JSON' });
    }

    let target;
    try {
      target = new URL(input.url);
    } catch {
      return jsonResponse(origin, 400, { error: 'Invalid WebDAV URL' });
    }
    if (target.protocol !== 'https:' || target.hostname !== 'dav.jianguoyun.com') {
      return jsonResponse(origin, 400, { error: 'Only the Nutstore WebDAV endpoint is allowed' });
    }

    const action = input.action === 'upload' ? 'upload' : 'download';
    const headers = new Headers();
    if (input.username) {
      headers.set('Authorization', 'Basic ' + btoa(`${input.username}:${input.password || ''}`));
    }
    const init = { method: action === 'upload' ? 'PUT' : 'GET', headers };
    if (action === 'upload') {
      if (!input.payloadBase64) return jsonResponse(origin, 400, { error: 'Missing backup payload' });
      init.body = Uint8Array.from(atob(input.payloadBase64), c => c.charCodeAt(0));
      headers.set('Content-Type', 'application/json; charset=utf-8');
    }

    try {
      const remote = await fetch(target.toString(), init);
      const body = await remote.text();
      return jsonResponse(origin, remote.status, {
        status: remote.status,
        body,
        etag: remote.headers.get('ETag'),
        lastModified: remote.headers.get('Last-Modified')
      });
    } catch (error) {
      return jsonResponse(origin, 502, { error: 'WebDAV request failed' });
    }
  }
};
