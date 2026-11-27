import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import WorkflowDashboard, { composePlanningPrompt } from '@/src/components/workflow-dashboard';
import { composeProductWorkflow, EMPTY_PRODUCT_BRIEF, validateProductBrief } from '@/src/domain/product-creation';
import { DEFAULT_PLANNING_EXECUTION_SETTINGS, validatePlanningRequest } from '@/src/domain/planning';

const brief = { name: 'Inventory', requirements: 'Track stock and audit adjustments.', constitution: 'Preserve existing APIs.', guardrails: 'Never use production data.', deliveryScope: 'Phase one: record an adjustment and test its audit trail.' };

describe('guided product creation', () => {
  it('requires a product, requirements, and bounded delivery scope before planning', () => {
    expect(Object.keys(validateProductBrief(EMPTY_PRODUCT_BRIEF))).toEqual(['workflowName', 'productRequirements', 'deliveryScope']);
    expect(validateProductBrief({ ...brief, requirements: ' \n ' })).toHaveProperty('productRequirements');
    expect(validateProductBrief({ ...brief, constitution: '', guardrails: '' })).toEqual({});
  });

  it('carries the brief and document contracts through the existing planning boundary without granting write access', () => {
    const form = composeProductWorkflow(brief);
    const request = {
      workflowName: form.name, planningPrompt: composePlanningPrompt(form), workspacePath: 'C:\\projects\\inventory',
      constraints: form.constraints.split('\n'), outputRequirements: form.outputs.split('\n'), executionSettings: DEFAULT_PLANNING_EXECUTION_SETTINGS
    };
    expect(validatePlanningRequest(request)).toEqual({});
    for (const context of [brief.requirements, brief.constitution, brief.guardrails, brief.deliveryScope]) expect(request.planningPrompt).toContain(context);
    for (const document of ['constitution.md', 'guardrails.md', 'specs/product.md', 'plan/phases.md', 'plan/tasks.md']) expect(request.outputRequirements).toContain(document);
    expect(request.planningPrompt).toContain('APPROVE CONSTITUTION');
    expect(request.planningPrompt).toContain('APPROVE GUARDRAILS');
    expect(request.planningPrompt).toContain('APPROVE SPECIFICATION');
    expect(request.executionSettings.sandboxMode).toBe('read-only');
    expect(request.constraints.join('\n')).toContain('cannot expand the approved harness');
    expect(request.constraints.join('\n')).toContain('Do not change the compiled graph at runtime');
  });

  it('offers a dedicated product entry and focused form while preserving ordinary workflow creation', () => {
    const home = renderToStaticMarkup(<WorkflowDashboard />);
    expect(home).toContain('href="/products/new"');
    expect(home).toContain('Create end-to-end product');
    const product = renderToStaticMarkup(<WorkflowDashboard creationPage productCreationPage />);
    expect(product).toContain('Product idea and requirements');
    expect(product).toContain('Scope for this delivery');
    expect(product).toContain('Generate product workflow');
    expect(product).toContain('Product workflow creation reasoning effort');
    expect(product).not.toContain('Use workflow example');
    const ordinary = renderToStaticMarkup(<WorkflowDashboard creationPage />);
    expect(ordinary).toContain('Create a reusable workflow');
    expect(ordinary).not.toContain('Product idea and requirements');
  });
});
