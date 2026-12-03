interface ModelRate {
  inputPer1M: number;
  outputPer1M: number;
}

const DEFAULT_RATE: ModelRate = {
  inputPer1M: 0.15,
  outputPer1M: 0.6,
};

const MODEL_RATES: Record<string, ModelRate> = {
  'gemini-2.5-flash': { inputPer1M: 0.15, outputPer1M: 0.6 },
  'gemini-2.5-pro': { inputPer1M: 1.25, outputPer1M: 5.0 },
  'gemini-2.0-flash': { inputPer1M: 0.1, outputPer1M: 0.4 },
  'text-embedding-004': { inputPer1M: 0.0, outputPer1M: 0.0 },
};

/**
 * Estimates USD cost for a single LLM or embedding call.
 */
export function estimateLlmCostUsd(model: string, tokensIn: number, tokensOut: number): number {
  const rate = MODEL_RATES[model] ?? DEFAULT_RATE;
  const inCost = (Math.max(0, tokensIn) / 1_000_000) * rate.inputPer1M;
  const outCost = (Math.max(0, tokensOut) / 1_000_000) * rate.outputPer1M;
  return Number((inCost + outCost).toFixed(8));
}
