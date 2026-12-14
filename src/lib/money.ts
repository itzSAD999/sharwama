/** Money is always whole pesewas. 100 pesewas = GH₵ 1. */
export function cedis(pesewas: number): string {
  const v = pesewas / 100;
  return "GH₵ " + (Number.isInteger(v) ? v.toString() : v.toFixed(2));
}
