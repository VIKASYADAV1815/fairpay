import { deviceRegion } from '@/lib/locale';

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

/** The phone's country for the picker (see deviceRegion); India if it isn't listed */
export function detectDeviceCountry(): CountryCode {
  return getCountryByCode(deviceRegion());
}
