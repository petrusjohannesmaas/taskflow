import { call } from '../../lib/platform';

export type VaultStatus = { path: string; unlocked: boolean };

export type EntrySummary = {
  id: string;
  title: string;
  username: string;
  group: string;
  has_totp: boolean;
};

export type TotpCode = {
  code: string;
  valid_for: number;
  period: number;
  source: 'otp_field' | 'legacy_fields';
};

export type VaultField = 'username' | 'password';

export const vaultStatus = () => call<VaultStatus>('passwords_status');

export const openVault = (path: string) => call('passwords_open', { path });

// Unlocking returns every entry, so the screen only needs one call to start.
export const unlockVault = (password: string) => call<EntrySummary[]>('passwords_unlock', { password });

export const searchEntries = (query: string) => call<EntrySummary[]>('passwords_search', { query });

export const copyField = (id: string, field: VaultField) => call('passwords_copy_field', { id, field });

export const entryTotp = (id: string) => call<TotpCode>('passwords_totp', { id });

export type Quality = 'weak' | 'fair' | 'good' | 'excellent';

export type Generated = {
  value: string;
  entropy: number;
  quality: Quality;
};

export type PasswordOptions = {
  length: number;
  upper: boolean;
  lower: boolean;
  digits: boolean;
  symbols: boolean;
  extended: boolean;
};

export type PassphraseOptions = {
  words: number;
  separator: string;
  capitalise: boolean;
  includeNumber: boolean;
};

export const generatePassword = (options: PasswordOptions) => call<Generated>('generate_password', { options });

export const generatePassphrase = (options: PassphraseOptions) => call<Generated>('generate_passphrase', { options });

export const copyText = (text: string) => call('copy_text', { text });