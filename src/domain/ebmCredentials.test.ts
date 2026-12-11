import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateEbmReadiness,
  isValidRraEndpointUrl,
  maskApiKey,
  validateRraCredentialsInput,
  validateRraWizardInput,
  validateRraWizardStep,
} from './ebmCredentials';

test('validateRraCredentialsInput normalizes valid RRA credentials and rejects weak input', () => {
  const valid = validateRraCredentialsInput({
    tin: ' 104829310 ',
    sdcId: ' sdc001048293 ',
    mrc: ' mrc-rw-004821 ',
    branchCode: ' 00 ',
    receiptPrefix: ' kpr ',
    certInput: 'VSDC-RRA-2026-CERT-9941',
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.errors.length, 0);
  assert.equal(valid.normalized.tin, '104829310');
  assert.equal(valid.normalized.sdcId, 'SDC001048293');
  assert.equal(valid.normalized.mrc, 'MRC-RW-004821');
  assert.equal(valid.normalized.branchCode, '00');
  assert.equal(valid.normalized.receiptPrefix, 'KPR');

  const invalid = validateRraCredentialsInput(
    {
      tin: '123',
      sdcId: 'SD',
      mrc: 'M',
      branchCode: '',
      receiptPrefix: 'X',
      certInput: 'short',
    },
    'en'
  );
  assert.equal(invalid.valid, false);
  assert.equal(invalid.errors.length, 6);
});

test('validateRraWizardStep & isValidRraEndpointUrl validate endpoint security and API vault fields', () => {
  assert.equal(isValidRraEndpointUrl('https://vsdc.rra.gov.rw/ebm-api/v2'), true);
  assert.equal(isValidRraEndpointUrl('http://localhost:8080/vsdc'), true);
  assert.equal(isValidRraEndpointUrl('http://127.0.0.1:8080/vsdc'), true);
  assert.equal(isValidRraEndpointUrl('javascript:alert(1)'), false);
  assert.equal(isValidRraEndpointUrl('http://insecure-remote.example.com/api'), false);

  assert.equal(maskApiKey('RRA-COMM-9921-AB88'), 'RRA--••••-AB88');

  const baseWizard = {
    tin: '104829310',
    sdcId: 'SDC001048293',
    mrc: 'MRC-RW-004821',
    branchCode: '00',
    receiptPrefix: 'KPR',
    certInput: 'VSDC-RRA-2026-CERT-9941',
    deviceType: 'vsdc_cloud' as const,
    endpointUrl: 'https://vsdc.rra.gov.rw/ebm-api/v2',
    apiKey: 'RRA-LIVE-KEY-881209',
    apiSecret: 'super-secret-hmac-device-key-2026',
    certPassphrase: 'pass-2026',
  };

  assert.equal(validateRraWizardStep(1, baseWizard, 'en').valid, true);
  assert.equal(validateRraWizardStep(2, baseWizard, 'en').valid, true);
  assert.equal(validateRraWizardStep(3, baseWizard, 'en').valid, true);
  assert.equal(validateRraWizardInput(baseWizard, 'en').valid, true);

  const badWizard = { ...baseWizard, endpointUrl: 'ftp://evil.host', apiKey: '123', apiSecret: 'abc' };
  const badRes = validateRraWizardInput(badWizard, 'en');
  assert.equal(badRes.valid, false);
  assert.ok(badRes.errors.length >= 3);
});

test('evaluateEbmReadiness distinguishes sandbox vs provisioned production certificate', () => {
  const sandboxReport = evaluateEbmReadiness({
    tin: '104829310',
    ebmSdcId: 'SDC001048293',
    ebmMrc: 'MRC-RW-004821',
    ebmBranchCode: '00',
    ebmCertSerial: null,
    ebmMode: 'sandbox_simulation',
    ebmVerifiedAt: null,
  });
  assert.equal(sandboxReport.hasValidTin, true);
  assert.equal(sandboxReport.hasValidSdcMrc, true);
  assert.equal(sandboxReport.hasVerifiedCert, false);
  assert.equal(sandboxReport.canActivateProduction, false);

  const prodReport = evaluateEbmReadiness(
    {
      tin: '104829310',
      ebmSdcId: 'SDC001048293',
      ebmMrc: 'MRC-RW-004821',
      ebmBranchCode: '00',
      ebmCertSerial: 'CERT-A1B2C3D4E5F67890',
      ebmMode: 'production_verified',
      ebmVerifiedAt: '2026-12-11T08:00:00.000Z',
    },
    { encryptionConfigured: true, ebmSigningConfigured: true }
  );
  assert.equal(prodReport.hasVerifiedCert, true);
  assert.equal(prodReport.canActivateProduction, true);
});
