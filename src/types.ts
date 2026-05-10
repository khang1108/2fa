/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface OTPAccount {
  id: string;
  label: string;
  issuer: string;
  secret: string;
  icon?: string;
  createdAt: number;
}

export type OTPUpdateHandler = (accounts: OTPAccount[]) => void;
