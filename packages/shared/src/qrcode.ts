/**
 * 统一码协议（Unified QR Protocol）
 * 约定每台消防器材二维码内容为：https://<domain>/q/<equipmentCode>
 * - 微信扫码：通过公众平台「扫普通链接二维码打开小程序」直接唤起小程序点检页
 * - 浏览器扫码：/q/:code 302 跳转至 /m/inspection/:code
 * - 兼容旧版 /m/inspection/:code 与裸编号
 */
export function buildUnifiedQrUrl(baseUrl: string, equipmentCode: string): string {
  const normalizedBase = baseUrl.replace(/\/+$/, '');
  const normalizedCode = encodeURIComponent(equipmentCode.trim());
  return `${normalizedBase}/q/${normalizedCode}`;
}

export function parseQrPayload(raw: string): string {
  const input = (raw || '').trim();
  if (!input) return '';

  // 1. 优先匹配统一码路径 /q/<code>
  try {
    const url = new URL(input);
    const segments = url.pathname.split('/').filter(Boolean);
    const qIdx = segments.indexOf('q');
    if (qIdx >= 0 && segments[qIdx + 1]) {
      return decodeURIComponent(segments[qIdx + 1]).trim();
    }
    // 2. 兼容旧版 /m/inspection/<code>
    const inspIdx = segments.indexOf('inspection');
    if (inspIdx >= 0 && segments[inspIdx + 1]) {
      return decodeURIComponent(segments[inspIdx + 1]).trim();
    }
    // 3. 查询参数 ?code= 或 ?qr=
    const queryCode = url.searchParams.get('code') || url.searchParams.get('qr') || url.searchParams.get('equipmentCode');
    if (queryCode) return queryCode.trim();
  } catch {
    // 非标准 URL，继续按相对路径或裸码处理
  }

  // 相对路径 /q/FP-A-0012
  const qMatch = input.match(/\/q\/([^/?#]+)/i);
  if (qMatch && qMatch[1]) return decodeURIComponent(qMatch[1]).trim();

  const legacyMatch = input.match(/\/m\/inspection\/([^/?#]+)/i);
  if (legacyMatch && legacyMatch[1]) return decodeURIComponent(legacyMatch[1]).trim();

  return input;
}
