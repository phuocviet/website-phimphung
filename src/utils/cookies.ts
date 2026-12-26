export function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const encodedName = `${encodeURIComponent(name)}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(encodedName)) {
      return decodeURIComponent(trimmed.slice(encodedName.length));
    }
  }
  return null;
}

export function setCookie(name: string, value: string, days = 180): boolean {
  if (typeof document === 'undefined') return false;
  const encodedValue = encodeURIComponent(value);
  // Respect browser ~4KB per-cookie limit safely
  if (name.length + encodedValue.length > 3900) {
    return false;
  }
  const expires = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toUTCString();
  document.cookie = `${encodeURIComponent(name)}=${encodedValue}; expires=${expires}; path=/; SameSite=Lax`;
  return true;
}

export function deleteCookie(name: string): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${encodeURIComponent(name)}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax`;
}
