export function buildCreateUserPayload(form: { username: string; password: string; fullName: string; role: string; factoryIds: number[] }) {
  const username = form.username.trim();
  const fullName = form.fullName.trim();
  if (!username || !fullName) throw new Error('用户名和姓名必填');
  if (form.password.length < 6) throw new Error('初始密码至少 6 位');
  if (form.role !== 'SUPER_ADMIN' && form.factoryIds.length === 0) throw new Error('非超级管理员必须至少分配一个厂区');
  return { username, fullName, password: form.password, role: form.role, factoryIds: form.factoryIds };
}
