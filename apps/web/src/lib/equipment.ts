export interface EquipmentCreateForm {
  code: string;
  name: string;
  typeId: string;
  factoryId: string;
  locationText: string;
  specifications: string;
  productionDate: string;
  expiryDate: string;
}

export function defaultEquipmentDates(now = new Date()): { productionDate: string; expiryDate: string } {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return { productionDate: `${y}-${m}-${d}`, expiryDate: `${y + 10}-${m}-${d}` };
}

export function buildEquipmentCreatePayload(form: EquipmentCreateForm) {
  const typeId = Number(form.typeId);
  const factoryId = Number(form.factoryId);
  if (!Number.isInteger(typeId) || typeId <= 0) throw new Error('请选择有效的器材类型');
  if (!Number.isInteger(factoryId) || factoryId <= 0) throw new Error('请选择有效的所属厂区');
  if (!form.productionDate || !form.expiryDate) throw new Error('请填写生产日期和有效截止日');
  if (form.expiryDate < form.productionDate) throw new Error('有效截止日不能早于生产日期');
  return {
    code: form.code.trim(),
    name: form.name.trim(),
    typeId,
    factoryId,
    locationText: form.locationText.trim(),
    specifications: form.specifications.trim() || null,
    productionDate: form.productionDate,
    expiryDate: form.expiryDate,
  };
}
