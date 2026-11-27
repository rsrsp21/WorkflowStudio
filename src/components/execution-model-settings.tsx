'use client';

import { CODEX_MODELS, OUTPUT_VERBOSITIES, REASONING_EFFORTS, type ModelSettings } from '@/src/domain/model-settings';

export default function ExecutionModelSettings({ id, settings, onChange, inheritLabel = 'Use default', availableModels, modelLabel = 'Model' }: { id: string; settings: ModelSettings; onChange: (settings: ModelSettings) => void; inheritLabel?: string; availableModels?: readonly string[]; modelLabel?: string }) {
  const models = availableModels ?? CODEX_MODELS;
  return <div className="execution-model-settings">
    <label htmlFor={`${id}-model`}>{modelLabel}</label><select id={`${id}-model`} value={settings.model ?? ''} onChange={(event) => onChange({ ...settings, model: event.target.value || undefined })}><option value="">{inheritLabel}</option>{settings.model && !models.includes(settings.model) && <option value={settings.model} disabled>{settings.model}{availableModels ? ' (unavailable in companion)' : ''}</option>}{models.map((model) => <option key={model} value={model}>{model}</option>)}</select>
    {availableModels && settings.model && !models.includes(settings.model) && <p className="field-help" role="alert">This model is unavailable in the connected companion. Choose an available model.</p>}
    <details className="studio-disclosure model-options">
      <summary>Reasoning and output detail</summary>
      <div>
        <label htmlFor={`${id}-reasoning`}>Reasoning effort</label><select id={`${id}-reasoning`} value={settings.reasoningEffort ?? ''} onChange={(event) => onChange({ ...settings, reasoningEffort: event.target.value as ModelSettings['reasoningEffort'] || undefined })}><option value="">{inheritLabel}</option>{REASONING_EFFORTS.map((effort) => <option key={effort} value={effort}>{effort}</option>)}</select>
        <label htmlFor={`${id}-verbosity`}>Output detail</label><select id={`${id}-verbosity`} value={settings.verbosity ?? ''} onChange={(event) => onChange({ ...settings, verbosity: event.target.value as ModelSettings['verbosity'] || undefined })}><option value="">{inheritLabel}</option>{OUTPUT_VERBOSITIES.map((verbosity) => <option key={verbosity} value={verbosity}>{verbosity}</option>)}</select>
      </div>
    </details>
  </div>;
}
