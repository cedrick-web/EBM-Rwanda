import React from 'react';
import type { Language } from '../domain/types';
import type { WorkspaceBundle } from '../services/cloudCommerce';
import { EbmCertificateWizard } from './EbmCertificateWizard';

interface EbmCredentialSetupModalProps {
  workspace: WorkspaceBundle;
  language: Language;
  cryptoStatus?: { encryptionConfigured: boolean; ebmSigningConfigured: boolean } | null;
  onClose: () => void;
  onActivated: () => Promise<void>;
}

export const EbmCredentialSetupModal: React.FC<EbmCredentialSetupModalProps> = ({
  workspace,
  language,
  cryptoStatus,
  onClose,
  onActivated,
}) => {
  return (
    <EbmCertificateWizard
      workspace={workspace}
      language={language}
      variant="modal"
      cryptoStatus={cryptoStatus}
      onClose={onClose}
      onActivated={onActivated}
    />
  );
};
