import React from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import { ConvertXPageSkeleton } from '@/components/SkeletonLoaders';

// ─── Auth Guard (Protected User Dashboard) ───────────────────────────────────

export const RequireAuth: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuthStore();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

// ─── Admin Guard (Platform Management Portal) ────────────────────────────────

export const RequireAdmin: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, user } = useAuthStore();
  if (!isAuthenticated) return <Navigate to="/admin/login" replace />;
  if (user?.role !== 'admin') return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
};

// ─── Loading Fallback Page Skeleton ─────────────────────────────────────────

export const PageLoader: React.FC = () => <ConvertXPageSkeleton />;

// ─── PDF Dynamic Operation Wrapper Helper ────────────────────────────────────

export const PDFConvertWrapper: React.FC<{
  toolComponent: React.ComponentType<{ operation: string }>;
}> = ({ toolComponent: ToolComponent }) => {
  const [searchParams] = useSearchParams();
  const op = searchParams.get('op') || 'to_docx';
  return <ToolComponent operation={op} />;
};
