import { invoke } from '@tauri-apps/api/core';
export type LicensePlan = 'community' | 'professional' | 'team';
export type LicenseFeature = 'sqlEditor' | 'tableManagement' | 'basicGuardian' | 'advancedTransfer' | 'backupRestore' | 'synchronization' | 'advancedGuardian' | 'teamManagement';
export interface LicenseStatus {
  schemaVersion: number;
  plan: LicensePlan;
  state: 'unactivated' | 'active' | 'expired' | 'revalidationRequired' | 'clockInvalid' | 'unavailable';
  expiresAt: number | null;
  offlineUntil: number | null;
  activationAvailable: boolean;
  enforcementEnabled: boolean;
  entitlements: LicenseFeature[];
}
/** Informational only. Do not use this foundation to enforce paid features. */
export function loadLicenseStatus(): Promise<LicenseStatus> {
  return invoke<LicenseStatus>('licensing_status');
}

export interface DeviceIdentity {
  publicKey: string;
  deviceId: string;
}
/** Initializes or retrieves the public installation identity; never returns private material. */
export function loadDeviceIdentity(): Promise<DeviceIdentity> {
  return invoke<DeviceIdentity>('licensing_device_identity');
}
