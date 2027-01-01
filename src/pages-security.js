// Keep the Pages Function and the static _headers rules in sync.
export const protections={
  'X-Frame-Options':'DENY',
  'Content-Security-Policy':[
    "default-src 'none'",
    "frame-ancestors 'none'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "script-src 'self'",
    "script-src-attr 'none'",
    "worker-src 'self'",
    "connect-src 'self'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "media-src 'self' blob:",
    // Film layout and generated map graphics use inline styles.
    "style-src 'self' 'unsafe-inline'"
  ].join('; ')
}
