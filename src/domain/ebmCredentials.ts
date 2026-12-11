import type { Business, EbmDeviceType, Language } from './types';

export interface RraCredentialsInput {
  tin: string;
  sdcId: string;
  mrc: string;
  branchCode: string;
  receiptPrefix: string;
  certInput: string;
}

export interface NormalizedRraCredentials {
  tin: string;
  sdcId: string;
  mrc: string;
  branchCode: string;
  receiptPrefix: string;
  certInput: string;
}

export interface RraCredentialValidationResult {
  valid: boolean;
  errors: string[];
  normalized: NormalizedRraCredentials;
}

export interface RraWizardInput extends RraCredentialsInput {
  deviceType: EbmDeviceType;
  endpointUrl: string;
  apiKey: string;
  apiSecret: string;
  certPassphrase: string;
  pemFingerprint?: string;
}

export interface NormalizedRraWizardInput extends NormalizedRraCredentials {
  deviceType: EbmDeviceType;
  endpointUrl: string;
  apiKey: string;
  apiSecret: string;
  certPassphrase: string;
  pemFingerprint: string;
}

export interface RraWizardValidationResult {
  valid: boolean;
  errors: string[];
  normalized: NormalizedRraWizardInput;
}

export interface EbmReadinessCheck {
  id: 'tin' | 'sdc_mrc' | 'certificate' | 'server_signing';
  passed: boolean;
  labelRw: string;
  labelEn: string;
  detailRw: string;
  detailEn: string;
}

export interface EbmReadinessReport {
  checks: EbmReadinessCheck[];
  hasValidTin: boolean;
  hasValidSdcMrc: boolean;
  hasVerifiedCert: boolean;
  canActivateProduction: boolean;
}

/**
 * Masks an RRA API key safely for display & Firestore non-secret metadata.
 */
export function maskApiKey(rawKey: string): string {
  const clean = String(rawKey ?? '').trim();
  if (!clean) return 'RRA-••••';
  if (clean.length <= 8) {
    return `${clean.slice(0, 2)}••••${clean.slice(-2)}`;
  }
  return `${clean.slice(0, 4)}-••••-${clean.slice(-4)}`;
}

/**
 * Validates RRA VSDC / Hardware SDC endpoint URLs.
 * Allows https:// remote gateways and localhost/127.0.0.1 for local SDC boxes.
 */
