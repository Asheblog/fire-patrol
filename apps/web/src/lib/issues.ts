export function buildRectifyPayload(solution: string, fixedPhoto: string): { solution: string; fixedImageUrls: string[] } {
  const clean = solution.trim();
  if (clean.length < 2) throw new Error('请填写整改措施（至少 2 个字）');
  if (!fixedPhoto) throw new Error('请先上传整改后复拍照片');
  return { solution: clean, fixedImageUrls: [fixedPhoto] };
}

export function validateAudit(approved: boolean, auditNote: string): { approved: boolean; auditNote: string } {
  const note = auditNote.trim();
  if (!approved && !note) throw new Error('驳回时必须填写复核意见');
  return { approved, auditNote: note };
}
