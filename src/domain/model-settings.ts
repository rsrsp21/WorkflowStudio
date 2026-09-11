export const CODEX_MODELS = ['gpt-6-astra', 'gpt-5.6-sol', 'gpt-5.6-terra', 'gpt-5.6-luna', 'gpt-5.5'] as const;
export const REASONING_EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'] as const;
export type ReasoningEffort = typeof REASONING_EFFORTS[number];
export interface ModelSettings { model?: string; reasoningEffort?: ReasoningEffort }
export interface ResolvedModelSettings { model: string; reasoningEffort: ReasoningEffort; modelSource: 'node' | 'workflow' | 'organization' | 'system'; reasoningSource: 'node' | 'workflow' | 'organization' | 'system' }
const MODEL_REASONING: Record<string, readonly ReasoningEffort[]> = {
  'gpt-6-astra': REASONING_EFFORTS,
  'gpt-5.6-sol': REASONING_EFFORTS,
  'gpt-5.6-terra': REASONING_EFFORTS,
  'gpt-5.6-luna': ['low', 'medium', 'high', 'xhigh', 'max'],
  'gpt-5.5': ['low', 'medium', 'high', 'xhigh']
};

export function validModelSettings(value?: ModelSettings) {
  return (!value?.model || /^[a-zA-Z0-9._-]{2,100}$/.test(value.model)) && (!value?.reasoningEffort || REASONING_EFFORTS.includes(value.reasoningEffort));
}

export function resolveModelSettings(node: ModelSettings | undefined, workflow: ModelSettings | undefined, organization: ModelSettings | undefined): ResolvedModelSettings {
  const system: Required<ModelSettings> = { model: process.env.CODEX_DEFAULT_MODEL || 'gpt-5.6-sol', reasoningEffort: (REASONING_EFFORTS.includes(process.env.CODEX_DEFAULT_REASONING_EFFORT as ReasoningEffort) ? process.env.CODEX_DEFAULT_REASONING_EFFORT : 'medium') as ReasoningEffort };
  const modelSource = node?.model ? 'node' : workflow?.model ? 'workflow' : organization?.model ? 'organization' : 'system';
  const reasoningSource = node?.reasoningEffort ? 'node' : workflow?.reasoningEffort ? 'workflow' : organization?.reasoningEffort ? 'organization' : 'system';
  return { model: node?.model || workflow?.model || organization?.model || system.model, reasoningEffort: node?.reasoningEffort || workflow?.reasoningEffort || organization?.reasoningEffort || system.reasoningEffort, modelSource, reasoningSource };
}

export function supportsModelReasoning(model: string, effort: ReasoningEffort) {
  return !MODEL_REASONING[model] || MODEL_REASONING[model].includes(effort);
}
