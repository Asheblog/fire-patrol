import { describe, expect, it } from 'vitest';
import {
  buildUnifiedQrUrl,
  parseQrPayload,
  computeEquipmentLifecycle,
  normalizeHexColor,
  isValidHexColor,
  GB_STANDARD_TEMPLATES,
  brandingUpdateSchema,
  inspectionSubmitSchema,
  wechatBindSchema,
} from '../index';

describe('unified QR protocol', () => {
  it('builds unified /q/<code> URLs', () => {
    expect(buildUnifiedQrUrl('https://fire.demo-corp.com/', 'FP-A-0012')).toBe(
      'https://fire.demo-corp.com/q/FP-A-0012',
    );
  });

  it('parses unified URL, legacy URL, query param and raw code', () => {
    expect(parseQrPayload('https://fire.demo-corp.com/q/FP-A-0012')).toBe('FP-A-0012');
    expect(parseQrPayload('https://fire.example.com/m/inspection/FP-B-0099')).toBe('FP-B-0099');
    expect(parseQrPayload('https://fire.example.com/scan?code=FP-C-0033')).toBe('FP-C-0033');
    expect(parseQrPayload('/q/FP-D-0001')).toBe('FP-D-0001');
    expect(parseQrPayload('  FP-A-0007  ')).toBe('FP-A-0007');
  });

  it('keeps legacy labels compatible across relative paths, encodings and prefixes', () => {
    expect(parseQrPayload('/m/inspection/FP-B-0099')).toBe('FP-B-0099');
    expect(parseQrPayload('/inspection/FP-OLD-0001')).toBe('FP-OLD-0001');
    expect(parseQrPayload('https://fire.example.com/inspection/FP-OLD-0002')).toBe('FP-OLD-0002');
    expect(parseQrPayload('/m/inspection/FP-B-0099?from=label')).toBe('FP-B-0099');
    expect(parseQrPayload('https://fire.example.com/q/FP%2FA%20012')).toBe('FP/A 012');
    expect(parseQrPayload('https://fire.example.com/q/FP-A-0012?utm_source=print')).toBe('FP-A-0012');
    expect(parseQrPayload('https://fire.example.com/scan?equipmentCode=FP-C-0044')).toBe('FP-C-0044');
    expect(parseQrPayload('/q/%E0%A4%A')).toBe('%E0%A4%A');
    expect(parseQrPayload('https://fire.example.com/example/q/FP-FAKE')).toBe('https://fire.example.com/example/q/FP-FAKE');
    expect(parseQrPayload('https://fire.example.com/a/m/inspection/FP-FAKE')).toBe('https://fire.example.com/a/m/inspection/FP-FAKE');
    expect(parseQrPayload('')).toBe('');
  });
});

