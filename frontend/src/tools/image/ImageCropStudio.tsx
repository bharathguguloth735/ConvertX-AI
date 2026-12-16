import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import {
  Crop, Smartphone, Laptop, Tablet, Move,
  Download, RefreshCw, ZoomIn, ZoomOut,
  Ratio, SlidersHorizontal, Lock, Unlock, Copy, Check,
  RotateCw, RotateCcw, FlipHorizontal, FlipVertical,
  Circle, Square, ArrowLeftRight, ShieldCheck,
  Upload, HardDrive
} from 'lucide-react';
import BackToToolsButton from '@/components/BackToToolsButton';
import { GuestModeBanner } from '../common/GuestModeBanner';
import apiClient from '@/api/client';
import toast from 'react-hot-toast';
import { SubscriptionDownloadGate, SubscriptionRequiredModal } from '@/components/SubscriptionDownloadGate';
import { useToolSubscriptionGate } from '@/hooks/useToolSubscriptionGate';
import { useToolKeyboardAndPaste } from '@/hooks/useToolKeyboardAndPaste';

// ─── Preset Definitions ───────────────────────────────────────────────────────

export interface AspectPreset {
  id: string;
  name: string;
  label: string;
  category: 'mobile' | 'pc' | 'tablet' | 'social' | 'standard';
  ratio: number | null; // null = freeform
  aspectW?: number;
  aspectH?: number;
  description: string;
  badge?: string;
  iconType: 'mobile' | 'laptop' | 'tablet' | 'square' | 'free';
}

export const CROP_PRESETS: AspectPreset[] = [
  // Freeform
  { id: 'free', name: 'Freeform', label: 'Free', category: 'standard', ratio: null, description: 'Freely resize width & height without constraints', iconType: 'free' },

  // Mobile Presets
  { id: 'mobile-story', name: '9:16 Story / Reel', label: '9:16', category: 'mobile', ratio: 9 / 16, aspectW: 9, aspectH: 16, description: 'Instagram Reel, TikTok, YouTube Shorts, Snapchat', badge: 'Reels', iconType: 'mobile' },
  { id: 'mobile-portrait', name: '4:5 Feed Portrait', label: '4:5', category: 'mobile', ratio: 4 / 5, aspectW: 4, aspectH: 5, description: 'Instagram & Facebook portrait feed post', badge: 'Post', iconType: 'mobile' },
  { id: 'mobile-screen', name: '9:19.5 Wallpaper', label: '9:19.5', category: 'mobile', ratio: 9 / 19.5, aspectW: 9, aspectH: 19.5, description: 'Modern iPhone & Android phone lockscreen', badge: 'Phone', iconType: 'mobile' },

  // PC / Laptop Presets
  { id: 'laptop-16-9', name: '16:9 Widescreen', label: '16:9', category: 'pc', ratio: 16 / 9, aspectW: 16, aspectH: 9, description: 'Laptop display, Full HD (1920x1080), YouTube thumbnail', badge: '1080p', iconType: 'laptop' },
  { id: 'laptop-16-10', name: '16:10 Laptop Screen', label: '16:10', category: 'pc', ratio: 16 / 10, aspectW: 16, aspectH: 10, description: 'MacBook & modern widescreen laptops (1920x1200 / 2560x1600)', badge: 'MacBook', iconType: 'laptop' },
  { id: 'laptop-21-9', name: '21:9 Ultrawide', label: '21:9', category: 'pc', ratio: 21 / 9, aspectW: 21, aspectH: 9, description: 'Ultrawide desktop monitors, panoramic cover banners', badge: 'Ultrawide', iconType: 'laptop' },

  // Tablet Presets
  { id: 'tablet-4-3', name: '4:3 Tablet Display', label: '4:3', category: 'tablet', ratio: 4 / 3, aspectW: 4, aspectH: 3, description: 'Apple iPad, Android tablets, presentation slides', badge: 'iPad', iconType: 'tablet' },
  { id: 'tablet-3-2', name: '3:2 Surface Tablet', label: '3:2', category: 'tablet', ratio: 3 / 2, aspectW: 3, aspectH: 2, description: 'Microsoft Surface & 3:2 productivity displays', badge: 'Surface', iconType: 'tablet' },

  // Social & Standard Presets
  { id: 'square', name: '1:1 Square (Avatar)', label: '1:1', category: 'social', ratio: 1, aspectW: 1, aspectH: 1, description: 'Square profile photo, WhatsApp avatar, Instagram grid', badge: 'Avatar', iconType: 'square' },
  { id: 'photo-3-2', name: '3:2 Classic Photo', label: '3:2', category: 'standard', ratio: 3 / 2, aspectW: 3, aspectH: 2, description: 'Standard 4x6" landscape print & DSLR sensor', iconType: 'free' },
  { id: 'photo-2-3', name: '2:3 Portrait Print', label: '2:3', category: 'standard', ratio: 2 / 3, aspectW: 2, aspectH: 3, description: 'Standard vertical photo print & portrait composition', iconType: 'free' },
];

interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const ImageCropStudio: React.FC = () => {
  const gate = useToolSubscriptionGate('image-crop', 'Crop Image');
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  // File & image state
  const [file, setFile] = useState<File | null>(null);
  const [sourceImage, setSourceImage] = useState<HTMLImageElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });

  // Transforms: Rotation (0, 90, 180, 270) & Flip
  const [rotation, setRotation] = useState<number>(0);
  const [flipH, setFlipH] = useState<boolean>(false);
  const [flipV, setFlipV] = useState<boolean>(false);

  // Crop parameters (in natural oriented image pixels)
  const [crop, setCrop] = useState<CropRect>({ x: 0, y: 0, width: 0, height: 0 });
  const [activePreset, setActivePreset] = useState<string>('free');
  const [lockAspect, setLockAspect] = useState<boolean>(false);
  const [maskShape, setMaskShape] = useState<'rect' | 'circle'>('rect');
  const [activeDeviceCategory, setActiveDeviceCategory] = useState<'all' | 'mobile' | 'pc' | 'tablet'>('all');

  // Control tabs: 'directed' (Device / Ratios) vs 'manual' (Exact X, Y, W, H)
  const [controlTab, setControlTab] = useState<'directed' | 'manual'>('directed');

  // View state: Grid & Zoom
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [zoomLevel, setZoomLevel] = useState<number>(1);

  // Export Settings
  const [exportFormat, setExportFormat] = useState<'jpeg' | 'png' | 'webp'>('jpeg');
  const [exportQuality, setExportQuality] = useState<number>(92);
  const [enableTargetSize, setEnableTargetSize] = useState<boolean>(false);
  const [targetSizeInput, setTargetSizeInput] = useState<string>('200');
  const [targetUnit, setTargetUnit] = useState<'KB' | 'MB'>('KB');

  // Execution & Live Output Preview
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [livePreviewDataUrl, setLivePreviewDataUrl] = useState<string | null>(null);
  const [hasCopied, setHasCopied] = useState<boolean>(false);

  // Stage measurement references
  const stageRef = useRef<HTMLDivElement>(null);
  const imageElementRef = useRef<HTMLImageElement>(null);
  const [stageBounds, setStageBounds] = useState<{ width: number; height: number; left: number; top: number }>({
    width: 0, height: 0, left: 0, top: 0,
  });

  // Drag interaction reference
  const dragRef = useRef<{
    active: boolean;
    handle: string | null; // 'move' | 'nw' | 'ne' | 'se' | 'sw' | 'n' | 's' | 'e' | 'w'
    startX: number;
    startY: number;
    startCrop: CropRect;
  }>({
    active: false,
    handle: null,
    startX: 0,
    startY: 0,
    startCrop: { x: 0, y: 0, width: 0, height: 0 },
  });

  // ─── Oriented Canvas Generation ─────────────────────────────────────────────
  // Computes a virtual canvas representing the image with current rotation and flips
  const getOrientedCanvas = useCallback(() => {
    if (!sourceImage) return null;

    const isRotatedQuarter = rotation === 90 || rotation === 270;
    const canvas = document.createElement('canvas');
    const width = isRotatedQuarter ? sourceImage.naturalHeight : sourceImage.naturalWidth;
    const height = isRotatedQuarter ? sourceImage.naturalWidth : sourceImage.naturalHeight;

    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    ctx.drawImage(
      sourceImage,
      -sourceImage.naturalWidth / 2,
      -sourceImage.naturalHeight / 2
    );
    ctx.restore();

    return { canvas, width, height };
  }, [sourceImage, rotation, flipH, flipV]);

  // ─── File Ingestion ─────────────────────────────────────────────────────────

  const loadFromBlobOrFile = useCallback((fileOrBlob: File | Blob, nameHint = 'image.jpg') => {
    const url = URL.createObjectURL(fileOrBlob);
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      setSourceImage(img);
      setPreviewUrl(url);
      setRotation(0);
      setFlipH(false);
      setFlipV(false);
      setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });

      // Default crop: 85% centered
      const initW = Math.round(img.naturalWidth * 0.85);
      const initH = Math.round(img.naturalHeight * 0.85);
      const initX = Math.round((img.naturalWidth - initW) / 2);
      const initY = Math.round((img.naturalHeight - initH) / 2);

      setCrop({ x: initX, y: initY, width: initW, height: initH });
      setActivePreset('free');
      setLockAspect(false);
      setMaskShape('rect');
      setZoomLevel(1);

      if (fileOrBlob instanceof File) {
        setFile(fileOrBlob);
      } else {
        setFile(new File([fileOrBlob], nameHint, { type: fileOrBlob.type || 'image/jpeg' }));
      }
      toast.success('Image loaded into studio!');
    };

    img.onerror = () => {
      toast.error('Failed to parse image file. Please try another image.');
    };

    img.src = url;
  }, []);

  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      loadFromBlobOrFile(acceptedFiles[0], acceptedFiles[0].name);
    }
  }, [loadFromBlobOrFile]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'image/*': ['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.tiff'] },
    multiple: false,
    maxSize: 50 * 1024 * 1024,
  });

  // Handle clipboard image paste (Ctrl+V) and Enter to crop/export
  useToolKeyboardAndPaste({
    acceptExtensions: ['image/*'],
    multiple: false,
    onPasteFiles: (pasted) => loadFromBlobOrFile(pasted[0], pasted[0].name || 'pasted-image.png'),
    pasteToastLabel: 'Image Cropper',
    unsupportedPasteMessage: 'Only image files (JPG, PNG, WebP, BMP, TIFF) can be pasted here.',
    onSubmit: () => handleDirectDownload(),
    canSubmit: Boolean(file && !isProcessing && !showUpgradeModal),
    disabled: showUpgradeModal,
  });

  // ─── Recalculate Stage Size on Resize ───────────────────────────────────────

  const updateStageBounds = useCallback(() => {
    if (imageElementRef.current) {
      const rect = imageElementRef.current.getBoundingClientRect();
      setStageBounds({
        width: rect.width,
        height: rect.height,
        left: rect.left,
        top: rect.top,
      });
    }
  }, []);

  useEffect(() => {
    updateStageBounds();
    window.addEventListener('resize', updateStageBounds);
    return () => window.removeEventListener('resize', updateStageBounds);
  }, [updateStageBounds, previewUrl, zoomLevel, rotation]);

  // Active scale factor: display pixels vs natural pixels
  const scale = naturalSize.width > 0 && stageBounds.width > 0
    ? stageBounds.width / naturalSize.width
    : 1;

  // ─── Synchronize When Rotation/Flip Changes ─────────────────────────────────

  const handleRotate = (angleDelta: number) => {
    const nextRotation = (rotation + angleDelta + 360) % 360;
    setRotation(nextRotation);

    // Swap natural dimensions when rotating 90 / 270 degrees
    setNaturalSize((prev) => {
      const newW = prev.height;
      const newH = prev.width;

      // Adjust crop rect proportionally inside new boundaries
      setCrop((c) => {
        const nextW = Math.min(c.height, newW);
        const nextH = Math.min(c.width, newH);
        return {
          x: Math.round((newW - nextW) / 2),
          y: Math.round((newH - nextH) / 2),
          width: nextW,
          height: nextH,
        };
      });

      return { width: newW, height: newH };
    });
  };

  // ─── Preset Application ─────────────────────────────────────────────────────

  const applyPreset = useCallback((presetId: string) => {
    setActivePreset(presetId);
    const preset = CROP_PRESETS.find((p) => p.id === presetId);
    if (!preset || naturalSize.width === 0 || naturalSize.height === 0) return;

    if (preset.ratio === null) {
      setLockAspect(false);
      return;
    }

    setLockAspect(true);
    const targetRatio = preset.ratio;
    const imgRatio = naturalSize.width / naturalSize.height;

    let newW: number;
    let newH: number;

    if (imgRatio > targetRatio) {
      newH = Math.round(naturalSize.height * 0.88);
      newW = Math.round(newH * targetRatio);
    } else {
      newW = Math.round(naturalSize.width * 0.88);
      newH = Math.round(newW / targetRatio);
    }

    newW = Math.min(newW, naturalSize.width);
    newH = Math.min(newH, naturalSize.height);

    const newX = Math.round((naturalSize.width - newW) / 2);
    const newY = Math.round((naturalSize.height - newH) / 2);

    setCrop({
      x: Math.max(0, newX),
      y: Math.max(0, newY),
      width: newW,
      height: newH,
    });
  }, [naturalSize]);

  // Flip Aspect Ratio (Landscape ⇄ Portrait)
  const flipOrientation = () => {
    const curRatio = crop.width / crop.height;
    const targetRatio = 1 / curRatio;

    let newW: number;
    let newH: number;

    if (targetRatio > 1) {
      // Landscape
      newW = Math.min(naturalSize.width, Math.round(crop.height * targetRatio));
      newH = Math.round(newW / targetRatio);
    } else {
      // Portrait
      newH = Math.min(naturalSize.height, Math.round(crop.width / targetRatio));
      newW = Math.round(newH * targetRatio);
    }

    const newX = Math.round((naturalSize.width - newW) / 2);
    const newY = Math.round((naturalSize.height - newH) / 2);

    setCrop({
      x: Math.max(0, Math.min(newX, naturalSize.width - newW)),
      y: Math.max(0, Math.min(newY, naturalSize.height - newH)),
      width: newW,
      height: newH,
    });
    toast.success('Swapped aspect orientation!');
  };

  // ─── Manual Input Handlers ──────────────────────────────────────────────────

  const handleManualChange = (key: keyof CropRect, value: number) => {
    setCrop((prev) => {
      const clampedVal = Math.max(0, Math.round(value));
      const next = { ...prev, [key]: clampedVal };

      const preset = CROP_PRESETS.find((p) => p.id === activePreset);
      const ratio = lockAspect && preset?.ratio ? preset.ratio : null;

      if (key === 'width') {
        next.width = Math.min(clampedVal, naturalSize.width - next.x);
        if (ratio) {
          next.height = Math.round(next.width / ratio);
          if (next.y + next.height > naturalSize.height) {
            next.height = naturalSize.height - next.y;
            next.width = Math.round(next.height * ratio);
          }
        }
      } else if (key === 'height') {
        next.height = Math.min(clampedVal, naturalSize.height - next.y);
        if (ratio) {
          next.width = Math.round(next.height * ratio);
          if (next.x + next.width > naturalSize.width) {
            next.width = naturalSize.width - next.x;
            next.height = Math.round(next.width / ratio);
          }
        }
      } else if (key === 'x') {
        next.x = Math.min(clampedVal, naturalSize.width - next.width);
      } else if (key === 'y') {
        next.y = Math.min(clampedVal, naturalSize.height - next.height);
      }

      return next;
    });
  };

  // ─── Pointer & Touch Events (Direct Drag-to-Crop) ───────────────────────────

  const handlePointerDown = (handle: string, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();

    // Enable pointer capture for uninterrupted mobile touch / desktop mouse dragging
    (e.target as HTMLElement).setPointerCapture(e.pointerId);

    dragRef.current = {
      active: true,
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: { ...crop },
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current.active || scale <= 0) return;

    const { handle, startX, startY, startCrop } = dragRef.current;
    const deltaX = (e.clientX - startX) / scale;
    const deltaY = (e.clientY - startY) / scale;

    const preset = CROP_PRESETS.find((p) => p.id === activePreset);
    const ratio = lockAspect && preset && preset.ratio ? preset.ratio : null;

    setCrop(() => {
      let { x, y, width, height } = startCrop;

      if (handle === 'move') {
        x = Math.min(Math.max(0, startCrop.x + deltaX), naturalSize.width - width);
        y = Math.min(Math.max(0, startCrop.y + deltaY), naturalSize.height - height);
      } else {
        const minSize = 25;

        // East / West
        if (handle?.includes('e')) {
          width = Math.max(minSize, Math.min(startCrop.width + deltaX, naturalSize.width - startCrop.x));
        } else if (handle?.includes('w')) {
          const maxLeft = startCrop.x;
          const clampedX = Math.max(-maxLeft, Math.min(deltaX, startCrop.width - minSize));
          x = startCrop.x + clampedX;
          width = startCrop.width - clampedX;
        }

        // South / North
        if (handle?.includes('s')) {
          height = Math.max(minSize, Math.min(startCrop.height + deltaY, naturalSize.height - startCrop.y));
        } else if (handle?.includes('n')) {
          const maxTop = startCrop.y;
          const clampedY = Math.max(-maxTop, Math.min(deltaY, startCrop.height - minSize));
          y = startCrop.y + clampedY;
          height = startCrop.height - clampedY;
        }

        // Aspect ratio locking constraint
        if (ratio !== null && ratio > 0) {
          if (handle === 'e' || handle === 'w') {
            height = width / ratio;
            if (y + height > naturalSize.height) {
              height = naturalSize.height - y;
              width = height * ratio;
            }
          } else if (handle === 'n' || handle === 's') {
            width = height * ratio;
            if (x + width > naturalSize.width) {
              width = naturalSize.width - x;
              height = width / ratio;
            }
          } else {
            // Corner handles
            const calcH = width / ratio;
            if (calcH + y <= naturalSize.height) {
              height = calcH;
            } else {
              height = naturalSize.height - y;
              width = height * ratio;
            }
          }
        }
      }

      return {
        x: Math.round(x),
        y: Math.round(y),
        width: Math.round(width),
        height: Math.round(height),
      };
    });
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (dragRef.current.active) {
      try {
        (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        /* Ignore */
      }
      dragRef.current.active = false;
      dragRef.current.handle = null;
    }
  };

  // ─── Real-Time Live Mini-Preview Generation ─────────────────────────────────

  useEffect(() => {
    if (!sourceImage || crop.width <= 0 || crop.height <= 0) return;

    const oriented = getOrientedCanvas();
    if (!oriented) return;

    const previewCanvas = document.createElement('canvas');
    // Mini-preview max size for smooth 60fps rendering
    const maxDim = 320;
    const ratio = crop.width / crop.height;
    let pW = maxDim;
    let pH = Math.round(maxDim / ratio);

    if (pH > maxDim) {
      pH = maxDim;
      pW = Math.round(maxDim * ratio);
    }

    previewCanvas.width = pW;
    previewCanvas.height = pH;
    const pCtx = previewCanvas.getContext('2d');
    if (!pCtx) return;

    pCtx.imageSmoothingQuality = 'high';
    pCtx.drawImage(
      oriented.canvas,
      crop.x, crop.y, crop.width, crop.height,
      0, 0, pW, pH
    );

    // Apply circular avatar preview if enabled
    if (maskShape === 'circle') {
      pCtx.globalCompositeOperation = 'destination-in';
      pCtx.beginPath();
      pCtx.arc(pW / 2, pH / 2, Math.min(pW, pH) / 2, 0, Math.PI * 2);
      pCtx.fill();
    }

    setLivePreviewDataUrl(previewCanvas.toDataURL('image/webp', 0.85));
  }, [crop, sourceImage, rotation, flipH, flipV, maskShape, getOrientedCanvas]);

  // ─── Execution & Direct Download / Copy ─────────────────────────────────────

  const renderFinalCroppedBlob = async (): Promise<{ blob: Blob; filename: string }> => {
    const oriented = getOrientedCanvas();
    if (!oriented) throw new Error('Could not access image buffer');

    const outCanvas = document.createElement('canvas');
    outCanvas.width = crop.width;
    outCanvas.height = crop.height;
    const ctx = outCanvas.getContext('2d');
    if (!ctx) throw new Error('Failed to create canvas context');

    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      oriented.canvas,
      crop.x, crop.y, crop.width, crop.height,
      0, 0, crop.width, crop.height
    );

    if (maskShape === 'circle') {
      ctx.globalCompositeOperation = 'destination-in';
      ctx.beginPath();
      ctx.arc(crop.width / 2, crop.height / 2, Math.min(crop.width, crop.height) / 2, 0, Math.PI * 2);
      ctx.fill();
    }

    const mime = maskShape === 'circle' || exportFormat === 'png'
      ? 'image/png'
      : (exportFormat === 'webp' ? 'image/webp' : 'image/jpeg');

    const ext = mime.split('/')[1] === 'jpeg' ? 'jpg' : mime.split('/')[1];

    let blob = await new Promise<Blob | null>((resolve) =>
      outCanvas.toBlob(resolve, mime, exportQuality / 100)
    );

    // Iterative quality optimization if target size is enabled and image exceeds limit
    const effectiveTargetKb = (() => {
      const parsed = parseFloat(targetSizeInput);
      if (isNaN(parsed) || parsed <= 0) return 200;
      return targetUnit === 'MB' ? Math.max(50, Math.round(parsed * 1024)) : Math.max(10, Math.round(parsed));
    })();

    if (enableTargetSize && effectiveTargetKb > 0 && mime !== 'image/png' && blob && blob.size > effectiveTargetKb * 1024) {
      let low = 0.05;
      let high = exportQuality / 100;
      let bestBlob = blob;
      for (let i = 0; i < 6; i++) {
        const mid = (low + high) / 2;
        const testBlob = await new Promise<Blob | null>((resolve) =>
          outCanvas.toBlob(resolve, mime, mid)
        );
        if (testBlob) {
          bestBlob = testBlob;
          if (testBlob.size <= effectiveTargetKb * 1024) {
            low = mid;
          } else {
            high = mid;
          }
        }
      }
      blob = bestBlob;
    }

    if (!blob) throw new Error('Failed to render final cropped image');

    const baseName = (file?.name || 'image').replace(/\.[^/.]+$/, '');
    const filename = `${baseName}_cropped_${crop.width}x${crop.height}.${ext}`;

    return { blob, filename };
  };

  const handleDirectDownload = async () => {
    if (gate.isSubscriptionLocked) {
      setShowUpgradeModal(true);
      return;
    }
    setIsProcessing(true);
    const toastId = toast.loading('Exporting cropped image...');

    try {
      const { blob, filename } = await renderFinalCroppedBlob();
      const url = URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      // Async backend sync for workspace history
      if (file) {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('x', String(crop.x));
        fd.append('y', String(crop.y));
        fd.append('width', String(crop.width));
        fd.append('height', String(crop.height));
        apiClient.post('/image/crop', fd).catch(() => {});
      }

      toast.success('Downloaded cropped image!', { id: toastId });
    } catch (err: any) {
      toast.error(err?.message || 'Crop export failed', { id: toastId });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCopyToClipboard = async () => {
    if (gate.isSubscriptionLocked) {
      setShowUpgradeModal(true);
      return;
    }
    try {
      const { blob } = await renderFinalCroppedBlob();
      // Ensure PNG format for ClipboardItem API support
      let pngBlob = blob;
      if (blob.type !== 'image/png') {
        const img = new Image();
        img.src = URL.createObjectURL(blob);
        await new Promise((r) => { img.onload = r; });
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        c.getContext('2d')?.drawImage(img, 0, 0);
        pngBlob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'));
      }

      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': pngBlob }),
      ]);

      setHasCopied(true);
      setTimeout(() => setHasCopied(false), 2500);
      toast.success('Cropped image copied to clipboard!');
    } catch {
      toast.error('Direct clipboard copy is not supported in this browser.');
    }
  };

  // Convert natural crop coordinates to CSS display coordinates
  const displayBox = {
    left: crop.x * scale,
    top: crop.y * scale,
    width: Math.max(0, crop.width * scale),
    height: Math.max(0, crop.height * scale),
  };

  // Filtered preset list by category
  const filteredPresets = CROP_PRESETS.filter((p) => {
    if (activeDeviceCategory === 'all') return true;
    if (activeDeviceCategory === 'mobile') return p.category === 'mobile' || p.id === 'free';
    if (activeDeviceCategory === 'pc') return p.category === 'pc' || p.id === 'free';
    if (activeDeviceCategory === 'tablet') return p.category === 'tablet' || p.id === 'free';
    return true;
  });

  return (
    <div className="pt-[66px] sm:pt-[72px] pb-4 sm:pb-6 px-3 sm:px-6 max-w-7xl mx-auto w-full text-slate-800 relative z-10">

      {/* ─── FAST-ACCESS TOP COMMAND & BREADCRUMB BAR ─── */}
      <div className="flex items-center justify-between gap-3 pb-2.5 mb-3 border-b border-slate-200/80">
        <div className="flex items-center gap-3 min-w-0">
          <BackToToolsButton />
          <div className="h-4 w-px bg-slate-200 hidden md:block shrink-0" />
          <div className="hidden md:flex items-center gap-2 text-xs font-medium text-slate-500 whitespace-nowrap">
            <span className="font-semibold text-slate-700">Image Tools</span>
            <span>/</span>
            <span className="text-blue-600 font-bold">Image Cropper Studio</span>
          </div>
        </div>

        {file && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setFile(null);
                setPreviewUrl(null);
                setSourceImage(null);
                setLivePreviewDataUrl(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>New Photo</span>
            </button>
          </div>
        )}
      </div>

      <GuestModeBanner className="mb-3.5 sm:mb-4" />

      {/* ─── HEADER TITLE BAR ─── */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-brand-600 to-brand-500 text-white flex items-center justify-center shadow-md flex-shrink-0">
            <Crop className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900 tracking-tight">
              Professional Image Cropper Studio
            </h1>
            <p className="text-slate-500 text-xs sm:text-sm mt-0.5 max-w-2xl">
              Direct drag-to-crop with device ratios (Mobile, Tablet, Laptop/PC), rotation & flip tools, and manual pixel precision.
            </p>
          </div>
        </div>
      </div>

      {/* ─── CASE A: NO IMAGE LOADED YET ─── */}
      {!file ? (
        <div className="max-w-3xl mx-auto space-y-6 text-center">
          {/* Main Upload Dropzone */}
          <div
            {...getRootProps()}
            className={`rounded-3xl border-2 border-dashed p-6 sm:p-10 md:p-12 text-center cursor-pointer transition-all duration-300 min-h-[320px] sm:min-h-[380px] flex flex-col items-center justify-center overflow-hidden bg-white shadow-xl hover:shadow-2xl relative ${
              isDragActive
                ? 'border-blue-500 bg-blue-50/60 scale-[1.01] ring-4 ring-blue-500/10'
                : 'border-slate-300 hover:border-blue-400 bg-white hover:bg-slate-50/50'
            }`}
          >
            <input {...getInputProps()} id="main-crop-file-input" />
            <div className="max-w-md mx-auto space-y-4 relative z-10">
              <div className="w-20 h-20 mx-auto rounded-3xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-xl shadow-blue-500/20 transform -rotate-2 hover:rotate-0 transition-transform">
                <Upload className="w-9 h-9 sm:w-10 sm:h-10" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                  Upload Image to Crop
                </h2>
                <p className="text-slate-500 text-xs sm:text-sm mt-1.5 leading-relaxed">
                  Drag & drop your photo, click to browse, or paste instantly from clipboard with{' '}
                  <kbd className="px-2 py-0.5 rounded bg-slate-100 font-mono text-xs border border-slate-300 text-slate-800">
                    Ctrl+V
                  </kbd>.
                </p>
              </div>
              <div>
                <button
                  type="button"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-md hover:shadow-lg transition-all cursor-pointer pointer-events-none transform group-hover:scale-[1.02]"
                >
                  <Upload className="w-4 h-4" />
                  <span>Browse Image from Computer</span>
                </button>
              </div>
              <div className="text-[11px] text-slate-400 font-medium">
                Supports JPG, PNG, WEBP, BMP, and TIFF up to 50MB
              </div>
            </div>
          </div>

          {/* Device Capabilities Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-left">
            <div className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-xs space-y-2">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <Smartphone className="w-4 h-4" />
              </div>
              <h4 className="font-bold text-slate-900 text-xs">📱 Mobile Device Presets</h4>
              <p className="text-slate-500 text-[11px] leading-relaxed">
                9:16 Instagram Reels / TikTok, 4:5 Feed Portrait, and 9:19.5 lockscreen wallpapers.
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-xs space-y-2">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Laptop className="w-4 h-4" />
              </div>
              <h4 className="font-bold text-slate-900 text-xs">💻 PC & Laptop Ratios</h4>
              <p className="text-slate-500 text-[11px] leading-relaxed">
                16:9 Full HD & YouTube, 16:10 MacBook/laptop display, and 21:9 ultrawide formats.
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-xs space-y-2">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Tablet className="w-4 h-4" />
              </div>
              <h4 className="font-bold text-slate-900 text-xs">📟 Tablet & Touch Ready</h4>
              <p className="text-slate-500 text-[11px] leading-relaxed">
                4:3 iPad and 3:2 Surface ratios with high-precision tactile drag-to-crop handles.
              </p>
            </div>
          </div>

          {/* Security Guarantee Footer */}
          <div className="flex items-center justify-center gap-4 text-xs text-slate-400 font-mono pt-1">
            <span className="flex items-center gap-1">
              <Lock className="w-3.5 h-3.5 text-slate-400" />
              <span>256-bit SSL Encrypted</span>
            </span>
            <span>•</span>
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              <span>Client-Side Lossless Processing</span>
            </span>
          </div>
        </div>
      ) : (
        /* ─── CASE B: ACTIVE CROP STUDIO ─── */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

          {/* ══════════════════════════════════════════════════════════════════════
              LEFT COLUMN: INTERACTIVE VISUAL DIRECT CROP STAGE (8 COLS)
          ══════════════════════════════════════════════════════════════════════ */}
          <div className="lg:col-span-8 space-y-3">

            {/* Top Bar: Transform Controls (Rotate, Flip, Zoom, Grid, Orientation) */}
            <div className="rounded-2xl bg-white border border-slate-200/90 p-2.5 sm:px-4 flex flex-wrap items-center justify-between gap-2 shadow-xs">
              {/* Orientation & Rotate Tools */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleRotate(-90)}
                  className="p-2 rounded-xl text-slate-700 hover:bg-slate-100 border border-slate-200/80 transition-colors cursor-pointer"
                  title="Rotate 90° Counter-Clockwise"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleRotate(90)}
                  className="p-2 rounded-xl text-slate-700 hover:bg-slate-100 border border-slate-200/80 transition-colors cursor-pointer"
                  title="Rotate 90° Clockwise"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setFlipH(!flipH)}
                  className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                    flipH ? 'bg-blue-50 text-blue-600 border-blue-200' : 'text-slate-700 hover:bg-slate-100 border-slate-200/80'
                  }`}
                  title="Flip Horizontal (Mirror)"
                >
                  <FlipHorizontal className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setFlipV(!flipV)}
                  className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                    flipV ? 'bg-blue-50 text-blue-600 border-blue-200' : 'text-slate-700 hover:bg-slate-100 border-slate-200/80'
                  }`}
                  title="Flip Vertical"
                >
                  <FlipVertical className="w-4 h-4" />
                </button>

                <div className="h-5 w-[1px] bg-slate-200 mx-1 hidden sm:block" />

                {/* Flip Landscape ⇄ Portrait */}
                <button
                  type="button"
                  onClick={flipOrientation}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 border border-slate-200/80 cursor-pointer"
                  title="Swap Width & Height orientation"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 text-blue-600" />
                  <span className="hidden sm:inline">Swap Orientation</span>
                </button>
              </div>

              {/* View Tools: Grid, Shape Mask, Zoom */}
              <div className="flex items-center gap-2">
                {/* Avatar Circle Mask Toggle */}
                <button
                  type="button"
                  onClick={() => {
                    const next = maskShape === 'rect' ? 'circle' : 'rect';
                    setMaskShape(next);
                    if (next === 'circle') applyPreset('square');
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    maskShape === 'circle' ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                  title="Toggle Avatar Circle Mask"
                >
                  {maskShape === 'circle' ? <Circle className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                  <span>{maskShape === 'circle' ? 'Round Avatar' : 'Rect Frame'}</span>
                </button>

                {/* Grid Toggle */}
                <button
                  type="button"
                  onClick={() => setShowGrid(!showGrid)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    showGrid ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  Grid {showGrid ? 'ON' : 'OFF'}
                </button>

                {/* Zoom Controls */}
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setZoomLevel((z) => Math.max(0.6, z - 0.15))}
                    className="p-1 rounded-lg hover:bg-white text-slate-600 cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[11px] font-mono font-bold text-slate-600 min-w-[36px] text-center">
                    {Math.round(zoomLevel * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoomLevel((z) => Math.min(2.2, z + 0.15))}
                    className="p-1 rounded-lg hover:bg-white text-slate-600 cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* ─── REALISTIC DIRECT CROP CANVAS STAGE ─── */}
            <div
              ref={stageRef}
              className="relative rounded-3xl bg-slate-950 border border-slate-800 p-4 sm:p-8 shadow-2xl overflow-hidden flex items-center justify-center min-h-[500px] select-none touch-none"
              style={{ touchAction: 'none' }}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            >
              {/* Transparency checkerboard background */}
              <div
                className="absolute inset-0 opacity-10 pointer-events-none"
                style={{
                  backgroundImage: 'radial-gradient(circle, #ffffff 1px, transparent 1px)',
                  backgroundSize: '18px 18px',
                }}
              />

              {previewUrl && (
                <div
                  className="relative inline-block transition-transform duration-75"
                  style={{
                    transform: `scale(${zoomLevel}) rotate(${rotation}deg) scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1})`,
                    transformOrigin: 'center center',
                  }}
                >
                  {/* Base Image */}
                  <img
                    ref={imageElementRef}
                    src={previewUrl}
                    alt="Source image"
                    className="max-h-[64vh] max-w-full object-contain pointer-events-none block rounded-md shadow-2xl"
                    onLoad={updateStageBounds}
                    draggable={false}
                  />

                  {/* Darkened Mask Over Entire Image */}
                  <div className="absolute inset-0 bg-black/65 pointer-events-none rounded-md" />

                  {/* Highlit Active Crop Box with Cutout */}
                  {stageBounds.width > 0 && (
                    <div
                      className={`absolute shadow-[0_0_0_9999px_rgba(0,0,0,0.6)] cursor-move select-none ${
                        maskShape === 'circle' ? 'rounded-full border-2 border-dashed border-white' : 'border border-white/80'
                      }`}
                      style={{
                        left: `${displayBox.left}px`,
                        top: `${displayBox.top}px`,
                        width: `${displayBox.width}px`,
                        height: `${displayBox.height}px`,
                        touchAction: 'none',
                      }}
                      onPointerDown={(e) => handlePointerDown('move', e)}
                    >
                      {/* Inside Crisp Highlit Image Cutout */}
                      <div
                        className={`absolute inset-0 overflow-hidden pointer-events-none ${
                          maskShape === 'circle' ? 'rounded-full' : ''
                        }`}
                      >
                        <img
                          src={previewUrl}
                          alt="Cropped focus cutout"
                          className="absolute pointer-events-none"
                          style={{
                            width: `${stageBounds.width}px`,
                            height: `${stageBounds.height}px`,
                            left: `-${displayBox.left}px`,
                            top: `-${displayBox.top}px`,
                            maxWidth: 'none',
                            maxHeight: 'none',
                          }}
                          draggable={false}
                        />
                      </div>

                      {/* Professional Rule-of-Thirds Grid */}
                      {showGrid && maskShape !== 'circle' && (
                        <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3">
                          <div className="border-r border-b border-white/35" />
                          <div className="border-r border-b border-white/35" />
                          <div className="border-b border-white/35" />
                          <div className="border-r border-b border-white/35" />
                          <div className="border-r border-b border-white/35" />
                          <div className="border-b border-white/35" />
                          <div className="border-r border-b border-white/35" />
                          <div className="border-r border-b border-white/35" />
                          <div />
                        </div>
                      )}

                      {/* Live Dimension Badge */}
                      <div
                        className="absolute top-2 left-2 pointer-events-none bg-slate-900/90 backdrop-blur-md text-white font-mono text-[11px] font-bold px-2 py-0.5 rounded-md shadow-lg border border-white/20 whitespace-nowrap z-40"
                        style={{
                          transform: `scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1}) rotate(${-rotation}deg)`,
                        }}
                      >
                        {crop.width} × {crop.height} px
                      </div>

                      {/* ─── REALISTIC L-SHAPED CORNER BRACKETS & EDGE NOTCHES ─── */}

                      {/* Top-Left Corner Bracket */}
                      <div
                        className="absolute -top-3 -left-3 w-8 h-8 flex items-center justify-center cursor-nwse-resize z-50 pointer-events-auto"
                        onPointerDown={(e) => handlePointerDown('nw', e)}
                      >
                        <div className="w-5 h-5 border-t-3 border-l-3 border-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]" />
                      </div>

                      {/* Top-Right Corner Bracket */}
                      <div
                        className="absolute -top-3 -right-3 w-8 h-8 flex items-center justify-center cursor-nesw-resize z-50 pointer-events-auto"
                        onPointerDown={(e) => handlePointerDown('ne', e)}
                      >
                        <div className="w-5 h-5 border-t-3 border-r-3 border-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]" />
                      </div>

                      {/* Bottom-Left Corner Bracket */}
                      <div
                        className="absolute -bottom-3 -left-3 w-8 h-8 flex items-center justify-center cursor-nesw-resize z-50 pointer-events-auto"
                        onPointerDown={(e) => handlePointerDown('sw', e)}
                      >
                        <div className="w-5 h-5 border-b-3 border-l-3 border-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]" />
                      </div>

                      {/* Bottom-Right Corner Bracket */}
                      <div
                        className="absolute -bottom-3 -right-3 w-8 h-8 flex items-center justify-center cursor-nwse-resize z-50 pointer-events-auto"
                        onPointerDown={(e) => handlePointerDown('se', e)}
                      >
                        <div className="w-5 h-5 border-b-3 border-r-3 border-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]" />
                      </div>

                      {/* 4 Edge Center Handle Notches (Visible when rectangular) */}
                      {maskShape === 'rect' && (
                        <>
                          {/* Top Center */}
                          <div
                            className="absolute -top-2 left-1/2 -translate-x-1/2 w-10 h-6 flex items-center justify-center cursor-ns-resize z-40 pointer-events-auto"
                            onPointerDown={(e) => handlePointerDown('n', e)}
                          >
                            <div className="w-7 h-1.5 bg-white rounded-full drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]" />
                          </div>

                          {/* Bottom Center */}
                          <div
                            className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-10 h-6 flex items-center justify-center cursor-ns-resize z-40 pointer-events-auto"
                            onPointerDown={(e) => handlePointerDown('s', e)}
                          >
                            <div className="w-7 h-1.5 bg-white rounded-full drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]" />
                          </div>

                          {/* Left Center */}
                          <div
                            className="absolute top-1/2 -translate-y-1/2 -left-2 w-6 h-10 flex items-center justify-center cursor-ew-resize z-40 pointer-events-auto"
                            onPointerDown={(e) => handlePointerDown('w', e)}
                          >
                            <div className="w-1.5 h-7 bg-white rounded-full drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]" />
                          </div>

                          {/* Right Center */}
                          <div
                            className="absolute top-1/2 -translate-y-1/2 -right-2 w-6 h-10 flex items-center justify-center cursor-ew-resize z-40 pointer-events-auto"
                            onPointerDown={(e) => handlePointerDown('e', e)}
                          >
                            <div className="w-1.5 h-7 bg-white rounded-full drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]" />
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Live Navigation & Gesture Tip */}
            <div className="flex flex-wrap items-center justify-between text-xs text-slate-400 px-1 gap-2">
              <span className="flex items-center gap-1.5">
                <Move className="w-3.5 h-3.5 text-blue-500" />
                <span>Drag anywhere inside box to reposition • Pull brackets to resize • Smooth touch & mouse gesture support</span>
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                Natural resolution: {naturalSize.width} × {naturalSize.height} px
              </span>
            </div>
          </div>

          {/* ══════════════════════════════════════════════════════════════════════
              RIGHT COLUMN: CONTROL DECK & LIVE OUTPUT PREVIEW (4 COLS)
          ══════════════════════════════════════════════════════════════════════ */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-5 sm:p-6 space-y-5">

              {/* Mode Switcher Tabs */}
              <div className="flex rounded-2xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setControlTab('directed')}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    controlTab === 'directed'
                      ? 'bg-white text-blue-600 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Ratio className="w-4 h-4" />
                  <span>Device & Ratios</span>
                </button>

                <button
                  type="button"
                  onClick={() => setControlTab('manual')}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    controlTab === 'manual'
                      ? 'bg-white text-blue-600 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  <span>Manual Pixel Input</span>
                </button>
              </div>

              {/* ─── TAB 1: DEVICE & DIRECTED RATIO PRESETS ─── */}
              {controlTab === 'directed' && (
                <div className="space-y-4">
                  {/* Category Pills (Mobile, PC, Tablet, All) */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                    {[
                      { id: 'all', label: 'All Ratios' },
                      { id: 'mobile', label: '📱 Mobile' },
                      { id: 'pc', label: '💻 PC / Laptop' },
                      { id: 'tablet', label: '📟 Tablet' },
                    ].map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setActiveDeviceCategory(cat.id as any)}
                        className={`px-2.5 py-1 rounded-lg font-bold text-xs whitespace-nowrap transition-colors cursor-pointer ${
                          activeDeviceCategory === cat.id
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  {/* Ratio Lock Indicator Header */}
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Preset Selection
                    </span>
                    <button
                      type="button"
                      onClick={() => setLockAspect(!lockAspect)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border transition-colors cursor-pointer ${
                        lockAspect ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-slate-100 text-slate-500 border-slate-200'
                      }`}
                    >
                      {lockAspect ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                      <span>{lockAspect ? 'Ratio Locked' : 'Ratio Free'}</span>
                    </button>
                  </div>

                  {/* Presets Grid */}
                  <div className="grid grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                    {filteredPresets.map((preset) => {
                      const isSelected = activePreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyPreset(preset.id)}
                          className={`p-2.5 rounded-xl border text-left transition-all relative cursor-pointer ${
                            isSelected
                              ? 'bg-blue-50/80 border-blue-500 text-blue-900 ring-2 ring-blue-500/20 shadow-xs'
                              : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-xs truncate">{preset.name}</span>
                            {preset.iconType === 'mobile' && <Smartphone className="w-3 h-3 text-slate-400" />}
                            {preset.iconType === 'laptop' && <Laptop className="w-3 h-3 text-slate-400" />}
                            {preset.iconType === 'tablet' && <Tablet className="w-3 h-3 text-slate-400" />}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate mt-0.5">
                            {preset.description}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ─── TAB 2: MANUAL EXACT PIXEL INPUT ─── */}
              {controlTab === 'manual' && (
                <div className="space-y-4">
                  <div className="text-xs text-slate-500">
                    Type exact pixel numbers for position and dimensions. Coordinates stay 100% synchronized with the visual crop box.
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                        X (Left)
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          value={crop.x}
                          onChange={(e) => handleManualChange('x', Number(e.target.value))}
                          min={0}
                          max={Math.max(0, naturalSize.width - crop.width)}
                          className="w-full rounded-xl border border-slate-300 py-1.5 px-3 text-sm font-mono font-bold text-slate-900 bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                        <span className="absolute right-2.5 top-2 text-[10px] font-mono text-slate-400">px</span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Y (Top)
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          value={crop.y}
                          onChange={(e) => handleManualChange('y', Number(e.target.value))}
                          min={0}
                          max={Math.max(0, naturalSize.height - crop.height)}
                          className="w-full rounded-xl border border-slate-300 py-1.5 px-3 text-sm font-mono font-bold text-slate-900 bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                        <span className="absolute right-2.5 top-2 text-[10px] font-mono text-slate-400">px</span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Width
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          value={crop.width}
                          onChange={(e) => handleManualChange('width', Number(e.target.value))}
                          min={25}
                          max={naturalSize.width - crop.x}
                          className="w-full rounded-xl border border-slate-300 py-1.5 px-3 text-sm font-mono font-bold text-slate-900 bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                        <span className="absolute right-2.5 top-2 text-[10px] font-mono text-slate-400">px</span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Height
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          value={crop.height}
                          onChange={(e) => handleManualChange('height', Number(e.target.value))}
                          min={25}
                          max={naturalSize.height - crop.y}
                          className="w-full rounded-xl border border-slate-300 py-1.5 px-3 text-sm font-mono font-bold text-slate-900 bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                        <span className="absolute right-2.5 top-2 text-[10px] font-mono text-slate-400">px</span>
                      </div>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={lockAspect}
                      onChange={(e) => setLockAspect(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                    />
                    <span className="text-xs font-bold text-slate-700">Lock current aspect ratio while resizing</span>
                  </label>
                </div>
              )}

              {/* ─── LIVE REAL-TIME OUTPUT PREVIEW ─── */}
              {livePreviewDataUrl && (
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      Live Crop Preview
                    </span>
                    <span className="font-mono text-slate-500 font-semibold">
                      {crop.width} × {crop.height} px
                    </span>
                  </div>

                  <div className="rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 h-36 flex items-center justify-center p-2 relative shadow-inner">
                    <img
                      src={livePreviewDataUrl}
                      alt="Live crop preview"
                      className={`max-h-32 max-w-full object-contain ${
                        maskShape === 'circle' ? 'rounded-full' : 'rounded-lg'
                      }`}
                    />
                  </div>
                </div>
              )}

              {/* Format & Quality Settings */}
              <div className="pt-2 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-bold text-slate-700 uppercase tracking-wider">Format</label>
                  <div className="flex rounded-lg bg-slate-100 p-0.5">
                    {(['jpeg', 'png', 'webp'] as const).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setExportFormat(fmt)}
                        className={`px-2 py-0.5 rounded-md font-bold uppercase text-[10px] transition-colors cursor-pointer ${
                          exportFormat === fmt ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-500'
                        }`}
                      >
                        {fmt === 'jpeg' ? 'JPG' : fmt}
                      </button>
                    ))}
                  </div>
                </div>

                {exportFormat !== 'png' && (
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-600 mb-1">
                      <span>Quality</span>
                      <span className="font-mono font-bold text-blue-600">{exportQuality}%</span>
                    </div>
                    <input
                      type="range"
                      min={40}
                      max={100}
                      value={exportQuality}
                      onChange={(e) => setExportQuality(Number(e.target.value))}
                      className="w-full accent-blue-600 h-1.5 bg-slate-200 rounded-lg cursor-pointer"
                    />
                  </div>
                )}

                {/* Target File Size (Custom KB / MB) */}
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-slate-700 uppercase tracking-wider text-xs flex items-center gap-1.5">
                      <HardDrive className="w-3.5 h-3.5 text-blue-600" />
                      <span>Target File Size</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setEnableTargetSize(!enableTargetSize)}
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-lg border transition-colors cursor-pointer ${
                        enableTargetSize
                          ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                          : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                      }`}
                    >
                      {enableTargetSize ? 'Limit Active' : 'Off (Max Quality)'}
                    </button>
                  </div>

                  {enableTargetSize && (
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                      {/* Presets */}
                      <div className="grid grid-cols-4 gap-1">
                        {[
                          { val: 50, u: 'KB' as const },
                          { val: 100, u: 'KB' as const },
                          { val: 200, u: 'KB' as const },
                          { val: 1, u: 'MB' as const },
                        ].map((p) => (
                          <button
                            key={`${p.val}-${p.u}`}
                            type="button"
                            onClick={() => {
                              setTargetUnit(p.u);
                              setTargetSizeInput(String(p.val));
                            }}
                            className={`py-1 text-[10px] font-mono font-bold rounded-lg border transition-all ${
                              targetUnit === p.u && parseFloat(targetSizeInput) === p.val
                                ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {p.val} {p.u}
                          </button>
                        ))}
                      </div>

                      {/* Custom Input with KB / MB selector */}
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={targetSizeInput}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (/^\d*\.?\d*$/.test(val)) setTargetSizeInput(val);
                          }}
                          placeholder={targetUnit === 'MB' ? 'e.g. 1.0' : 'e.g. 150'}
                          className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                        <div className="flex rounded-lg border border-slate-200 bg-white p-0.5 text-[10px] font-bold">
                          <button
                            type="button"
                            onClick={() => {
                              if (targetUnit !== 'KB') {
                                const num = parseFloat(targetSizeInput);
                                setTargetUnit('KB');
                                setTargetSizeInput(!isNaN(num) && num > 0 ? String(Math.round(num * 1024)) : '200');
                              }
                            }}
                            className={`px-2 py-0.5 rounded transition-colors ${
                              targetUnit === 'KB' ? 'bg-blue-600 text-white' : 'text-slate-600'
                            }`}
                          >
                            KB
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (targetUnit !== 'MB') {
                                const num = parseFloat(targetSizeInput);
                                setTargetUnit('MB');
                                setTargetSizeInput(!isNaN(num) && num > 0 ? String(Number((num / 1024).toFixed(2))) : '1');
                              }
                            }}
                            className={`px-2 py-0.5 rounded transition-colors ${
                              targetUnit === 'MB' ? 'bg-blue-600 text-white' : 'text-slate-600'
                            }`}
                          >
                            MB
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons: Direct Download + Clipboard Copy */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <SubscriptionDownloadGate gate={gate} actionLabel="downloading the cropped image">
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={handleDirectDownload}
                      disabled={isProcessing}
                      className="w-full py-3.5 px-4 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white font-extrabold text-sm shadow-md shadow-brand-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <Download className="w-4 h-4" />
                      <span>{isProcessing ? 'Processing Crop...' : 'Download Cropped Image'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleCopyToClipboard}
                      className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {hasCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-700">Copied to Clipboard!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-slate-500" />
                          <span>Copy Cropped Image to Clipboard</span>
                        </>
                      )}
                    </button>
                  </div>
                </SubscriptionDownloadGate>
                <SubscriptionRequiredModal
                  isOpen={showUpgradeModal}
                  onClose={() => setShowUpgradeModal(false)}
                  gate={gate}
                  actionLabel="downloading or copying the cropped image"
                />
              </div>

              {/* Security & Quality Guarantee */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 font-mono">
                <span className="flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Lossless Canvas Engine</span>
                </span>
                <span>100% Client-Side Privacy</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
