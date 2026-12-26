/**
 * Normalizes IPv4-mapped IPv6 addresses (e.g. `::ffff:127.0.0.1` -> `127.0.0.1`)
 * and trims whitespace.
 */
export function normalizeIp(ip: string): string {
  const trimmed = ip.trim();
  if (!trimmed) {
    return "127.0.0.1";
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith("::ffff:")) {
    const candidate = trimmed.slice(7);
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(candidate)) {
      return candidate;
    }
  }
  return trimmed;
}

/**
 * Extracts the client IP from request headers (`x-forwarded-for`, `x-real-ip`),
 * falling back to `127.0.0.1`.
 */
export function extractClientIp(req: Request): string {
  const forwardedFor = req.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const first = forwardedFor.split(",")[0]?.trim();
    if (first) {
      return normalizeIp(first);
    }
  }

  const realIp = req.headers.get("x-real-ip");
  if (realIp) {
    const trimmed = realIp.trim();
    if (trimmed) {
      return normalizeIp(trimmed);
    }
  }

  return "127.0.0.1";
}

function ipv4ToUint32(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) {
    return null;
  }
  let result = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) {
      return null;
    }
    const num = Number(part);
    if (num < 0 || num > 255) {
      return null;
    }
    result = ((result << 8) | num) >>> 0;
  }
  return result >>> 0;
}

function isLoopbackIp(ip: string): boolean {
  return ip === "127.0.0.1" || ip === "::1";
}

function matchesCidrV4(clientIp: string, cidrEntry: string): boolean {
  const slashIdx = cidrEntry.indexOf("/");
  if (slashIdx === -1) {
    return false;
  }
  const baseIp = normalizeIp(cidrEntry.slice(0, slashIdx));
  const prefixRaw = cidrEntry.slice(slashIdx + 1).trim();
  if (!/^\d{1,2}$/.test(prefixRaw)) {
    return false;
  }
  const prefix = Number(prefixRaw);
  if (prefix < 0 || prefix > 32) {
    return false;
  }

  const clientInt = ipv4ToUint32(clientIp);
  const baseInt = ipv4ToUint32(baseIp);
  if (clientInt === null || baseInt === null) {
    return false;
  }

  const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
  return (clientInt & mask) >>> 0 === (baseInt & mask) >>> 0;
}

/**
 * Checks whether `clientIp` matches any active allowlist entry (exact IPv4/IPv6,
 * loopback equivalence between `127.0.0.1` and `::1`, or IPv4 CIDR).
 */
export function isIpAllowed(
  clientIp: string,
  allowlist: Array<{ ipOrCidr: string; isActive: boolean }>
): boolean {
  const normalizedClient = normalizeIp(clientIp);

  for (const entry of allowlist) {
    if (!entry.isActive) {
      continue;
    }
    const rawRule = entry.ipOrCidr.trim();
    if (!rawRule) {
      continue;
    }

    if (rawRule.includes("/")) {
      if (matchesCidrV4(normalizedClient, rawRule)) {
        return true;
      }
      continue;
    }

    const normalizedRule = normalizeIp(rawRule);
    if (normalizedClient.toLowerCase() === normalizedRule.toLowerCase()) {
      return true;
    }

    if (isLoopbackIp(normalizedClient) && isLoopbackIp(normalizedRule)) {
      return true;
    }
  }

  return false;
}
