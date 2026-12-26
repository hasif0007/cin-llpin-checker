/**
 * Verified MCA reference codes used in 21-character Indian CINs.
 *
 * CIN layout:
 *   [1]     Listing status (L / U)
 *   [2-6]   5-digit NIC industry/activity code (displayed raw; intentionally unmapped here)
 *   [7-8]   2-letter State / ROC jurisdiction code
 *   [9-12]  4-digit year of incorporation
 *   [13-15] 3-letter company type / ownership code
 *   [16-21] 6-digit RoC registration sequence number
 *
 * Note: 5-digit NIC industry descriptions are intentionally omitted so the app
 * shows the raw digits rather than risking inaccurate labels.
 */

export type ListingStatusCode = 'L' | 'U';

export interface ListingStatusInfo {
  code: ListingStatusCode;
  label: string;
  description: string;
}

export const LISTING_STATUS_CODES: Record<ListingStatusCode, ListingStatusInfo> = {
  L: {
    code: 'L',
    label: 'Listed',
    description: 'Listed on a recognised Indian stock exchange.',
  },
  U: {
    code: 'U',
    label: 'Unlisted',
    description: 'Not listed on a recognised stock exchange.',
  },
};

export type RocCodeStatus = 'current' | 'legacy' | 'sub-roc' | 'new-2026';

export interface StateRocInfo {
  code: string;
  name: string;
  regionType: 'state' | 'ut' | 'roc';
  status: RocCodeStatus;
  rocLabel?: string;
  supersededBy?: string;
  effectiveDate?: string;
  notification?: string;
  note?: string;
}

const S_O_4850_E = 'MCA Notification S.O. 4850(E) (dated 23 Oct 2025, effective 16 Feb 2026)';