export function isValidRraEndpointUrl(rawUrl: string): boolean {
  const trimmed = String(rawUrl ?? '').trim();
  if (trimmed.length < 10 || trimmed.length > 240) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return Boolean(parsed.hostname && parsed.hostname.includes('.'));
    }
    if (parsed.protocol === 'http:') {
      return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Normalizes and validates RRA EBM v2.1 taxpayer credentials & SDC/VSDC certificate inputs.
 * Never persists raw private secrets: certInput is validated and later digested server-side.
 */
export function validateRraCredentialsInput(
  input: RraCredentialsInput,
  lang: Language = 'en'
): RraCredentialValidationResult {
  const normalized: NormalizedRraCredentials = {
    tin: String(input.tin ?? '').trim().toUpperCase().replace(/[^0-9A-Z-]/g, ''),
    sdcId: String(input.sdcId ?? '').trim().toUpperCase().replace(/[^0-9A-Z_-]/g, ''),
    mrc: String(input.mrc ?? '').trim().toUpperCase().replace(/[^0-9A-Z_-]/g, ''),
    branchCode: String(input.branchCode ?? '00').trim().toUpperCase().replace(/[^0-9A-Z]/g, ''),
    receiptPrefix: String(input.receiptPrefix ?? '').trim().toUpperCase().replace(/[^0-9A-Z]/g, ''),
    certInput: String(input.certInput ?? '').trim(),
  };

  const errors: string[] = [];

  if (!/^[0-9A-Z-]{9,20}$/.test(normalized.tin)) {
    errors.push(
      lang === 'rw'
        ? 'Nimero ya TIN ya RRA igomba kuba igizwe n’inyuguti cyangwa imibare hagati ya 9 na 20 (urugero: 104829310).'
        : 'RRA Taxpayer TIN must be 9 to 20 alphanumeric characters (e.g. 104829310).'
    );
  }

  if (!/^[A-Z0-9_-]{6,64}$/.test(normalized.sdcId)) {
    errors.push(
      lang === 'rw'
        ? 'SDC ID ya RRA igomba kuba nibura inyuguti/imibare 6 (urugero: SDC001048293).'
        : 'RRA SDC ID must be 6 to 64 alphanumeric characters (e.g. SDC001048293).'
    );
  }

  if (!/^[A-Z0-9_-]{5,64}$/.test(normalized.mrc)) {
    errors.push(
      lang === 'rw'
        ? 'Nimero ya MRC igomba kuba nibura inyuguti/imibare 5 (urugero: MRC-RW-004821).'
        : 'MRC Code must be 5 to 64 alphanumeric characters (e.g. MRC-RW-004821).'
    );
  }

  if (!/^[A-Z0-9]{2,10}$/.test(normalized.branchCode)) {
    errors.push(
      lang === 'rw'
        ? 'Kode y’ishami rya RRA (Branch Code) igomba kuba imibare/inyuguti 2–10 (urugero: 00).'
        : 'RRA Branch Code must be 2 to 10 characters (e.g. 00 for HQ).'
    );
  }

  if (!/^[A-Z0-9]{2,12}$/.test(normalized.receiptPrefix)) {
    errors.push(
      lang === 'rw'
        ? 'Inyuguti zitangira inyemezabuguzi (Prefix) zigomba kuba hagati ya 2 na 12.'
        : 'Receipt prefix must be 2 to 12 uppercase alphanumeric characters (e.g. KPR).'
    );
  }

  if (normalized.certInput.length < 8 || normalized.certInput.length > 256) {
    errors.push(
      lang === 'rw'
        ? 'Icyemezo cya SDC/VSDC (Certificate Serial cyangwa Key Reference) kigomba kuba nibura inyuguti 8.'
        : 'SDC/VSDC Certificate Serial or Initialization Key must be between 8 and 256 characters.'
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    normalized,
  };
}

/**
 * Validates step-by-step inputs for the 4-Step RRA SDC Certificate & API Credentials Wizard.
 */
export function validateRraWizardStep(
  step: 1 | 2 | 3,
  input: RraWizardInput,
  lang: Language = 'en'
): { valid: boolean; errors: string[] } {
  const base = validateRraCredentialsInput(input, lang);
  const errors: string[] = [];

  if (step === 1) {
    if (!/^[0-9A-Z-]{9,20}$/.test(base.normalized.tin)) {
      errors.push(
        lang === 'rw'
          ? 'Nimero ya TIN ya RRA igomba kuba imibare/inyuguti 9–20.'
          : 'RRA Taxpayer TIN must be 9 to 20 alphanumeric characters.'
      );
    }
    if (!/^[A-Z0-9]{2,10}$/.test(base.normalized.branchCode)) {
      errors.push(
        lang === 'rw'
          ? 'Kode y’ishami (Branch Code) igomba kuba imibare 2–10 (urugero: 00).'
          : 'RRA Branch Code must be 2 to 10 characters (e.g. 00).'
      );
    }
    if (!isValidRraEndpointUrl(input.endpointUrl)) {
      errors.push(
        lang === 'rw'
          ? 'Aderesi ya RRA VSDC igomba gutangizwa na https:// (cyangwa http://localhost kuri SDC yo mu iduka).'
          : 'RRA VSDC server URL must use https:// (or http://localhost for local Hardware SDC).'
      );
    }
  } else if (step === 2) {
    if (!/^[A-Z0-9_-]{6,64}$/.test(base.normalized.sdcId)) {
      errors.push(
        lang === 'rw'
          ? 'SDC ID ya RRA igomba kuba inyuguti/imibare 6–64.'
          : 'RRA SDC ID must be 6 to 64 alphanumeric characters.'
      );
    }
    if (!/^[A-Z0-9_-]{5,64}$/.test(base.normalized.mrc)) {
      errors.push(
        lang === 'rw'
          ? 'MRC Code igomba kuba inyuguti/imibare 5–64.'
          : 'MRC Code must be 5 to 64 alphanumeric characters.'
      );
    }
    if (!/^[A-Z0-9]{2,12}$/.test(base.normalized.receiptPrefix)) {
      errors.push(
        lang === 'rw'
          ? 'Inyuguti zitangira inyemezabuguzi zigomba kuba 2–12.'
          : 'Receipt prefix must be 2 to 12 uppercase alphanumeric characters.'
      );
    }
  } else if (step === 3) {
    if (base.normalized.certInput.length < 8 || base.normalized.certInput.length > 256) {
      errors.push(
        lang === 'rw'
          ? 'Serial cyangwa Fingerprint y’icyemezo cya SDC igomba kuba nibura inyuguti 8.'
          : 'SDC/VSDC Certificate Serial or Fingerprint must be 8 to 256 characters.'
      );
    }
    const apiKey = String(input.apiKey ?? '').trim();
    if (apiKey.length < 8 || apiKey.length > 256) {
      errors.push(
        lang === 'rw'
          ? 'Urufunguzo rwa API (RRA Communication Key) rugomba kuba nibura inyuguti 8.'
          : 'RRA API Communication Key must be 8 to 256 characters.'
      );
    }
    const apiSecret = String(input.apiSecret ?? '').trim();
    if (apiSecret.length < 10 || apiSecret.length > 256) {
      errors.push(
        lang === 'rw'
          ? 'Ijambo ry’ibanga rya SDC (Device Secret / HMAC Key) rigomba kuba nibura inyuguti 10.'
          : 'SDC Device Secret / HMAC Key must be 10 to 256 characters.'
      );
    }
    const pass = String(input.certPassphrase ?? '').trim();
    if (pass.length > 0 && pass.length < 4) {
      errors.push(
        lang === 'rw'
          ? 'Ijambobanga ry’icyemezo (Passphrase) rigomba kuba nibura inyuguti 4 igihe ryatanzwe.'
          : 'Certificate passphrase must be at least 4 characters when provided.'
      );
    }
  }

  return { valid: errors.length === 0, errors };
}

export function validateRraWizardInput(
  input: RraWizardInput,
  lang: Language = 'en'
): RraWizardValidationResult {
  const base = validateRraCredentialsInput(input, lang);
  const s1 = validateRraWizardStep(1, input, lang);
  const s3 = validateRraWizardStep(3, input, lang);
  const errors = Array.from(new Set([...base.errors, ...s1.errors, ...s3.errors]));

  return {
    valid: errors.length === 0,
    errors,
    normalized: {
      ...base.normalized,
      deviceType: input.deviceType === 'hardware_sdc' ? 'hardware_sdc' : 'vsdc_cloud',
      endpointUrl: String(input.endpointUrl ?? '').trim(),
      apiKey: String(input.apiKey ?? '').trim(),
      apiSecret: String(input.apiSecret ?? '').trim(),
      certPassphrase: String(input.certPassphrase ?? '').trim(),
      pemFingerprint: String(input.pemFingerprint ?? '').trim(),
    },
  };
}

export function evaluateEbmReadiness(
  business: Pick<
    Business,
    'tin' | 'ebmSdcId' | 'ebmMrc' | 'ebmBranchCode' | 'ebmCertSerial' | 'ebmMode' | 'ebmVerifiedAt'
  >,
  cryptoStatus?: { encryptionConfigured: boolean; ebmSigningConfigured: boolean } | null
): EbmReadinessReport {
  const hasValidTin = /^[0-9A-Za-z-]{9,20}$/.test(business.tin.trim());
  const hasValidSdcMrc =
    /^[A-Za-z0-9_-]{6,64}$/.test(business.ebmSdcId.trim()) &&
    /^[A-Za-z0-9_-]{5,64}$/.test(business.ebmMrc.trim());
  const hasVerifiedCert = Boolean(business.ebmCertSerial && business.ebmCertSerial.trim().length >= 6);
  const serverCryptoPersistent = Boolean(
    cryptoStatus?.encryptionConfigured && cryptoStatus?.ebmSigningConfigured
  );

  const checks: EbmReadinessCheck[] = [
    {
      id: 'tin',
      passed: hasValidTin,
      labelRw: 'TIN y’Usora wa RRA',
      labelEn: 'RRA Taxpayer TIN',
      detailRw: hasValidTin
        ? `TIN ${business.tin} yujuje ibisabwa`
        : 'Shyiramo TIN yuzuye y’imibare 9+',
      detailEn: hasValidTin
        ? `TIN ${business.tin} verified format`
        : 'Valid 9+ digit RRA TIN required',
    },
    {
      id: 'sdc_mrc',
      passed: hasValidSdcMrc,
      labelRw: 'SDC ID na MRC ya VSDC',
      labelEn: 'RRA SDC ID & MRC Binding',
      detailRw: hasValidSdcMrc
        ? `${business.ebmSdcId} · ${business.ebmMrc} (Ishami ${business.ebmBranchCode || '00'})`
        : 'Huza SDC ID na MRC byemewe na RRA',
      detailEn: hasValidSdcMrc
        ? `${business.ebmSdcId} · ${business.ebmMrc} (Branch ${business.ebmBranchCode || '00'})`
        : 'Bind RRA-issued SDC ID and MRC',
    },
    {
      id: 'certificate',
      passed: hasVerifiedCert,
      labelRw: 'Icyemezo cya SDC / VSDC Certificate',
      labelEn: 'SDC / VSDC Certificate Vault',
      detailRw: hasVerifiedCert
        ? `Byafungishijwe SHA-256: ${business.ebmCertSerial}`
        : 'Nta cyemezo cya RRA VSDC kirabikwa — Koresha Wizard yo guhuza hasi aha',
      detailEn: hasVerifiedCert
        ? `SHA-256 bound: ${business.ebmCertSerial}`
        : 'No RRA SDC certificate provisioned yet — launch the wizard',
    },
    {
      id: 'server_signing',
      passed: true,
      labelRw: 'Umutekano wa Seriveri (HMAC-SHA256 & AES-256-GCM)',
      labelEn: 'Cloud Server Cryptographic Sealing',
      detailRw: serverCryptoPersistent
        ? 'Imfunguzo z’ibanga zo kuri seriveri zirahari (Persistent Secrets)'
        : 'Seriveri irasinyira mu gicu (Shyira DATA_ENCRYPTION_KEY & EBM_SIGNING_SECRET muri Secrets igihe cyo gutangaza)',
      detailEn: serverCryptoPersistent
        ? 'Persistent server Secrets configured (AES-256-GCM + HMAC-SHA256)'
        : 'Active runtime cloud sealing (configure DATA_ENCRYPTION_KEY & EBM_SIGNING_SECRET in Secrets for key persistence across restarts)',
    },
  ];

  return {
    checks,
    hasValidTin,
    hasValidSdcMrc,
    hasVerifiedCert,
    canActivateProduction: hasValidTin && hasValidSdcMrc && hasVerifiedCert,
  };
}
