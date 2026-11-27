(function (globalScope) {
  const TOKENS_PER_MESSAGE = 3;
  const TOKENS_FOR_REPLY_PRIMER = 3;
  const CACHE_LIMIT = 4096;
  const encoder = new TextEncoder();

  function countWords(text) {
    return (text.match(/[\p{L}\p{M}\p{N}]+(?:['’-][\p{L}\p{M}\p{N}]+)*/gu) || []).length;
  }

  async function fingerprint(text) {
    const digest = await globalScope.crypto.subtle.digest("SHA-256", encoder.encode(text));
    return btoa(String.fromCharCode(...new Uint8Array(digest)));
  }

  async function countConversation(turns, {
    countTexts,
    cache = new Map(),
    signal,
    onProgress = () => {},
    batchSize = 32,
    batchCharacters = 100_000,
    cacheLimit = CACHE_LIMIT
  }) {
    const stats = {
      totalTokens: turns.length ? TOKENS_FOR_REPLY_PRIMER : 0,
      userTokens: 0, assistantTokens: 0,
      totalWords: 0, userWords: 0, assistantWords: 0, messageCount: turns.length,
      userMessageCount: 0, assistantMessageCount: 0
    };
    let offset = 0;
    while (offset < turns.length) {
      if (signal?.aborted) throw signal.reason || new Error("Counting cancelled");
      const batch = [];
      let characters = 0;
      while (offset + batch.length < turns.length && batch.length < batchSize) {
        const turn = turns[offset + batch.length];
        if (batch.length && characters + turn.text.length > batchCharacters) break;
        batch.push(turn);
        characters += turn.text.length;
      }
      const keys = await Promise.all(batch.map(({ text }) => fingerprint(text)));
      if (signal?.aborted) throw signal.reason || new Error("Counting cancelled");

      const missing = new Map();
      for (let index = 0; index < batch.length; index++) {
        if (!cache.has(keys[index])) missing.set(keys[index], batch[index].text);
      }
      if (missing.size) {
        onProgress(offset, turns.length);
        const counts = await countTexts([...missing.values()], signal);
        if (signal?.aborted) throw signal.reason || new Error("Counting cancelled");
        if (!Array.isArray(counts) || counts.length !== missing.size || counts.some((value) => !Number.isSafeInteger(value) || value < 0)) {
          throw new Error("Tokenizer returned invalid token counts");
        }
        let index = 0;
        for (const [key, text] of missing) {
          cache.set(key, {
            totalTokens: counts[index++] + TOKENS_PER_MESSAGE,
            wordCount: countWords(text)
          });
        }
      }

      for (let index = 0; index < batch.length; index++) {
        const { role } = batch[index];
        const key = keys[index];
        const { totalTokens, wordCount } = cache.get(key);
        stats.totalTokens += totalTokens;
        stats.totalWords += wordCount;
        stats[`${role}Tokens`] += totalTokens;
        stats[`${role}Words`] += wordCount;
        stats[`${role}MessageCount`] += 1;
      }
      while (cache.size > cacheLimit) cache.delete(cache.keys().next().value);
      offset += batch.length;
      if (missing.size) onProgress(offset, turns.length);
    }
    return stats;
  }

  const api = { countConversation };
  globalScope.__tokenCounterCounting = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
