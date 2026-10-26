// Ephemeral UI positions only; cleared with identity/session.
const positions = new Map();
export function rememberPosition(key, value) {
  if (typeof key === "string" && Number.isFinite(value?.top))
    positions.set(key, { top: Math.max(0, value.top) });
}
export const rememberedPosition = (key) => positions.get(key);
export const clearPositions = () => positions.clear();
