export const RoleCode = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  FACTORY_ADMIN: 'FACTORY_ADMIN',
  INSPECTOR: 'INSPECTOR',
  RECTIFIER: 'RECTIFIER',
  AUDITOR: 'AUDITOR',
} as const;
export type RoleCode = (typeof RoleCode)[keyof typeof RoleCode];

export const EquipmentStatus = {
  NORMAL: 'NORMAL',
  ABNORMAL: 'ABNORMAL',
  NEAR_EXPIRY: 'NEAR_EXPIRY',
  EXPIRED: 'EXPIRED',
  SCRAPPED: 'SCRAPPED',
} as const;
export type EquipmentStatus = (typeof EquipmentStatus)[keyof typeof EquipmentStatus];

export const InspectionResult = {
  NORMAL: 'NORMAL',
  ABNORMAL: 'ABNORMAL',
} as const;
export type InspectionResult = (typeof InspectionResult)[keyof typeof InspectionResult];

export const InspectionTaskStatus = {
  PENDING: 'PENDING',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
  OVERDUE: 'OVERDUE',
  SKIPPED: 'SKIPPED',
} as const;
export type InspectionTaskStatus = (typeof InspectionTaskStatus)[keyof typeof InspectionTaskStatus];

export const IssueStatus = {
  PENDING: 'PENDING',
  IN_PROGRESS: 'IN_PROGRESS',
  PENDING_AUDIT: 'PENDING_AUDIT',
  CLOSED: 'CLOSED',
  REJECTED: 'REJECTED',
} as const;
export type IssueStatus = (typeof IssueStatus)[keyof typeof IssueStatus];

export const IssueSeverity = {
  LOW: 'LOW',
  MEDIUM: 'MEDIUM',
  HIGH: 'HIGH',
  CRITICAL: 'CRITICAL',
} as const;
export type IssueSeverity = (typeof IssueSeverity)[keyof typeof IssueSeverity];

export const IssueSource = {
  MINIPROGRAM: 'MINIPROGRAM',
  H5: 'H5',
  WEB_MANUAL: 'WEB_MANUAL',
  PUBLIC_REPORT: 'PUBLIC_REPORT',
} as const;
export type IssueSource = (typeof IssueSource)[keyof typeof IssueSource];

export const ChecklistInputType = {
  PASS_FAIL: 'PASS_FAIL',
  NUMBER: 'NUMBER',
} as const;
export type ChecklistInputType = (typeof ChecklistInputType)[keyof typeof ChecklistInputType];

export const OAuthProvider = {
  WECHAT_MP: 'WECHAT_MP',
  WECOM: 'WECOM',
  DINGTALK: 'DINGTALK',
  FEISHU: 'FEISHU',
} as const;
export type OAuthProvider = (typeof OAuthProvider)[keyof typeof OAuthProvider];

export const AuditLevel = {
  DEBUG: 'DEBUG',
  INFO: 'INFO',
  WARN: 'WARN',
  ERROR: 'ERROR',
} as const;
export type AuditLevel = (typeof AuditLevel)[keyof typeof AuditLevel];