export const STATE_ROC_CODES: Record<string, StateRocInfo> = {
  // --- 28 Indian States (alphabetical by code) ---
  AP: { code: 'AP', name: 'Andhra Pradesh', regionType: 'state', status: 'current' },
  AR: { code: 'AR', name: 'Arunachal Pradesh', regionType: 'state', status: 'current' },
  AS: { code: 'AS', name: 'Assam', regionType: 'state', status: 'current' },
  BR: { code: 'BR', name: 'Bihar', regionType: 'state', status: 'current' },
  CT: {
    code: 'CT',
    name: 'Chhattisgarh',
    regionType: 'state',
    status: 'current',
    note: 'MCA CINs use CT for Chhattisgarh (unlike CG, which is commonly used in GST and other state lists).',
  },
  GA: { code: 'GA', name: 'Goa', regionType: 'state', status: 'current' },
  GJ: { code: 'GJ', name: 'Gujarat', regionType: 'state', status: 'current' },
  HP: { code: 'HP', name: 'Himachal Pradesh', regionType: 'state', status: 'current' },
  HR: { code: 'HR', name: 'Haryana', regionType: 'state', status: 'current' },
  JH: { code: 'JH', name: 'Jharkhand', regionType: 'state', status: 'current' },
  KA: { code: 'KA', name: 'Karnataka', regionType: 'state', status: 'current' },
  KL: { code: 'KL', name: 'Kerala', regionType: 'state', status: 'current' },
  MH: { code: 'MH', name: 'Maharashtra', regionType: 'state', status: 'current' },
  ML: { code: 'ML', name: 'Meghalaya', regionType: 'state', status: 'current' },
  MN: { code: 'MN', name: 'Manipur', regionType: 'state', status: 'current' },
  MP: { code: 'MP', name: 'Madhya Pradesh', regionType: 'state', status: 'current' },
  MZ: { code: 'MZ', name: 'Mizoram', regionType: 'state', status: 'current' },
  NL: { code: 'NL', name: 'Nagaland', regionType: 'state', status: 'current' },
  OD: {
    code: 'OD',
    name: 'Odisha',
    regionType: 'state',
    status: 'current',
    note: 'Current code for Odisha; older CINs may carry OR.',
  },
  OR: {
    code: 'OR',
    name: 'Odisha',
    regionType: 'state',
    status: 'legacy',
    supersededBy: 'OD',
    note: 'Legacy code for Odisha (formerly Orissa); newer registrations use OD.',
  },
  PB: { code: 'PB', name: 'Punjab', regionType: 'state', status: 'current' },
  RJ: { code: 'RJ', name: 'Rajasthan', regionType: 'state', status: 'current' },
  SK: { code: 'SK', name: 'Sikkim', regionType: 'state', status: 'current' },
  TN: { code: 'TN', name: 'Tamil Nadu', regionType: 'state', status: 'current' },
  TG: {
    code: 'TG',
    name: 'Telangana',
    regionType: 'state',
    status: 'legacy',
    supersededBy: 'TS',
    note: 'Initial/legacy code for Telangana; newer registrations use TS.',
  },
  TS: {
    code: 'TS',
    name: 'Telangana',
    regionType: 'state',
    status: 'current',
    note: 'Current code for Telangana; older CINs may carry TG.',
  },
  TR: { code: 'TR', name: 'Tripura', regionType: 'state', status: 'current' },
  UP: { code: 'UP', name: 'Uttar Pradesh', regionType: 'state', status: 'current' },
  UR: {
    code: 'UR',
    name: 'Uttarakhand',
    regionType: 'state',
    status: 'legacy',
    supersededBy: 'UT',
    note: 'Legacy code for Uttarakhand; newer registrations use UT.',
  },
  UT: {
    code: 'UT',
    name: 'Uttarakhand',
    regionType: 'state',
    status: 'current',
    note: 'Current code for Uttarakhand; older CINs may carry UR.',
  },
  WB: { code: 'WB', name: 'West Bengal', regionType: 'state', status: 'current' },

  // --- Union Territories ---
  AN: { code: 'AN', name: 'Andaman and Nicobar Islands', regionType: 'ut', status: 'current' },
  CH: { code: 'CH', name: 'Chandigarh', regionType: 'ut', status: 'current' },
  DD: {
    code: 'DD',
    name: 'Daman and Diu',
    regionType: 'ut',
    status: 'legacy',
    note: 'Merged in 2020 with Dadra and Nagar Haveli into a single Union Territory; retained in existing CINs.',
  },
  DL: { code: 'DL', name: 'Delhi', regionType: 'ut', status: 'current' },
  DN: {
    code: 'DN',
    name: 'Dadra and Nagar Haveli',
    regionType: 'ut',
    status: 'legacy',
    note: 'Merged in 2020 with Daman and Diu into a single Union Territory; retained in existing CINs.',
  },
  JK: { code: 'JK', name: 'Jammu and Kashmir', regionType: 'ut', status: 'current' },
  LD: { code: 'LD', name: 'Lakshadweep', regionType: 'ut', status: 'current' },
  LH: {
    code: 'LH',
    name: 'Ladakh',
    regionType: 'ut',
    status: 'current',
    note: 'Union Territory of Ladakh (note: some non-MCA registries such as GST use LA instead).',
  },
  PY: { code: 'PY', name: 'Puducherry', regionType: 'ut', status: 'current' },

  // --- City / Sub-ROC Legacy Codes ---
  PN: {
    code: 'PN',
    name: 'Maharashtra (Pune)',
    regionType: 'roc',
    status: 'sub-roc',
    rocLabel: 'ROC Pune',
    note: 'Sub-ROC code for companies registered under ROC Pune, Maharashtra (alongside MH).',
  },
  TZ: {
    code: 'TZ',
    name: 'Tamil Nadu (Coimbatore)',
    regionType: 'roc',
    status: 'sub-roc',
    rocLabel: 'ROC Coimbatore',
    note: 'Sub-ROC code for companies registered under ROC Coimbatore, Tamil Nadu (alongside TN).',
  },

  // --- New 2026 ROC Codes under MCA Notification S.O. 4850(E) ---
  DC: {
    code: 'DC',
    name: 'Delhi (Delhi-II)',
    regionType: 'roc',
    status: 'new-2026',
    rocLabel: 'ROC Delhi-II (Central Delhi)',
    effectiveDate: '2026-02-16',
    notification: S_O_4850_E,
    note: 'New jurisdiction carved out from ROC Delhi (covers Central, West, North, North-West, North-East Delhi, and Shahdara).',
  },
  UW: {
    code: 'UW',
    name: 'Uttar Pradesh (UP-II, Noida)',
    regionType: 'roc',
    status: 'new-2026',
    rocLabel: 'ROC Uttar Pradesh-II (Noida)',
    effectiveDate: '2026-02-16',
    notification: S_O_4850_E,
    note: 'New jurisdiction carved out for western Uttar Pradesh districts (including Noida / Gautam Buddh Nagar, Ghaziabad, and Meerut).',
  },
  MR: {
    code: 'MR',
    name: 'Maharashtra (Mumbai-II, Navi Mumbai)',
    regionType: 'roc',
    status: 'new-2026',
    rocLabel: 'ROC Mumbai-II (Navi Mumbai)',
    effectiveDate: '2026-02-16',
    notification: S_O_4850_E,
    note: 'New jurisdiction carved out for specified Maharashtra districts (including Thane, Raigad, Palghar, Nashik, and Aurangabad).',
  },
  ME: {
    code: 'ME',
    name: 'Maharashtra (Nagpur)',
    regionType: 'roc',
    status: 'new-2026',
    rocLabel: 'ROC Nagpur',
    effectiveDate: '2026-02-16',
    notification: S_O_4850_E,
    note: 'New jurisdiction for Nagpur and specified Vidarbha districts in Maharashtra.',
  },
  WR: {
    code: 'WR',
    name: 'West Bengal (Kolkata-II)',
    regionType: 'roc',
    status: 'new-2026',
    rocLabel: 'ROC Kolkata-II',
    effectiveDate: '2026-02-16',
    notification: S_O_4850_E,
    note: 'New jurisdiction covering West Bengal excluding the primary district of Kolkata.',
  },
};

