export type CountryCode = {
  code: string;
  name: string;
  dialCode: string;
  flag: string;
};

/**
 * High-Revenue Tier Countries: Curated for maximum ARPU and active peer payments.
 * India, USA, UK, UAE, Canada, Australia, Germany, France, Singapore + Global Fallback.
 */
export const COUNTRY_CODES: CountryCode[] = [
  { code: 'IN', name: 'India', dialCode: '+91', flag: '🇮🇳' },
  { code: 'US', name: 'United States', dialCode: '+1', flag: '🇺🇸' },
  { code: 'GB', name: 'United Kingdom', dialCode: '+44', flag: '🇬🇧' },
  { code: 'AE', name: 'United Arab Emirates', dialCode: '+971', flag: '🇦🇪' },
  { code: 'CA', name: 'Canada', dialCode: '+1', flag: '🇨🇦' },
  { code: 'AU', name: 'Australia', dialCode: '+61', flag: '🇦🇺' },
  { code: 'DE', name: 'Germany', dialCode: '+49', flag: '🇩🇪' },
  { code: 'FR', name: 'France', dialCode: '+33', flag: '🇫🇷' },
  { code: 'SG', name: 'Singapore', dialCode: '+65', flag: '🇸🇬' },
  { code: 'OTHER', name: 'Other / International', dialCode: '+0', flag: '🌐' },
];

export function getCountryByDial(dialCode: string): CountryCode {
  return COUNTRY_CODES.find((c) => c.dialCode === dialCode) || COUNTRY_CODES[0];
}

export function getCountryByCode(code: string): CountryCode {
  const normalized = (code || 'IN').toUpperCase().trim();
  return COUNTRY_CODES.find((c) => c.code === normalized) || COUNTRY_CODES[0];
}

/**
 * Automatically detects device country from system locale & timezone.
 * Defaults to India (IN).
 */
export function detectDeviceCountry(): CountryCode {
  try {
    if (typeof Intl !== 'undefined' && Intl.DateTimeFormat) {
      const locale = Intl.DateTimeFormat().resolvedOptions().locale;
      if (locale) {
        const parts = locale.split(/[-_]/);
        const region = parts.length > 1 ? parts[parts.length - 1].toUpperCase() : '';
        if (region) {
          const found = COUNTRY_CODES.find((c) => c.code === region);
          if (found) return found;
        }
      }

      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      if (tz.includes('Calcutta') || tz.includes('Kolkata')) return getCountryByCode('IN');
      if (tz.includes('New_York') || tz.includes('Los_Angeles') || tz.includes('Chicago') || tz.includes('Denver')) return getCountryByCode('US');
      if (tz.includes('London')) return getCountryByCode('GB');
      if (tz.includes('Dubai')) return getCountryByCode('AE');
      if (tz.includes('Berlin')) return getCountryByCode('DE');
      if (tz.includes('Paris')) return getCountryByCode('FR');
      if (tz.includes('Singapore')) return getCountryByCode('SG');
      if (tz.includes('Sydney') || tz.includes('Melbourne')) return getCountryByCode('AU');
      if (tz.includes('Toronto') || tz.includes('Vancouver')) return getCountryByCode('CA');
    }
  } catch {
    // fallback
  }
  return COUNTRY_CODES[0];
}
