import React, { useState, useRef, useEffect, Suspense } from 'react';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import { Home, Wrench, MessageSquare, User, Upload } from 'lucide-react';

const MobileCameraFlow = React.lazy(() =>
  import('./navbar/MobileCameraFlow').then((m) => ({ default: m.MobileCameraFlow }))
);
const MobileQuickUploadSheet = React.lazy(() =>
  import('./navbar/MobileQuickUploadSheet').then((m) => ({ default: m.MobileQuickUploadSheet }))
);

export const ResponsiveBottomNav: React.FC = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedFileForConvert, setSelectedFileForConvert] = useState<File | null>(null);
  const [selectedFilesForConvert, setSelectedFilesForConvert] = useState<File[]>([]);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);

  const isSubmittingRef = useRef(false);

  useEffect(() => {
    return () => {
      isSubmittingRef.current = false;
    };
  }, []);

  if (pathname.startsWith('/admin')) {
    return null;
  }

  const leftNavItems = [
    { to: '/', label: 'Home', icon: <Home className="w-[18px] h-[18px]" />, active: pathname === '/' },
    {
      to: '/tools',
      label: 'Tools',
      icon: <Wrench className="w-[18px] h-[18px]" />,
      active: pathname.startsWith('/tools') && !pathname.startsWith('/tools/ai/ask'),
    },
  ];

  const rightNavItems = [
    {
      to: '/tools/ai/ask',
      label: 'AI Chat',
      icon: <MessageSquare className="w-[18px] h-[18px]" />,
      active: pathname.startsWith('/tools/ai/ask') || pathname === '/ai-analyser' || pathname === '/ai-analyzer',
    },
    {
      to: '/dashboard/settings',
      label: 'Profile',
      icon: <User className="w-[18px] h-[18px]" />,
      active: pathname.startsWith('/dashboard') || pathname === '/m/profile',
    },
  ];

  const handleCameraCaptureFallback = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && !isSubmittingRef.current) {
      isSubmittingRef.current = true;
      setModalOpen(false);
      navigate('/tools/pdf/scan', {
        state: { capturedFile: file, from: pathname + (window.location.search || '') },
      });
      setTimeout(() => {
        isSubmittingRef.current = false;
      }, 1000);
    }
    e.target.value = '';
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const fileList = Array.from(files);
      setSelectedFileForConvert(fileList[0]);
      setSelectedFilesForConvert(fileList);
      setModalOpen(true);
    }
    e.target.value = '';
  };

  return (
    <>
      <input
        id="mobile-camera-capture"
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        onChange={handleCameraCaptureFallback}
        aria-label="Capture from camera fallback"
      />
      <input
        id="mobile-file-browse"
        type="file"
        multiple
        accept="*/*"
        className="sr-only"
        onChange={handleFileSelect}
        aria-label="Select files from device"
      />

      {cameraModalOpen && (
        <Suspense fallback={null}>
          <MobileCameraFlow
            open={cameraModalOpen}
            onClose={() => setCameraModalOpen(false)}
            onComplete={(capturedFile) => {
              navigate('/tools/pdf/scan', {
                state: { capturedFile, from: pathname + (window.location.search || '') },
              });
            }}
          />
        </Suspense>
      )}

      {modalOpen && (
        <Suspense fallback={null}>
          <MobileQuickUploadSheet
            open={modalOpen}
            selectedFile={selectedFileForConvert}
            selectedFiles={selectedFilesForConvert}
            pathname={pathname}
            onClose={() => setModalOpen(false)}
            onClearFile={() => {
              setSelectedFileForConvert(null);
              setSelectedFilesForConvert([]);
            }}
            onOpenCamera={() => {
              setModalOpen(false);
              setCameraModalOpen(true);
            }}
            onNavigate={(path, state) => navigate(path, state ? { state } : undefined)}
          />
        </Suspense>
      )}

      <nav
        id="responsive-bottom-nav"
        aria-label="Mobile Navigation Bar"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 overflow-visible"
      >
        <div className="absolute inset-0 bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl border-t border-slate-200/90 dark:border-slate-800/90 shadow-xl pointer-events-none" />

        <div className="relative z-10 flex items-center justify-around max-w-lg mx-auto px-2 py-1 safe-area-pb">
          {leftNavItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center justify-center flex-1 py-1 px-1.5 rounded-xl text-xs font-medium transition-all ${
                item.active
                  ? 'text-slate-900 dark:text-white font-bold'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <div className={`p-0.5 rounded-lg ${item.active ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white' : ''}`}>
                {item.icon}
              </div>
              <span className="text-[10px] leading-tight mt-0.5 tracking-tight font-medium">{item.label}</span>
            </Link>
          ))}

          <div className="flex items-center justify-center flex-1 px-1 -my-1 relative -top-1.5 z-20">
            <div className="p-1 rounded-full bg-white dark:bg-slate-900 shadow-md shadow-slate-900/10 ring-1 ring-slate-200/80 dark:ring-slate-700/80">
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="w-11 h-11 rounded-full bg-gradient-to-tr from-slate-900 to-slate-800 text-white flex items-center justify-center shadow-md shadow-slate-900/30 active:scale-95 hover:shadow-slate-900/45 transition-all cursor-pointer group"
                aria-label="Upload and Scan Files"
                id="mobile-center-add-btn"
              >
                <Upload className="w-6 h-6 stroke-[2.2] group-hover:-translate-y-0.5 transition-transform duration-200" />
              </button>
            </div>
          </div>

          {rightNavItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center justify-center flex-1 py-1 px-1.5 rounded-xl text-xs font-medium transition-all ${
                item.active
                  ? 'text-slate-900 dark:text-white font-bold'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <div className={`p-0.5 rounded-lg ${item.active ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white' : ''}`}>
                {item.icon}
              </div>
              <span className="text-[10px] leading-tight mt-0.5 tracking-tight font-medium">{item.label}</span>
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
};

export default ResponsiveBottomNav;
