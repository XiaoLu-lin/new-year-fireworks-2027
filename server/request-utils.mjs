export function httpError(status, message) { return Object.assign(new Error(message), { status }); }

export function readJsonBody(req, limit = 4096) {
  return new Promise((resolve, reject) => {
    let size = 0, chunks = [], settled = false;
    const fail = (error) => { if (!settled) { settled = true; chunks = []; reject(error); } };
    req.on('data', (chunk) => {
      if (settled) return;
      size += Buffer.byteLength(chunk);
      if (size > limit) { fail(httpError(413, 'Request body too large')); return; }
      chunks.push(Buffer.from(chunk));
    });
    req.on('end', () => {
      if (settled) return;
      try {
        const value = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        if (value === null || typeof value !== 'object' || Array.isArray(value)) throw httpError(400, 'Expected JSON object');
        settled = true; resolve(value);
      } catch (error) { fail(error.status ? error : httpError(400, 'Invalid JSON')); }
    });
    req.on('aborted', () => fail(httpError(400, 'Request aborted')));
    req.on('error', () => fail(httpError(400, 'Request stream failed')));
  });
}

export function getCookie(req, name) {
  const match = (req.headers.cookie || '').split(';').map((part) => part.trim()).find((part) => part.startsWith(name + '='));
  if (!match) return '';
  try { return decodeURIComponent(match.slice(name.length + 1)); }
  catch { throw httpError(400, 'Invalid cookie encoding'); }
}

export function adminCookie(req, value, maxAge) {
  const secure = req.socket.encrypted || (process.env.TRUST_PROXY === '1' && req.headers['x-forwarded-proto'] === 'https');
  return `ny_admin=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}
