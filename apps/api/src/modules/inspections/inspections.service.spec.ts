import { evaluateChecklist, computeFraudFlags } from './inspections.service';

describe('inspections domain rules', () => {
  it('evaluates numeric values against supplied template bounds (custom template, not item name)', () => {
    const res = evaluateChecklist([
      { itemName: '自定义压力', result: 'NORMAL', numericValue: 0.1, minValue: 0.2, maxValue: 0.5 },
      { itemName: '自定义温度', result: 'NORMAL', numericValue: 70, minValue: 60, maxValue: 80 },
      { itemName: '自定义重量', result: 'NORMAL', numericValue: 26, minValue: 12, maxValue: 25 },
    ]);
    expect(res.abnormalItems).toEqual(['自定义压力', '自定义重量']);
  });

  it('does not use old hardcoded name heuristics without template bounds', () => {
    const res = evaluateChecklist([
      { itemName: '实测压力值（MPa）', result: 'NORMAL', numericValue: 0.5 },
    ]);
    expect(res.hasAbnormal).toBe(false);
  });

  it('supports one-sided bounds', () => {
    const res = evaluateChecklist([
      { itemName: 'min only', result: 'NORMAL', numericValue: 4, minValue: 5 },
      { itemName: 'max only', result: 'NORMAL', numericValue: 6, maxValue: 5 },
    ]);
    expect(res.abnormalItems).toEqual(['min only', 'max only']);
  });

  it('flags abnormal when explicit result is ABNORMAL', () => {
    const res = evaluateChecklist([
      { itemName: '压力表指针正常', result: 'NORMAL', note: '' },
      { itemName: '铅封完好', result: 'ABNORMAL', note: '铅封断裂' },
    ]);
    expect(res.hasAbnormal).toBe(true);
    expect(res.abnormalItems).toEqual(['铅封完好']);
  });

  it('auto-flags numeric pressure gauge below 0.9 MPa threshold', () => {
    const res = evaluateChecklist([
      { itemName: '实测压力值（0.9~1.4 MPa）', result: 'NORMAL', note: '', numericValue: 0.72, minValue: 0.9, maxValue: 1.4 },
    ]);
    expect(res.hasAbnormal).toBe(true);
    expect(res.abnormalItems[0]).toContain('压力');
  });

  it('passes numeric pressure within allowed range', () => {
    const res = evaluateChecklist([
      { itemName: '实测压力值（0.9~1.4 MPa）', result: 'NORMAL', note: '', numericValue: 1.2, minValue: 0.9, maxValue: 1.4 },
    ]);
    expect(res.hasAbnormal).toBe(false);
  });

  it('marks fraud flag when missing geo evidence or outside 200m geofence', () => {
    expect(computeFraudFlags(undefined)).toContain('NO_GEO_EVIDENCE');
    expect(computeFraudFlags({ distanceMeters: 350 })).toEqual(['OUT_OF_GEOFENCE_350M']);
    expect(computeFraudFlags({ distanceMeters: 15 })).toEqual([]);
  });
});
