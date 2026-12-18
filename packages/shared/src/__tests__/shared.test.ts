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
});

describe('branding & schema validation', () => {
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
