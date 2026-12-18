export type InspectionResult = 'NORMAL' | 'ABNORMAL';
export interface InspectionItemResult { result: InspectionResult; note: string; numericValue?: string }
export interface ChecklistTemplate { id: number; itemName: string; inputType: string; unit?: string }
export interface InspectionEquipment { code: string; equipmentType?: { checklistTemplates?: ChecklistTemplate[] } }

export interface InspectionPayload {
  equipmentCode: string;
  clientSubmissionId: string;
  overallResult: InspectionResult;
  description: string;
  inspectionImageUrls: string[];
  issueImageUrls: string[];
  checklistResults: Array<{
    templateId: number; itemName: string; result: InspectionResult; note: string; numericValue?: number; unit?: string;
  }>;
  source: 'H5';
  geoMeta: { channel: 'H5_WEB'; capturedAt: string };
}

export interface QueuedInspection extends InspectionPayload {
  lastError?: { status: number; message: string; at: string };
}

export interface SyncFailure {
  clientSubmissionId: string;
  equipmentCode: string;
  status: number;
  message: string;
}

export interface SyncResult {
  synced: number;
  failed: number;
  pending: number;
  failures: SyncFailure[];
  stopped: boolean;
}

export interface QueueStorage { getItem(key: string): string | null; setItem(key: string, value: string): void }

// 队列以登录用户 ID 分 key，退出、切换账号后互不代提交。
export function inspectionQueueKey(userId: number): string {
  return `fp_offline_queue:user:${userId}`;
}

export function newSubmissionId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // 非安全上下文的局域网 HTTP 没有 randomUUID，仍生成符合 uuid 校验的 v4 格式。
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function buildInspectionPayload(input: {
  equipment: InspectionEquipment;
  results: Record<number, InspectionItemResult>;
  description: string;
  photoUrl: string;
  clientSubmissionId: string;
}): InspectionPayload {
  const templates = input.equipment.equipmentType?.checklistTemplates ?? [];
  if (templates.length === 0) throw new Error('该器材类型尚未配置可用检查项，请联系管理员');
  if (!input.photoUrl) throw new Error('请先上传现场点检照片');

  const checklistResults = templates.map((t) => {
    const cur = input.results[t.id] ?? { result: 'NORMAL' as const, note: '' };
    if (t.inputType === 'NUMBER') {
      if (!cur.numericValue?.trim()) throw new Error(`请填写「${t.itemName}」的实测数值`);
      const numericValue = Number(cur.numericValue);
      if (!Number.isFinite(numericValue)) throw new Error(`「${t.itemName}」的实测数值无效`);
      return { templateId: t.id, itemName: t.itemName, result: cur.result, note: cur.note.trim(), numericValue, unit: t.unit };
    }
    return { templateId: t.id, itemName: t.itemName, result: cur.result, note: cur.note.trim(), unit: t.unit };
  });

  const hasAbnormal = checklistResults.some((i) => i.result === 'ABNORMAL');
  const abnormalWithoutNote = checklistResults.find((i) => i.result === 'ABNORMAL' && !i.note);
  if (abnormalWithoutNote) throw new Error(`请填写「${abnormalWithoutNote.itemName}」的异常说明`);
  const description = input.description.trim();
  if (hasAbnormal && !description) throw new Error('存在异常时请填写现场描述');
  if (!input.clientSubmissionId) throw new Error('缺少点检提交编号');

  return {
    equipmentCode: input.equipment.code,
    clientSubmissionId: input.clientSubmissionId,
    overallResult: hasAbnormal ? 'ABNORMAL' : 'NORMAL',
    description,
    inspectionImageUrls: [input.photoUrl],
    issueImageUrls: hasAbnormal ? [input.photoUrl] : [],
    checklistResults,
    source: 'H5',
    geoMeta: { channel: 'H5_WEB', capturedAt: new Date().toISOString() },
  };
}

