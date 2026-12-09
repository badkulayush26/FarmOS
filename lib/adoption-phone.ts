export function asciiDigits(value: string) {
  return value.replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x966));
}

export function normalizePhone(value: string): string | null {
  const compact = asciiDigits(value).replace(/[\s().-]/g, '');
  if (/^[6-9]\d{9}$/.test(compact)) return `+91${compact}`;
  if (/^0[6-9]\d{9}$/.test(compact)) return `+91${compact.slice(1)}`;
  return /^\+[1-9]\d{7,14}$/.test(compact) ? compact : null;
}
