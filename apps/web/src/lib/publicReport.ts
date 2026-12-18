export interface PublicReportForm {
  factoryCode: string;
  locationText: string;
  description: string;
  reporterName: string;
  reporterPhone: string;
}

export function buildPublicReportPayload(form: PublicReportForm) {
  const factoryCode = form.factoryCode.trim();
  const locationText = form.locationText.trim();
  const description = form.description.trim();
  if (!factoryCode) throw new Error('请填写所属厂区编码');
  if (!locationText) throw new Error('请填写隐患位置');
  if (description.length < 4) throw new Error('问题描述至少填写 4 个字');
  return {
    factoryCode,
    locationText,
    description,
    ...(form.reporterName.trim() ? { reporterName: form.reporterName.trim() } : {}),
    ...(form.reporterPhone.trim() ? { reporterPhone: form.reporterPhone.trim() } : {}),
  };
}
