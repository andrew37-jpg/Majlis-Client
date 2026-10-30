// Values thrown by external libraries are not guaranteed to be Error objects.
export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
export function errorInfo(value: unknown) {
  const record = isRecord(value) ? value : {};
  return {
    name: typeof record.name === 'string' ? record.name : '',
    message: typeof record.message === 'string' ? record.message : 'Не удалось выполнить действие.',
    status: typeof record.status === 'number' || typeof record.status === 'string' ? record.status : undefined,
    errors: isRecord(record.errors) ? record.errors : {},
  };
}
