import Taro from '@tarojs/taro';

export interface QueuedInspection {
  clientSubmissionId: string;
  equipmentCode: string;
  overallResult: 'NORMAL' | 'ABNORMAL';
  description: string;
  inspectionImageUrls: string[];
  issueImageUrls: string[];
  checklistResults: Array<{ templateId?: number; itemName: string; result: 'NORMAL' | 'ABNORMAL'; note: string; numericValue?: number }>;
  source: 'MINIPROGRAM';
  geoMeta?: { lat?: number; lng?: number; distanceMeters?: number; channel?: string; capturedAt?: string };
  queuedAt: string;
}

const QUEUE_KEY = 'fp_mp_offline_queue';

export function getOfflineQueue(): QueuedInspection[] {
  return Taro.getStorageSync(QUEUE_KEY) || [];
}

export function enqueueOffline(item: QueuedInspection): void {
  const list = getOfflineQueue();
  if (!list.some((x) => x.clientSubmissionId === item.clientSubmissionId)) {
    list.push(item);
    Taro.setStorageSync(QUEUE_KEY, list);
  }
}

export function clearOfflineQueue(): void {
  Taro.setStorageSync(QUEUE_KEY, []);
}
