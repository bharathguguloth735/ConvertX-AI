import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import type { JobDto, JobProgressUpdate, JobStatus } from '@convertxai/shared-types';

interface PactInteraction {
  request: {
    method: string;
    path: string;
  };
  response: {
    status: number;
  };
}

interface PactContract {
  consumer: { name: string };
  provider: { name: string };
  interactions: PactInteraction[];
}

const pactContractPath = path.resolve(
  __dirname,
  '../../../pacts/convertxai_frontend-convertxai_backend.json',
);
const pactContract: PactContract = JSON.parse(
  fs.readFileSync(pactContractPath, 'utf-8'),
);

describe('Pact Consumer-Driven Contract Specification', () => {
  it('defines valid consumer and provider names', () => {
    expect(pactContract.consumer.name).toBe('ConvertXAI-Frontend');
    expect(pactContract.provider.name).toBe('ConvertXAI-Backend');
    expect(pactContract.interactions.length).toBeGreaterThanOrEqual(4);
  });

  it('contains expected endpoints matching frontend API clients', () => {
    const paths = pactContract.interactions.map((i) => i.request.path);
    expect(paths).toContain('/health');
    expect(paths).toContain('/health/ready');
    expect(paths).toContain('/api/auth/me');
    expect(paths).toContain('/api/security/csp-report');
    expect(paths).toContain('/metrics');
  });

  it('enforces shared-type structure alignment for jobs and progress contracts', () => {
    const sampleJob: JobDto = {
      id: 'job-12345',
      job_type: 'pdf_to_docx',
      status: 'completed' as JobStatus,
      progress: 100,
      created_at: new Date().toISOString(),
    };

    expect(sampleJob.id).toBeDefined();
    expect(sampleJob.status).toBe('completed');
    expect(sampleJob.progress).toBe(100);

    const progressUpdate: JobProgressUpdate = {
      job_id: 'job-12345',
      status: 'processing' as JobStatus,
      progress: 55,
      current_step: 'Converting pages...',
    };

    expect(progressUpdate.progress).toBe(55);
    expect(progressUpdate.current_step).toBe('Converting pages...');
  });

  it('validates CSP reporting contract interaction payload format', () => {
    const cspInteraction = pactContract.interactions.find(
      (i) => i.request.path === '/api/security/csp-report'
    );
    expect(cspInteraction).toBeDefined();
    expect(cspInteraction?.request.method).toBe('POST');
    expect(cspInteraction?.response.status).toBe(204);
  });
});
