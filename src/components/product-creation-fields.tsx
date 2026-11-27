'use client';

import { PRODUCT_DELIVERY_STAGES, type ProductBrief } from '@/src/domain/product-creation';
import { CODEX_MODELS, REASONING_EFFORTS, supportsModelReasoning, type ReasoningEffort } from '@/src/domain/model-settings';
import type { PlanningExecutionSettings } from '@/src/domain/planning';

export default function ProductCreationFields({ brief, errors, onChange, settings, onSettingsChange }: {
  brief: ProductBrief;
  errors: Record<string, string[]>;
  onChange: (brief: ProductBrief) => void;
  settings: PlanningExecutionSettings;
  onSettingsChange: (settings: Partial<PlanningExecutionSettings>) => void;
}) {
  const fields: Array<{ field: keyof ProductBrief; label: string; placeholder: string; error?: string; rows?: number }> = [
    { field: 'name', label: 'Product name', placeholder: 'Your product name', error: 'workflowName' },
    { field: 'requirements', label: 'Product idea and requirements', placeholder: 'Who is this for? What must it do? Paste requirements or give a file location in your project.', error: 'productRequirements', rows: 6 },
    { field: 'deliveryScope', label: 'Scope for this delivery', placeholder: 'Which features or phase should this workflow implement? Include acceptance criteria and platform or stack preferences.', error: 'deliveryScope', rows: 4 },
    { field: 'constitution', label: 'Constitution principles (optional)', placeholder: 'Engineering principles: maintainability, accessibility, testing, architecture conventions. Leave empty to review a proposal.', rows: 3 },
    { field: 'guardrails', label: 'Additional guardrails (optional)', placeholder: 'Security, data handling, dependency rules, mandatory checks, or actions that require approval.', rows: 3 }
  ];
  return <>
    <ol className="product-delivery-stages" aria-label="Product delivery stages">
      {PRODUCT_DELIVERY_STAGES.map((stage) => <li key={stage.name}><strong>{stage.name}</strong><span>{stage.description}</span></li>)}
    </ol>
    <p>Generate and review the workflow first. When you use it, choose a project folder and approve its execution settings. Documents and code are created during the run, with human decisions between stages.</p>
    <div className="create-fields structured-workflow-fields">
      {fields.slice(0, 3).map(({ field, label, placeholder, error, rows }) => <div className="wide workflow-part" key={field}>
        <div>
          <label htmlFor={`product-${field}`}>{label}</label>
          {rows ? <textarea id={`product-${field}`} rows={rows} value={brief[field]} placeholder={placeholder} aria-invalid={Boolean(error && errors[error])} onChange={(event) => onChange({ ...brief, [field]: event.target.value })} />
            : <input id={`product-${field}`} value={brief[field]} placeholder={placeholder} aria-invalid={Boolean(error && errors[error])} onChange={(event) => onChange({ ...brief, [field]: event.target.value })} />}
          {error && errors[error] && <p className="dash-field-error">{errors[error][0]}</p>}
        </div>
      </div>)}
      <details className="studio-disclosure create-advanced" open={Object.keys(errors).some((key) => key.startsWith('executionSettings.')) ? true : undefined}>
        <summary>Optional principles, guardrails, and model settings</summary>
        <div className="create-fields">
          {fields.slice(3).map(({ field, label, placeholder, rows }) => <div className="wide workflow-part" key={field}>
            <label htmlFor={`product-${field}`}>{label}</label>
            <textarea id={`product-${field}`} rows={rows} value={brief[field]} placeholder={placeholder} onChange={(event) => onChange({ ...brief, [field]: event.target.value })} />
          </div>)}
          <div className="wide workflow-part"><div>
        <label htmlFor="product-planning-model">Workflow creation model</label>
        <div className="library-controls">
          <select id="product-planning-model" value={settings.planningModel} onChange={(event) => onSettingsChange({ planningModel: event.target.value, planningReasoningEffort: supportsModelReasoning(event.target.value, settings.planningReasoningEffort) ? settings.planningReasoningEffort : 'medium' })}>
            {CODEX_MODELS.map((model) => <option key={model} value={model}>{model}</option>)}
          </select>
          <select aria-label="Product workflow creation reasoning effort" value={settings.planningReasoningEffort} onChange={(event) => onSettingsChange({ planningReasoningEffort: event.target.value as ReasoningEffort })}>
            {REASONING_EFFORTS.filter((effort) => supportsModelReasoning(settings.planningModel, effort)).map((effort) => <option key={effort} value={effort}>{effort}</option>)}
          </select>
        </div>
        <small>Execution models and permissions are reviewed separately in the graph and project assignment.</small>
        {Object.entries(errors).filter(([key]) => !['workflowName', 'productRequirements', 'deliveryScope'].includes(key)).map(([key, messages]) => <p className="dash-field-error" key={key}>{messages[0]}</p>)}
          </div></div>
        </div>
      </details>
    </div>
  </>;
}
