function isEpicHost(host) {
  return host === 'epicgames.com' || host.endsWith('.epicgames.com');
}

export function epicStorageState(snapshot) {
  const cookies = (Array.isArray(snapshot?.cookies) ? snapshot.cookies : [])
    .filter(cookie => {
      const domain = typeof cookie.domain === 'string' ? cookie.domain.replace(/^\./, '') : '';
      return isEpicHost(domain) && typeof cookie.name === 'string' && typeof cookie.value === 'string' &&
        typeof cookie.path === 'string';
    })
    .map(cookie => {
      const normalized = {
        name: cookie.name,
        value: cookie.value,
        domain: cookie.domain,
        path: cookie.path,
        expires: Number.isFinite(cookie.expires) ? cookie.expires : -1,
        httpOnly: cookie.httpOnly === true,
        secure: cookie.secure === true,
      };
      if (['Strict', 'Lax', 'None'].includes(cookie.sameSite)) normalized.sameSite = cookie.sameSite;
      return normalized;
    });

  const origins = (Array.isArray(snapshot?.origins) ? snapshot.origins : [])
    .filter(origin => {
      try { return isEpicHost(new URL(origin.origin).hostname); }
      catch { return false; }
    })
    .map(origin => ({
      origin: origin.origin,
      localStorage: (Array.isArray(origin.localStorage) ? origin.localStorage : [])
        .filter(item => typeof item.name === 'string' && typeof item.value === 'string')
        .map(({ name, value }) => ({ name, value })),
    }));

  return { cookies, origins };
}