describe('GB 25201 / GA 95 lifecycle calculations', () => {
  it('computes dry powder 5-year hydrotest and 10-year expiry', () => {
    const res = computeEquipmentLifecycle(
      { category: '干粉灭火器 MFZ/ABC4', productionDate: '2018-01-01' },
      new Date('2026-12-19'),
    );
    expect(res.firstHydrotestDate.getFullYear()).toBe(2023);
    expect(res.expiryDate.getFullYear()).toBe(2028);
    expect(res.isExpired).toBe(false);
  });

  it('flags equipment within 30 days as near expiry', () => {
    const res = computeEquipmentLifecycle(
      { category: '干粉灭火器', productionDate: '2016-12-31' },
      new Date('2026-12-19'),
    );
    expect(res.daysUntilExpiry).toBeGreaterThanOrEqual(0);
    expect(res.daysUntilExpiry).toBeLessThanOrEqual(30);
    expect(res.isNearExpiry).toBe(true);
  });

  it('uses 12-year shelf life for CO2 extinguishers', () => {
    const res = computeEquipmentLifecycle(
      { category: '二氧化碳灭火器 MT/5', productionDate: '2018-05-01' },
      new Date('2026-12-19'),
    );
    expect(res.expiryDate.getFullYear()).toBe(2030);
  });

  it('rolls nextRechargeDate forward to the next future cycle after first hydrotest', () => {
    const res = computeEquipmentLifecycle(
      { category: '干粉灭火器', productionDate: '2018-01-01' },
      new Date('2026-12-19T00:00:00'),
    );
    expect(res.nextRechargeDate.getFullYear()).toBe(2027);
    expect(res.nextRechargeDate.getMonth()).toBe(0);
    expect(res.nextRechargeDate.getDate()).toBe(1);
  });

  it('clamps month-end dates and honors a custom recharge interval', () => {
    const monthEnd = computeEquipmentLifecycle(
      { category: '其他设施', productionDate: '2024-01-31', rechargeMonths: 1 },
      new Date('2024-01-01T00:00:00'),
    );
    expect(monthEnd.nextRechargeDate.toISOString().slice(0, 10)).toBe('2024-02-29');

    const customInterval = computeEquipmentLifecycle(
      { category: '干粉灭火器', productionDate: '2024-01-01', rechargeMonths: 12 },
      new Date('2024-06-01T00:00:00'),
    );
    expect(customInterval.nextRechargeDate.toISOString().slice(0, 10)).toBe('2025-01-01');
  });

  it('rejects zero, negative or non-finite recharge intervals', () => {
    for (const rechargeMonths of [0, -12, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => computeEquipmentLifecycle(
        { category: '干粉灭火器', productionDate: '2018-01-01', rechargeMonths },
        new Date('2026-12-19T00:00:00'),
      )).toThrow(/充装周期/);
    }
  });

  it('keeps the original production anchor when rolling month-end cycles', () => {
    const res = computeEquipmentLifecycle(
      { category: '其他设施', productionDate: '2024-01-31', rechargeMonths: 1 },
      new Date('2024-03-01T00:00:00'),
    );
    expect(res.nextRechargeDate.toISOString().slice(0, 10)).toBe('2024-03-31');

    const feb = computeEquipmentLifecycle(
      { category: '其他设施', productionDate: '2024-01-31', rechargeMonths: 1 },
      new Date('2024-01-01T00:00:00'),
    );
    expect(feb.nextRechargeDate.toISOString().slice(0, 10)).toBe('2024-02-29');
  });
});

describe('branding & schema validation', () => {
  it('binds WeChat only with the server-issued one-time bind ticket', () => {
    const ok = wechatBindSchema.safeParse({ bindTicket: '0123456789abcdef', username: 'inspector_001', password: 'secret1' });
    expect(ok.success).toBe(true);
    const legacyOpenid = wechatBindSchema.safeParse({ openid: 'wx-pending-openid', username: 'inspector_001', password: 'secret1' });
    expect(legacyOpenid.success).toBe(false);
    const shortTicket = wechatBindSchema.safeParse({ bindTicket: 'short', username: 'inspector_001', password: 'secret1' });
    expect(shortTicket.success).toBe(false);
  });

  it('normalizes hex colors and validates 6-digit format', () => {
    expect(isValidHexColor('#2563EB')).toBe(true);
    expect(isValidHexColor('#fff')).toBe(false);
    expect(normalizeHexColor('#abc')).toBe('#AABBCC');
    expect(normalizeHexColor('invalid', '#0D9488')).toBe('#0D9488');
  });

  it('validates branding updates and rejects invalid hex', () => {
    const ok = brandingUpdateSchema.safeParse({ brandName: '示例科技', primaryColor: '#0D9488' });
    expect(ok.success).toBe(true);
    const bad = brandingUpdateSchema.safeParse({ brandName: '示例科技', primaryColor: 'blue' });
    expect(bad.success).toBe(false);
  });

  it('validates inspection submission and requires photo evidence', () => {
    const ok = inspectionSubmitSchema.safeParse({
      equipmentCode: 'FP-A-0012',
      overallResult: 'NORMAL',
      inspectionImageUrls: ['/uploads/demo.jpg'],
      checklistResults: [{ itemName: '压力表指针正常', result: 'NORMAL', note: '' }],
      source: 'MINIPROGRAM',
    });
    expect(ok.success).toBe(true);

    const missingPhoto = inspectionSubmitSchema.safeParse({
      equipmentCode: 'FP-A-0012',
      overallResult: 'NORMAL',
      inspectionImageUrls: [],
      checklistResults: [{ itemName: '压力表指针正常', result: 'NORMAL', note: '' }],
    });
    expect(missingPhoto.success).toBe(false);
  });

  it('ships GB standard presets with both PASS_FAIL and NUMBER items', () => {
    expect(GB_STANDARD_TEMPLATES.length).toBeGreaterThanOrEqual(4);
    const numericItems = GB_STANDARD_TEMPLATES.flatMap((t) => t.items).filter((i) => i.inputType === 'NUMBER');
    expect(numericItems.length).toBeGreaterThanOrEqual(3);
  });
});
