export interface LifecycleInput {
  category: string;
  productionDate: Date | string;
  rechargeMonths?: number;
}

export interface LifecycleResult {
  prodDate: Date;
  firstHydrotestDate: Date;
  nextRechargeDate: Date;
  expiryDate: Date;
  daysUntilExpiry: number;
  isExpired: boolean;
  isNearExpiry: boolean;
}

function addYears(d: Date, years: number): Date {
  const out = new Date(d.getTime());
  const day = out.getDate();
  out.setDate(1);
  out.setFullYear(out.getFullYear() + years);
  const lastDay = new Date(out.getFullYear(), out.getMonth() + 1, 0).getDate();
  out.setDate(Math.min(day, lastDay));
  return out;
}

function addMonthsFromAnchor(anchor: Date, months: number): Date {
  const out = new Date(anchor.getTime());
  const day = out.getDate();
  out.setDate(1);
  out.setMonth(out.getMonth() + months);
  const lastDay = new Date(out.getFullYear(), out.getMonth() + 1, 0).getDate();
  out.setDate(Math.min(day, lastDay));
  return out;
}

/**
 * 依据 GB 25201 / GA 95 常见消防器材维保周期计算关键日期：
 * - 干粉灭火器：出厂满 5 年首次水压试验，此后每 2 年充装检修，干粉满 10 年报废
 * - 二氧化碳灭火器：满 5 年首检，每 2 年充装，满 12 年报废
 * - 室内外消火栓 / 应急照明等设施：默认 5 年大修周期
 */
export function computeEquipmentLifecycle(input: LifecycleInput, now: Date = new Date()): LifecycleResult {
  const prodDate = input.productionDate instanceof Date ? input.productionDate : new Date(input.productionDate);
  const cat = (input.category || '').toLowerCase();

  let scrapYears = 10;
  let defaultRechargeMonths = 24;

  if (cat.includes('二氧化碳') || cat.includes('co2') || cat.includes('mt/')) {
    scrapYears = 12;
    defaultRechargeMonths = 24;
  } else if (cat.includes('干粉') || cat.includes('mf') || cat.includes('abc')) {
    scrapYears = 10;
    defaultRechargeMonths = 24;
  } else if (cat.includes('消火栓') || cat.includes('应急') || cat.includes('烟感')) {
    scrapYears = 8;
    defaultRechargeMonths = 60;
  }
  const rechargeMonths = input.rechargeMonths ?? defaultRechargeMonths;
  if (!Number.isInteger(rechargeMonths) || rechargeMonths <= 0) {
    throw new RangeError('充装周期必须为正整数月');
  }

  const firstHydrotestDate = addYears(prodDate, 5);
  const cycleAnchor = now > firstHydrotestDate ? firstHydrotestDate : prodDate;
  const elapsedMonths = Math.max(0, (now.getFullYear() - cycleAnchor.getFullYear()) * 12 + now.getMonth() - cycleAnchor.getMonth());
  let nextCycle = Math.max(1, Math.ceil(elapsedMonths / rechargeMonths));
  let nextRechargeDate = addMonthsFromAnchor(cycleAnchor, nextCycle * rechargeMonths);
  while (nextRechargeDate.getTime() <= now.getTime()) {
    nextCycle += 1;
    nextRechargeDate = addMonthsFromAnchor(cycleAnchor, nextCycle * rechargeMonths);
  }
  const expiryDate = addYears(prodDate, scrapYears);

  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  const daysUntilExpiry = Math.ceil((expiryDate.getTime() - now.getTime()) / MS_PER_DAY);

  return {
    prodDate,
    firstHydrotestDate,
    nextRechargeDate,
    expiryDate,
    daysUntilExpiry,
    isExpired: daysUntilExpiry < 0,
    isNearExpiry: daysUntilExpiry >= 0 && daysUntilExpiry <= 30,
  };
}