/**
 * Common non-MCA codes users accidentally enter in the state/ROC slot.
 * Kept separate from STATE_ROC_CODES so they fail validation with a clear hint.
 */
export const STATE_ROC_CODE_HINTS: Record<string, { suggestedCode: string; message: string }> = {
  CG: {
    suggestedCode: 'CT',
    message: 'CG is used for Chhattisgarh in GST/state lists, but MCA CINs use CT.',
  },
};

export type CompanyTypeCode =
  | 'PTC'
  | 'PLC'
  | 'OPC'
  | 'NPL'
  | 'FTC'
  | 'FLC'
  | 'GOI'
  | 'SGC'
  | 'GAP'
  | 'GAT'
  | 'ULL'
  | 'ULT';

export interface CompanyTypeInfo {
  code: CompanyTypeCode;
  label: string;
  description: string;
  note?: string;
}

export const COMPANY_TYPE_CODES: Record<CompanyTypeCode, CompanyTypeInfo> = {
  PTC: {
    code: 'PTC',
    label: 'Private Limited Company',
    description: 'Company limited by shares with restrictions on share transfer and public offers.',
  },
  PLC: {
    code: 'PLC',
    label: 'Public Limited Company',
    description: 'Public company limited by shares.',
  },
  OPC: {
    code: 'OPC',
    label: 'One Person Company',
    description: 'Private company with a single member/shareholder.',
  },
  NPL: {
    code: 'NPL',
    label: 'Not-for-Profit (Section 8) Company',
    description: 'Licensed non-profit company (Section 8 of the Companies Act, 2013; formerly Section 25).',
  },
  FTC: {
    code: 'FTC',
    label: 'Subsidiary of a Foreign Company (Private)',
    description: 'Indian private limited company incorporated as a subsidiary of a foreign company.',
  },
  FLC: {
    code: 'FLC',
    label: 'Public Limited (FLC classification)',
    description: 'Public limited company carrying the MCA "FLC" class code.',
    note: 'Reference guides describe FLC inconsistently: many list it as "Financial Lease Company as Public Limited", while public filings also show FLC on non-leasing public limited companies (including Indian subsidiaries of foreign companies). Verify the exact class on the MCA master data portal.',
  },
  GOI: {
    code: 'GOI',
    label: 'Government of India Company',
    description: 'Company owned or controlled by the Central Government (51% or more shareholding).',
  },
  SGC: {
    code: 'SGC',
    label: 'State Government Company',
    description: 'Company owned or controlled by one or more State Governments (51% or more shareholding).',
  },
  GAP: {
    code: 'GAP',
    label: 'General Association – Public',
    description: 'Public general association / membership-based company.',
  },
  GAT: {
    code: 'GAT',
    label: 'General Association – Private',
    description: 'Private general association / membership-based company.',
  },
  ULL: {
    code: 'ULL',
    label: 'Public Company with Unlimited Liability',
    description: 'Public company where members’ liability is unlimited.',
  },
  ULT: {
    code: 'ULT',
    label: 'Private Company with Unlimited Liability',
    description: 'Private company where members’ liability is unlimited.',
  },
};
