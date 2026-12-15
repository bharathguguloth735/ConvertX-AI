import React from 'react';
import { useLocation } from 'react-router-dom';
import { FileFlowBackground } from '@/components/FileFlowBackground';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { useMaintenanceStore } from '@/store/maintenanceStore';
import { useAuthStore } from '@/store/authStore';

export const SiteChrome: React.FC = () => {
  const { pathname } = useLocation();
  const { maintenanceMode } = useMaintenanceStore();
  const { user } = useAuthStore();
  const isAuthOrAdminRoute =
    pathname.startsWith('/admin') ||
    pathname === '/login' ||
    pathname === '/admin/login' ||
    pathname === '/reset-password';

  if (maintenanceMode && user?.role !== 'admin' && !isAuthOrAdminRoute) return null;
  if (
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/admin') ||
    pathname === '/tools/pdf/page-grid'
  ) {
    return null;
  }
  return (
    <>
      <FileFlowBackground />
      <Navbar />
    </>
  );
};

export const SiteFooter: React.FC = () => {
  const { pathname } = useLocation();
  const { maintenanceMode } = useMaintenanceStore();
  const { user } = useAuthStore();
  const isAuthOrAdminRoute =
    pathname.startsWith('/admin') ||
    pathname === '/login' ||
    pathname === '/admin/login' ||
    pathname === '/reset-password';

  if (maintenanceMode && user?.role !== 'admin' && !isAuthOrAdminRoute) return null;

  const hideFooter =
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/admin') ||
    pathname === '/tools/pdf/page-grid' ||
    pathname === '/developer' ||
    pathname === '/tools/ai/analyzer' ||
    pathname === '/ai-analyser' ||
    pathname === '/ai-analyzer';
  return hideFooter ? null : <Footer />;
};
