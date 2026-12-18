import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Static & structural verification of Firestore rules against the Dirty Dozen security invariants.
 */
test('firestore.rules enforces Eight Pillars, Dirty Dozen, and RRA SDC Vault isolation', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');

  assert.match(rules, /rules_version = '2';/);
  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /iramuzijohn@gmail\.com/);
  assert.match(rules, /isValidId\(/);
  assert.match(rules, /request\.time/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);
  // Immutable ledgers must deny update and delete
  assert.match(rules, /match \/stockMovements\/\{movementId\}[\s\S]*?allow update, delete: if false;/);
  assert.match(rules, /match \/customerLedger\/\{entryId\}[\s\S]*?allow update, delete: if false;/);
  assert.match(rules, /match \/auditLogs\/\{auditId\}[\s\S]*?allow update, delete: if false;/);
  assert.match(rules, /match \/riskCases\/\{caseId\}[\s\S]*?isValidId\(caseId\)[\s\S]*?hasRole\(businessId/);
  assert.match(rules, /localLevyRate/);
  assert.match(rules, /ebmBranchCode/);
  assert.match(rules, /ebmCertSerial/);
  assert.match(rules, /ebmVerifiedAt/);
  assert.match(rules, /ebmEndpointUrl/);
  assert.match(rules, /ebmKeyPreview/);
  assert.match(rules, /ebmDeviceType/);
  assert.match(rules, /verified_production/);
  assert.match(rules, /incoming\(\)\.ebmMode != 'production_verified'/);
  // Owner-only encrypted RRA SDC Credential Vault checks
  assert.match(rules, /match \/ebmCredentials\/\{credId\}/);
  assert.match(rules, /allow get: if isValidId\(businessId\) && credId == 'active' && hasRole\(businessId, \['owner'\]\);/);
  assert.match(rules, /allow list, delete: if false;/);
  assert.match(rules, /aes256gcm:/);
  // AI Inventory Intelligence subcollections
  assert.match(rules, /match \/inventoryBatches\/\{batchId\}[\s\S]*?isValidId\(batchId\)[\s\S]*?hasRole\(businessId/);
  assert.match(rules, /match \/inventoryAlerts\/\{alertId\}[\s\S]*?isValidId\(alertId\)[\s\S]*?hasRole\(businessId/);
  assert.match(rules, /match \/stockTransfers\/\{transferId\}[\s\S]*?isValidId\(transferId\)[\s\S]*?hasRole\(businessId/);
  assert.match(rules, /data\.fromBranchId != data\.toBranchId/);
  assert.match(rules, /match \/saleReturns\/\{returnId\}[\s\S]*?isValidId\(returnId\)[\s\S]*?allow update, delete: if false;/);
});
