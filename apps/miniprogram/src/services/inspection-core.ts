export type InspectionResult = 'NORMAL' | 'ABNORMAL';

export interface TemplateItem {
  id: number;
  itemName: string;
  inputType: string;
  unit?: string;
}

export interface EquipmentInfo {
  code: string;
  name: string;
  locationText: string;
  specifications?: string;
  equipmentType?: { name: string; checklistTemplates?: TemplateItem[] };
}

export interface InspectionItemResult {
  result: InspectionResult;
  note: string;
  numericValue?: string;
}

export interface InspectionPayload {
  clientSubmissionId: string;
  equipmentCode: string;
  overallResult: InspectionResult;
  description: string;
  inspectionImageUrls: string[];
  issueImageUrls: string[];
  checklistResults: Array<{
    templateId: number;
    itemName: string;
    result: InspectionResult;
    note: string;
    numericValue?: number;
    unit?: string;
  }>;
  source: 'MINIPROGRAM';
  geoMeta: { channel: string; capturedAt: string; nfcUid?: string };
}

export interface QueuedInspection extends InspectionPayload {
  localPhotoPath?: string;
  queuedAt: string;
  lastError?: { status: number; message: string; at: string; details?: unknown };
}

export class ApiError extends Error {
  readonly status: number;
  readonly details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

export function parseApiError(status: number, data: unknown): ApiError {
  const body = data as { message?: unknown; details?: unknown } | null;
  const message = body?.message;
  if (Array.isArray(message)) return new ApiError(message.map(String).join('；'), status);
  if (typeof message === 'string' && message.trim()) return new ApiError(message, status, body?.details);
  return new ApiError(status > 0 ? `请求失败 (${status})` : '网络连接失败，请稍后重试', status);
}

export function newUuidV4(): string {
  const cryptoApi = globalThis.crypto;
  const bytes = new Uint8Array(16);
  if (typeof cryptoApi?.getRandomValues === 'function') {
    cryptoApi.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function queueStorageKey(ownerId: number): string {
  if (!Number.isInteger(ownerId) || ownerId <= 0) throw new RangeError('离线队列需要有效的登录账号');
  return `fp_mp_offline_queue:user:${ownerId}`;
}

export function safeDecodeParam(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function resolveAssetUrl(url: string, apiBase: string): string {
  const value = (url || '').trim();
  if (!value) return '';
  if (/^https?:\/\//i.test(value) || value.startsWith('wxfile://') || value.startsWith('http://usr/')) return value;
  return `${apiBase.replace(/\/+$/, '')}${value.startsWith('/') ? '' : '/'}${value}`;
}

export function resolveChecklist(
  equipment: EquipmentInfo,
  results: Record<number, InspectionItemResult>,
): InspectionPayload['checklistResults'] {
  const templates = equipment.equipmentType?.checklistTemplates ?? [];
  if (templates.length === 0) throw new Error('该器材类型尚未配置可用检查项，请联系管理员');
  return templates.map((t) => {
    const cur = results[t.id] ?? { result: 'NORMAL' as const, note: '' };
    const note = (cur.note || '').trim();
    if (cur.result === 'ABNORMAL' && !note) throw new Error(`请填写「${t.itemName}」的异常说明`);
    if (t.inputType === 'NUMBER') {
      const raw = cur.numericValue === undefined ? '' : String(cur.numericValue).trim();
      if (raw === '') throw new Error(`请填写「${t.itemName}」的实测数值`);
      const numericValue = Number(raw);
      if (!Number.isFinite(numericValue)) throw new Error(`「${t.itemName}」的实测数值无效`);
      return { templateId: t.id, itemName: t.itemName, result: cur.result, note, numericValue, unit: t.unit };
    }
    return { templateId: t.id, itemName: t.itemName, result: cur.result, note, unit: t.unit };
  });
}

export function validateInspection(
  equipment: EquipmentInfo,
  results: Record<number, InspectionItemResult>,
  description: string,
  hasPhoto = true,
): InspectionPayload['checklistResults'] {
  const checklistResults = resolveChecklist(equipment, results);
  const hasAbnormal = checklistResults.some((i) => i.result === 'ABNORMAL');
  if (!hasPhoto) throw new Error('请先拍摄并上传现场点检照片');
  if (hasAbnormal && !description.trim()) throw new Error('存在异常时请填写现场描述');
  return checklistResults;
}

export function buildQueuedInspection(input: {
  equipment: EquipmentInfo;
  results: Record<number, InspectionItemResult>;
  description: string;
  clientSubmissionId: string;
  photoUrl?: string;
  localPhotoPath?: string;
  nfcUid?: string;
  capturedAt: string;
}): QueuedInspection {
  const photoUrl = (input.photoUrl || '').trim();
  const localPhotoPath = (input.localPhotoPath || '').trim();
  const checklistResults = validateInspection(input.equipment, input.results, input.description, Boolean(photoUrl || localPhotoPath));
  const hasAbnormal = checklistResults.some((i) => i.result === 'ABNORMAL');
  const inspectionImageUrls = photoUrl ? [photoUrl] : [];
  return {
    clientSubmissionId: input.clientSubmissionId,
    equipmentCode: input.equipment.code,
    overallResult: hasAbnormal ? 'ABNORMAL' : 'NORMAL',
    description: input.description.trim(),
    inspectionImageUrls,
    issueImageUrls: hasAbnormal ? [...inspectionImageUrls] : [],
    checklistResults,
    source: 'MINIPROGRAM',
    geoMeta: {
      channel: 'WECHAT_MP',
      capturedAt: input.capturedAt,
      ...(input.nfcUid ? { nfcUid: input.nfcUid } : {}),
    },
    ...(localPhotoPath ? { localPhotoPath } : {}),
    queuedAt: input.capturedAt,
  };
}

export function stripQueuedInspection(item: QueuedInspection): InspectionPayload {
  const { localPhotoPath: _local, queuedAt: _queuedAt, lastError: _lastError, ...payload } = item;
  if (!payload.inspectionImageUrls.length) throw new Error('点检照片尚未上传，无法提交');
  if (payload.overallResult === 'ABNORMAL' && !payload.issueImageUrls.length) {
    payload.issueImageUrls = [...payload.inspectionImageUrls];
  }
  return payload;
}

export interface SyncOutcome {
  synced: number;
  failed: number;
  remaining: number;
  stopped: boolean;
  failures: Array<{ clientSubmissionId: string; equipmentCode: string; status: number; message: string }>;
}

export async function syncQueuedInspections(options: {
  read: () => QueuedInspection[];
  write: (items: QueuedInspection[]) => void;
  upload?: (localPath: string) => Promise<string>;
  submit: (payload: InspectionPayload) => Promise<unknown>;
}): Promise<SyncOutcome> {
  const snapshot = options.read();
  const failures: SyncOutcome['failures'] = [];
  let synced = 0;
  let stopped = false;
  for (const original of snapshot) {
    let item = original;
    try {
      if (!item.inspectionImageUrls.length) {
        if (!options.upload || !item.localPhotoPath) throw new Error('本地点检照片不可用，请重新拍摄');
        const url = await options.upload(item.localPhotoPath);
        item = { ...item, inspectionImageUrls: [url] };
        const liveAfterUpload = options.read();
        const target = liveAfterUpload.find((x) => x.clientSubmissionId === item.clientSubmissionId);
        if (target) {
          target.inspectionImageUrls = item.inspectionImageUrls;
          options.write(liveAfterUpload);
        }
      }
      await options.submit(stripQueuedInspection(item));
      synced += 1;
      options.write(options.read().filter((x) => x.clientSubmissionId !== item.clientSubmissionId));
    } catch (err) {
      const status = err instanceof ApiError ? err.status : -1;
      const isNetwork = status <= 0 || status >= 500;
      const isAuth = status === 401;
      if (!isNetwork && !isAuth) {
        const message = err instanceof Error ? err.message : '提交失败';
        failures.push({ clientSubmissionId: item.clientSubmissionId, equipmentCode: item.equipmentCode, status, message });
        const details = err instanceof ApiError ? err.details : undefined;
        const live = options.read();
        const target = live.find((x) => x.clientSubmissionId === item.clientSubmissionId);
        if (target) {
          target.inspectionImageUrls = item.inspectionImageUrls;
          target.lastError = { status, message, at: new Date().toISOString(), ...(details !== undefined ? { details } : {}) };
          options.write(live);
        }
        continue;
      }
      stopped = true;
      break;
    }
  }
  return { synced, failed: failures.length, remaining: options.read().length, stopped, failures };
}

function bytesToHex(buffer: ArrayBuffer | ArrayBufferView | number[] | undefined): string {
  if (!buffer) return '';
  const bytes = buffer instanceof ArrayBuffer
    ? new Uint8Array(buffer)
    : ArrayBuffer.isView(buffer)
      ? new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)
      : new Uint8Array(buffer);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function extractNfcUid(result: {
  id?: ArrayBuffer | ArrayBufferView | number[];
  messages?: Array<{ id?: ArrayBuffer | ArrayBufferView | number[] }>;
}): string {
  return bytesToHex(result.id) || bytesToHex(result.messages?.[0]?.id);
}