export function readInspectionQueue(userId: number, storage: QueueStorage = localStorage): QueuedInspection[] {
  try {
    const parsed = JSON.parse(storage.getItem(inspectionQueueKey(userId)) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeInspectionQueue(userId: number, queue: QueuedInspection[], storage: QueueStorage = localStorage) {
  storage.setItem(inspectionQueueKey(userId), JSON.stringify(queue));
}

export function enqueueInspection(userId: number, payload: InspectionPayload, storage: QueueStorage = localStorage) {
  const queue = readInspectionQueue(userId, storage);
  if (!queue.some((p) => p.clientSubmissionId === payload.clientSubmissionId)) {
    queue.push({ ...payload });
    writeInspectionQueue(userId, queue, storage);
  }
  return queue;
}

export function removeInspectionFromQueue(userId: number, clientSubmissionId: string, storage: QueueStorage = localStorage) {
  const live = readInspectionQueue(userId, storage);
  writeInspectionQueue(userId, live.filter((p) => p.clientSubmissionId !== clientSubmissionId), storage);
}

export function clearFailedInspection(userId: number, clientSubmissionId: string, storage: QueueStorage = localStorage) {
  removeInspectionFromQueue(userId, clientSubmissionId, storage);
}

const flushingByUser = new Map<number, { promise: Promise<SyncResult>; signal?: AbortSignal }>();

function errorDetails(err: unknown): { status?: number; message: string } {
  const res = err as { response?: { status?: number; data?: { message?: unknown } } } | null;
  const raw = res?.response?.data?.message;
  if (Array.isArray(raw)) return { status: res?.response?.status, message: raw.map(String).join('；') };
  return {
    status: res?.response?.status,
    message: typeof raw === 'string' && raw.trim() ? raw : err instanceof Error ? err.message : '提交失败',
  };
}

export function flushOfflineInspections(
  userId: number,
  submit: (payload: InspectionPayload, signal?: AbortSignal) => Promise<unknown>,
  storage: QueueStorage = localStorage,
  options: { signal?: AbortSignal } = {},
): Promise<SyncResult> {
  const existing = flushingByUser.get(userId);
  if (existing && !existing.signal?.aborted) return existing.promise;
  const run = (async (): Promise<SyncResult> => {
    const snapshot = readInspectionQueue(userId, storage).map(({ lastError: _lastError, ...payload }) => payload);
    let synced = 0;
    const failures: SyncFailure[] = [];
    let stopped = false;
    for (const payload of snapshot) {
      if (options.signal?.aborted) {
        stopped = true;
        break;
      }
      try {
        await submit(payload, options.signal);
        if (options.signal?.aborted) {
          stopped = true;
          break;
        }
        synced += 1;
        // 同步等待期间可能有新条目入队；按 ID 从实时队列删除，不覆盖快照外记录。
        removeInspectionFromQueue(userId, payload.clientSubmissionId, storage);
      } catch (err) {
        if (options.signal?.aborted) {
          stopped = true;
          break;
        }
        const { status, message } = errorDetails(err);
        if (status === 400 || status === 422) {
          // 业务校验失败：保留条目及错误原因供修正/移除，继续尝试后续条目。
          failures.push({ clientSubmissionId: payload.clientSubmissionId, equipmentCode: payload.equipmentCode, status, message });
          const live = readInspectionQueue(userId, storage);
          const target = live.find((p) => p.clientSubmissionId === payload.clientSubmissionId);
          if (target) {
            target.lastError = { status, message, at: new Date().toISOString() };
            writeInspectionQueue(userId, live, storage);
          }
          continue;
        }
        stopped = true;
        break; // 网络或服务异常：保留当前及后续条目，待下次恢复
      }
    }
    return {
      synced,
      failed: failures.length,
      pending: readInspectionQueue(userId, storage).length,
      failures,
      stopped,
    };
  })().finally(() => {
    if (flushingByUser.get(userId)?.promise === run) flushingByUser.delete(userId);
  });
  flushingByUser.set(userId, { promise: run, signal: options.signal });
  return run;
}

export function syncInspectionQueue(
  userId: number,
  submit: (payload: InspectionPayload, signal?: AbortSignal) => Promise<unknown>,
  storage: QueueStorage = localStorage,
  options: { signal?: AbortSignal } = {},
) {
  return flushOfflineInspections(userId, submit, storage, options);
}
