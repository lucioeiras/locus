/** Split on Unicode character boundaries and retain every character of the source. */
export async function splitSummaryTextByTokens(
  text: string,
  count: (text: string) => Promise<number>,
  budget = 1000
): Promise<string[]> {
  const characters = Array.from(text);
  const chunks: string[] = [];
  let offset = 0;
  while (offset < characters.length) {
    let low = 1;
    let high = Math.min(characters.length - offset, budget * 4);
    let length = 0;
    while (low <= high) {
      const middle = Math.floor((low + high) / 2);
      const candidate = characters.slice(offset, offset + middle).join('');
      if ((await count(candidate)) <= budget) {
        length = middle;
        low = middle + 1;
      } else high = middle - 1;
    }
    if (!length) throw new Error('Summary token budget too small');
    chunks.push(characters.slice(offset, offset + length).join(''));
    offset += length;
  }
  return chunks;
}
