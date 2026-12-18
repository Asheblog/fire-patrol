import { evaluateChecklist, computeFraudFlags } from './inspections.service';

describe('inspections domain rules', () => {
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
      { itemName: '实测压力值（0.9~1.4 MPa）', result: 'NORMAL', note: '', numericValue: 0.72 },
    ]);
    expect(res.hasAbnormal).toBe(true);
    expect(res.abnormalItems[0]).toContain('压力');
  });

  it('passes numeric pressure within allowed range', () => {
    const res = evaluateChecklist([
      { itemName: '实测压力值（0.9~1.4 MPa）', result: 'NORMAL', note: '', numericValue: 1.2 },
    ]);
    expect(res.hasAbnormal).toBe(false);
  });

  it('marks fraud flag when missing geo evidence or outside 200m geofence', () => {
    expect(computeFraudFlags(undefined)).toContain('NO_GEO_EVIDENCE');
    expect(computeFraudFlags({ distanceMeters: 350 })).toEqual(['OUT_OF_GEOFENCE_350M']);
    expect(computeFraudFlags({ distanceMeters: 15 })).toEqual([]);
  });
});
