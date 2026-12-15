import { describe, it, expect, beforeEach } from 'vitest';
import { useConversionStore } from '../conversionStore';

describe('conversionStore Zustand store', () => {
  beforeEach(() => {
    useConversionStore.getState().clearAll();
  });

  it('initializes with empty jobs array and null activeJobId', () => {
    const state = useConversionStore.getState();
    expect(state.jobs).toEqual([]);
    expect(state.activeJobId).toBeNull();
    expect(state.getActiveJobsCount()).toBe(0);
  });

  it('adds a new conversion job with queued status', () => {
    const id = useConversionStore.getState().addJob({
      fileName: 'annual_report.pdf',
      fileSize: 1048576,
      toolId: 'pdf-compress',
    });

    const state = useConversionStore.getState();
    expect(state.jobs.length).toBe(1);
    expect(state.activeJobId).toBe(id);

    const job = state.getJob(id);
    expect(job).toBeDefined();
    expect(job?.fileName).toBe('annual_report.pdf');
    expect(job?.status).toBe('queued');
    expect(job?.progress).toBe(0);
    expect(state.getActiveJobsCount()).toBe(1);
  });

  it('transitions job to processing state via startJob', () => {
    const id = useConversionStore.getState().addJob({
      fileName: 'receipt.png',
      fileSize: 50000,
      toolId: 'ocr-extract',
    });

    useConversionStore.getState().startJob(id);
    const job = useConversionStore.getState().getJob(id);
    expect(job?.status).toBe('processing');
    expect(job?.progress).toBeGreaterThanOrEqual(5);
  });

  it('updates progress incrementally and auto-completes at 100%', () => {
    const id = useConversionStore.getState().addJob({
      fileName: 'slides.pptx',
      fileSize: 2000000,
      toolId: 'pptx-to-pdf',
    });

    useConversionStore.getState().updateProgress(id, 45);
    let job = useConversionStore.getState().getJob(id);
    expect(job?.progress).toBe(45);
    expect(job?.status).toBe('processing');

    useConversionStore.getState().updateProgress(id, 100);
    job = useConversionStore.getState().getJob(id);
    expect(job?.progress).toBe(100);
    expect(job?.status).toBe('completed');
  });

  it('completes job with download URL and sets completedAt timestamp', () => {
    const id = useConversionStore.getState().addJob({
      fileName: 'input.docx',
      fileSize: 120000,
      toolId: 'docx-to-pdf',
    });

    useConversionStore.getState().completeJob(id, '/api/files/download/res_123.pdf');
    const job = useConversionStore.getState().getJob(id);
    expect(job?.status).toBe('completed');
    expect(job?.progress).toBe(100);
    expect(job?.downloadUrl).toBe('/api/files/download/res_123.pdf');
    expect(job?.completedAt).toBeDefined();
    expect(useConversionStore.getState().getActiveJobsCount()).toBe(0);
  });

  it('records error state and error message when failJob is called', () => {
    const id = useConversionStore.getState().addJob({
      fileName: 'corrupt.pdf',
      fileSize: 1000,
      toolId: 'pdf-repair',
    });

    useConversionStore.getState().failJob(id, 'Password protected document');
    const job = useConversionStore.getState().getJob(id);
    expect(job?.status).toBe('error');
    expect(job?.error).toBe('Password protected document');
    expect(useConversionStore.getState().getActiveJobsCount()).toBe(0);
  });

  it('cancels active job and removes from queue correctly', () => {
    const id1 = useConversionStore.getState().addJob({
      fileName: 'doc1.pdf',
      fileSize: 500,
      toolId: 'pdf-split',
    });
    const id2 = useConversionStore.getState().addJob({
      fileName: 'doc2.pdf',
      fileSize: 600,
      toolId: 'pdf-merge',
    });

    useConversionStore.getState().cancelJob(id1);
    expect(useConversionStore.getState().getJob(id1)?.status).toBe('cancelled');

    useConversionStore.getState().removeJob(id2);
    expect(useConversionStore.getState().getJob(id2)).toBeUndefined();
    expect(useConversionStore.getState().jobs.length).toBe(1);
  });

  it('clears completed and cancelled jobs while preserving active ones', () => {
    const id1 = useConversionStore.getState().addJob({ fileName: 'a.pdf', fileSize: 10, toolId: 'tool-a' });
    const id2 = useConversionStore.getState().addJob({ fileName: 'b.pdf', fileSize: 20, toolId: 'tool-b' });
    const id3 = useConversionStore.getState().addJob({ fileName: 'c.pdf', fileSize: 30, toolId: 'tool-c' });

    useConversionStore.getState().completeJob(id1, 'url-a');
    useConversionStore.getState().cancelJob(id2);
    // id3 remains queued

    useConversionStore.getState().clearCompleted();
    const remaining = useConversionStore.getState().jobs;
    expect(remaining.length).toBe(1);
    expect(remaining[0].id).toBe(id3);
  });
});
