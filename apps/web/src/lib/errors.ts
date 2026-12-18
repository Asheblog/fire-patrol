export function getErrorMessage(err: unknown, fallback: string): string {
  const message = (err as { response?: { data?: { message?: unknown } } } | null)?.response?.data?.message;
  if (Array.isArray(message) && message.length) return message.map(String).join('；');
  if (typeof message === 'string' && message.trim()) return message;
  return fallback;
}

export function getErrorStatus(err: unknown): number | undefined {
  return (err as { response?: { status?: number } } | null)?.response?.status;
}
