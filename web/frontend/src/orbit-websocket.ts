// Keep the bearer credential out of WebSocket URLs and ingress access logs.
export function orbitWebSocket(url: string, token: string): WebSocket {
  const bytes = new TextEncoder().encode(token);
  const encoded = btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return new WebSocket(url, ['orbit.v1', `orbit.auth.${encoded}`]);
}
