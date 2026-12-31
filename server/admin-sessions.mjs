export function createAdminSessions({ ttlMs = 86400000, maxEntries = 1000, now = Date.now } = {}) {
  const sessions = new Map();
  return {
    add(id) {
      if (sessions.size >= maxEntries) sessions.delete(sessions.keys().next().value);
      sessions.set(id, now() + ttlMs);
    },
    has(id) {
      const expires = sessions.get(id);
      if (expires === undefined) return false;
      if (expires <= now()) { sessions.delete(id); return false; }
      return true;
    },
    delete(id) { sessions.delete(id); },
    prune() { for (const [id, expires] of sessions) if (expires <= now()) sessions.delete(id); },
  };
}

export function createLoginLimiter({ attempts = 5, windowMs = 60000, maxEntries = 2048, now = Date.now } = {}) {
  const clients = new Map();
  return {
    check(address) {
      const time = now();
      let item = clients.get(address);
      if (!item || item.until <= time) {
        if (clients.size >= maxEntries) clients.delete(clients.keys().next().value);
        item = { count: 0, until: time + windowMs }; clients.set(address, item);
      }
      item.count++;
      return { allowed: item.count <= attempts, retryAfter: Math.max(1, Math.ceil((item.until - time) / 1000)) };
    },
    prune() { for (const [address, item] of clients) if (item.until <= now()) clients.delete(address); },
  };
}
