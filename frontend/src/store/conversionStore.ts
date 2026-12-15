import { create } from 'zustand';

export interface ConversionJob {
  id: string;
  fileName: string;
  fileSize: number;
  toolId: string;
  status: 'queued' | 'processing' | 'completed' | 'error' | 'cancelled';
  progress: number;
  downloadUrl?: string;
  error?: string;
  createdAt: number;
  completedAt?: number;
}

export interface ConversionState {
  jobs: ConversionJob[];
  activeJobId: string | null;
  addJob: (job: { fileName: string; fileSize: number; toolId: string }) => string;
  startJob: (id: string) => void;
  updateProgress: (id: string, progress: number) => void;
  completeJob: (id: string, downloadUrl: string) => void;
  failJob: (id: string, error: string) => void;
  cancelJob: (id: string) => void;
  removeJob: (id: string) => void;
  clearCompleted: () => void;
  clearAll: () => void;
  getJob: (id: string) => ConversionJob | undefined;
  getActiveJobsCount: () => number;
}

export const useConversionStore = create<ConversionState>((set, get) => ({
  jobs: [],
  activeJobId: null,

  addJob: ({ fileName, fileSize, toolId }) => {
    const id = `job_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const newJob: ConversionJob = {
      id,
      fileName,
      fileSize,
      toolId,
      status: 'queued',
      progress: 0,
      createdAt: Date.now(),
    };
    set((state) => ({
      jobs: [newJob, ...state.jobs],
      activeJobId: state.activeJobId || id,
    }));
    return id;
  },

  startJob: (id) =>
    set((state) => ({
      jobs: state.jobs.map((job) =>
        job.id === id ? { ...job, status: 'processing', progress: Math.max(job.progress, 5) } : job
      ),
      activeJobId: id,
    })),

  updateProgress: (id, progress) =>
    set((state) => ({
      jobs: state.jobs.map((job) =>
        job.id === id
          ? {
              ...job,
              status: progress >= 100 ? 'completed' : 'processing',
              progress: Math.min(100, Math.max(0, progress)),
            }
          : job
      ),
    })),

  completeJob: (id, downloadUrl) =>
    set((state) => ({
      jobs: state.jobs.map((job) =>
        job.id === id
          ? {
              ...job,
              status: 'completed',
              progress: 100,
              downloadUrl,
              completedAt: Date.now(),
            }
          : job
      ),
      activeJobId: state.activeJobId === id ? null : state.activeJobId,
    })),

  failJob: (id, error) =>
    set((state) => ({
      jobs: state.jobs.map((job) =>
        job.id === id
          ? {
              ...job,
              status: 'error',
              error,
              completedAt: Date.now(),
            }
          : job
      ),
      activeJobId: state.activeJobId === id ? null : state.activeJobId,
    })),

  cancelJob: (id) =>
    set((state) => ({
      jobs: state.jobs.map((job) =>
        job.id === id ? { ...job, status: 'cancelled' } : job
      ),
      activeJobId: state.activeJobId === id ? null : state.activeJobId,
    })),

  removeJob: (id) =>
    set((state) => ({
      jobs: state.jobs.filter((job) => job.id !== id),
      activeJobId: state.activeJobId === id ? null : state.activeJobId,
    })),

  clearCompleted: () =>
    set((state) => ({
      jobs: state.jobs.filter((job) => job.status !== 'completed' && job.status !== 'cancelled'),
    })),

  clearAll: () => set({ jobs: [], activeJobId: null }),

  getJob: (id) => get().jobs.find((j) => j.id === id),

  getActiveJobsCount: () =>
    get().jobs.filter((j) => j.status === 'queued' || j.status === 'processing').length,
}));
