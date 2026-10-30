// Ephemeral UI positions only; cleared with identity/session.
const positions = new Map<string, {top: number}>();
export function rememberPosition(key: unknown, value: {top?: number} | null | undefined) {
  if (typeof key === "string" && typeof value?.top === "number" && Number.isFinite(value.top))
    positions.set(key, { top: Math.max(0, value.top) });
}
export const rememberedPosition = (key: string) => positions.get(key);
export const clearPositions = () => positions.clear();
