import Taro from '@tarojs/taro';
import { uploadImage, getOwnerId, request } from './api';
import {
  ApiError,
  queueStorageKey,
  syncQueuedInspections,
  type InspectionPayload,
  type QueuedInspection,
  type SyncOutcome,
} from './inspection-core';

export type { QueuedInspection } from './inspection-core';

export function getOfflineQueue(ownerId: number = getOwnerId()): QueuedInspection[] {
  const raw = Taro.getStorageSync(queueStorageKey(ownerId));
  if (Array.isArray(raw)) return raw as QueuedInspection[];
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as QueuedInspection[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function writeOfflineQueue(ownerId: number, items: QueuedInspection[]): void {
  Taro.setStorageSync(queueStorageKey(ownerId), items);
}

export function saveLocalPhoto(tempFilePath: string): string {
  if (!tempFilePath) throw new Error('缺少本地点检照片');
  return Taro.getFileSystemManager().saveFileSync(tempFilePath);
}

export function enqueueOffline(item: QueuedInspection, ownerId: number = getOwnerId()): void {
  const list = getOfflineQueue(ownerId);
  if (!list.some((x) => x.clientSubmissionId === item.clientSubmissionId)) {
    list.push(item);
    writeOfflineQueue(ownerId, list);
  }
}

export function clearOfflineQueue(ownerId: number = getOwnerId()): void {
  writeOfflineQueue(ownerId, []);
}

export async function submitInspection(payload: InspectionPayload): Promise<{ overallResult: string; issue?: { ticketNo: string } }> {
  return request('/api/inspections', { method: 'POST', data: payload as unknown as Record<string, unknown> });
}

const syncingByOwner = new Map<number, Promise<SyncOutcome>>();

export function syncOfflineQueue(ownerId: number = getOwnerId()): Promise<SyncOutcome> {
  const active = syncingByOwner.get(ownerId);
  if (active) return active;
  const task = syncQueuedInspections({
    read: () => getOfflineQueue(ownerId),
    write: (items) => writeOfflineQueue(ownerId, items),
    upload: (filePath) => uploadImage(filePath),
    submit: async (payload) => {
      const data = await request<{ synced: number; failed: number; results?: Array<{ ok: boolean; error?: string }> }>('/api/inspections/batch-sync', {
        method: 'POST',
        data: { items: [payload] },
      });
      const result = data?.results?.[0];
      if (data?.failed > 0 || !result?.ok) throw new ApiError(result?.error || '提交失败', 400);
      return result;
    },
  }).finally(() => {
    syncingByOwner.delete(ownerId);
  });
  syncingByOwner.set(ownerId, task);
  return task;
}
