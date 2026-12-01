// α,β-CROWN on a GPU (the abcrown-gpu image).

/**
 * A starting batch size for α,β-CROWN on a GPU with this much memory (GB). Its own example
 * settings (exp_configs, tuned on 24 GB GPUs) use 16384 for small networks such as ACAS Xu and
 * 1024 to 4096 for larger ones; these scale that by memory. Halve it after an out-of-memory error.
 */
export function suggestedBatchSize(memoryGB) {
  if (!memoryGB) return null;
  if (memoryGB < 7) return 1024;
  if (memoryGB < 10) return 2048;
  if (memoryGB < 14) return 4096;
  if (memoryGB < 20) return 8192;
  return 16384;
}
