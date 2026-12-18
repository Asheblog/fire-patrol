export interface PresetChecklistItem {
  itemName: string;
  inputType: 'PASS_FAIL' | 'NUMBER';
  unit?: string;
  minValue?: number;
  maxValue?: number;
  sortOrder: number;
}

export interface PresetEquipmentType {
  code: string;
  name: string;
  category: string;
  defaultShelfLifeYears: number;
  items: PresetChecklistItem[];
}

/**
 * 内置 GB 25201 / GA 95 常见消防器材标准检查模板库
 */
export const GB_STANDARD_TEMPLATES: PresetEquipmentType[] = [
  {
    code: 'DRY_POWDER',
    name: '手提式干粉灭火器',
    category: '灭火器',
    defaultShelfLifeYears: 10,
    items: [
      { itemName: '压力表指针是否在绿色正常区（0.9~1.4 MPa）', inputType: 'PASS_FAIL', sortOrder: 1 },
      { itemName: '实测压力值（MPa）', inputType: 'NUMBER', unit: 'MPa', minValue: 0.9, maxValue: 1.4, sortOrder: 2 },
      { itemName: '保险销、铅封及喷管是否完好', inputType: 'PASS_FAIL', sortOrder: 3 },
      { itemName: '器具外观无锈蚀、变形或遮挡，标识清晰', inputType: 'PASS_FAIL', sortOrder: 4 },
    ],
  },
  {
    code: 'CO2',
    name: '二氧化碳灭火器',
    category: '灭火器',
    defaultShelfLifeYears: 12,
    items: [
      { itemName: '瓶体与喷筒无变形、裂纹与锈蚀', inputType: 'PASS_FAIL', sortOrder: 1 },
      { itemName: '称重损失是否低于 5%（实测重量 kg）', inputType: 'NUMBER', unit: 'kg', minValue: 12, maxValue: 25, sortOrder: 2 },
      { itemName: '保险销、铅封及软管完好', inputType: 'PASS_FAIL', sortOrder: 3 },
      { itemName: '摆放通风阴凉、无明显遮挡', inputType: 'PASS_FAIL', sortOrder: 4 },
    ],
  },
  {
    code: 'INDOOR_HYDRANT',
    name: '室内消火栓',
    category: '消火栓',
    defaultShelfLifeYears: 8,
    items: [
      { itemName: '箱门开启灵活、玻璃与门锁完好', inputType: 'PASS_FAIL', sortOrder: 1 },
      { itemName: '水带、水枪配置齐全无老化霉变', inputType: 'PASS_FAIL', sortOrder: 2 },
      { itemName: '栓口静水压力（MPa）', inputType: 'NUMBER', unit: 'MPa', minValue: 0.25, maxValue: 0.6, sortOrder: 3 },
      { itemName: '箱前无堆物遮挡、巡检标识清晰', inputType: 'PASS_FAIL', sortOrder: 4 },
    ],
  },
  {
    code: 'EMERGENCY_LIGHT',
    name: '消防应急照明灯',
    category: '应急疏散',
    defaultShelfLifeYears: 6,
    items: [
      { itemName: '断电测试应急强光点亮正常', inputType: 'PASS_FAIL', sortOrder: 1 },
      { itemName: '续航测试时长 ≥ 30 分钟（min）', inputType: 'NUMBER', unit: 'min', minValue: 30, maxValue: 180, sortOrder: 2 },
      { itemName: '灯体与指示箭头清晰完好', inputType: 'PASS_FAIL', sortOrder: 3 },
    ],
  },
];
