/**
 * Video Tools — extracted from FileToolPage.tsx
 */
import React, { useState } from 'react';
import FileToolPage from '../FileToolPage';

// Video Cutter Tool
export const VideoCutterTool: React.FC = () => {
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(30);
  return (
    <FileToolPage
      title="Video Cutter"
      description="Cut and trim video clips with ease"
      icon="🎬"
      acceptedFormats={['mp4', 'mov', 'avi', 'mkv', 'webm']}
      endpoint="/video/cut"
      previewType="video"
      maxSizeMB={500}
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('start_seconds', String(start));
        fd.append('end_seconds', String(end));
        return fd;
      }}
      extraFields={
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Start (seconds)</label>
            <input id="video-start" type="number" className="input w-full font-medium text-slate-900 bg-white border-slate-300" value={start}
              onChange={e => setStart(Number(e.target.value))} min={0} step={1} />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">End (seconds)</label>
            <input id="video-end" type="number" className="input w-full font-medium text-slate-900 bg-white border-slate-300" value={end}
              onChange={e => setEnd(Number(e.target.value))} min={1} step={1} />
          </div>
        </div>
      }
    />
  );
};

// Video to MP3 / Audio Extractor Tool
export const VideoToMP3Tool: React.FC = () => {
  const [audioFormat, setAudioFormat] = useState('mp3');
  return (
    <FileToolPage
      title="Video to Audio"
      description="Extract audio tracks from video files"
      icon="🎞️"
      acceptedFormats={['mp4', 'mov', 'avi', 'mkv', 'webm']}
      endpoint="/video/extract-audio"
      previewType="video"
      maxSizeMB={500}
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('audio_format', audioFormat);
        return fd;
      }}
      extraFields={
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Audio Format</label>
          <select id="video-extract-format" className="select w-full font-medium text-slate-900 bg-white border-slate-300" value={audioFormat} onChange={e => setAudioFormat(e.target.value)}>
            <option value="mp3">MP3</option>
            <option value="wav">WAV</option>
            <option value="aac">AAC</option>
          </select>
        </div>
      }
    />
  );
};

// Video Compress Tool
export const VideoCompressTool: React.FC = () => {
  const [crf, setCrf] = useState(28);
  return (
    <FileToolPage
      title="Video Compressor"
      description="Compress videos to smaller file sizes"
      icon="🗜️"
      acceptedFormats={['mp4', 'mov', 'avi', 'mkv', 'webm']}
      endpoint="/video/compress"
      previewType="video"
      maxSizeMB={500}
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('crf', String(crf));
        return fd;
      }}
      extraFields={
        <div className="space-y-3">
          <div className="flex items-center justify-between pb-1 border-b border-slate-100">
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Compression Level</label>
            <span className="text-brand-600 font-mono font-bold text-xs bg-brand-50 border border-brand-200 px-2 py-0.5 rounded-lg">CRF {crf}</span>
          </div>
          <div className="space-y-2">
            {[
              { crfVal: 23, label: 'High Quality', desc: 'CRF 23 • Minimal compression, crisp clarity' },
              { crfVal: 28, label: 'Balanced (Recommended)', desc: 'CRF 28 • Ideal balance of size and visual quality' },
              { crfVal: 32, label: 'Maximum Compression', desc: 'CRF 32 • Smallest video file for fast messaging' },
            ].map((preset) => (
              <button
                key={preset.crfVal}
                type="button"
                onClick={() => setCrf(preset.crfVal)}
                className={`w-full p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  crf === preset.crfVal
                    ? 'bg-brand-50 border-brand-500 text-brand-800 ring-2 ring-brand-500/20 shadow-2xs'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="text-xs font-bold">{preset.label}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">{preset.desc}</div>
              </button>
            ))}
          </div>
        </div>
      }
    />
  );
};

// Video Converter Tool
export const VideoConverterTool: React.FC = () => {
  const [outputFormat, setOutputFormat] = useState('mp4');
  return (
    <FileToolPage
      title="Video Converter"
      description="Convert video between MP4, WebM, AVI, MOV, and MKV formats"
      icon="🎬"
      acceptedFormats={['mp4', 'mov', 'avi', 'mkv', 'webm', 'flv']}
      endpoint="/video/convert"
      previewType="video"
      maxSizeMB={500}
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('output_format', outputFormat);
        return fd;
      }}
      extraFields={
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Target Format</label>
          <select id="video-convert-format" className="select w-full font-medium text-slate-900 bg-white border-slate-300" value={outputFormat} onChange={e => setOutputFormat(e.target.value)}>
            <option value="mp4">MP4 (Universal compatibility)</option>
            <option value="webm">WebM (Optimal for web streaming)</option>
            <option value="mov">MOV (Apple QuickTime)</option>
            <option value="mkv">MKV (High definition container)</option>
            <option value="avi">AVI (Legacy desktop format)</option>
          </select>
        </div>
      }
    />
  );
};

// Video to GIF Tool
export const VideoToGifTool: React.FC = () => {
  const [fps, setFps] = useState(10);
  return (
    <FileToolPage
      title="Video to GIF"
      description="Convert video clips into animated GIF images"
      icon="🎞️"
      acceptedFormats={['mp4', 'mov', 'avi', 'mkv', 'webm']}
      endpoint="/video/convert"
      previewType="video"
      maxSizeMB={200}
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('output_format', 'gif');
        fd.append('fps', String(fps));
        return fd;
      }}
      extraFields={
        <div className="space-y-3">
          <div className="flex items-center justify-between pb-1 border-b border-slate-100">
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Animation Frame Rate</label>
            <span className="text-brand-600 font-mono font-bold text-xs bg-brand-50 border border-brand-200 px-2 py-0.5 rounded-lg">{fps} FPS</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { val: 10, label: '10 FPS', hint: 'Small size' },
              { val: 15, label: '15 FPS', hint: 'Standard' },
              { val: 24, label: '24 FPS', hint: 'Smooth' },
            ].map((preset) => (
              <button
                key={preset.val}
                type="button"
                onClick={() => setFps(preset.val)}
                className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                  fps === preset.val
                    ? 'bg-brand-50 border-brand-500 text-brand-800 ring-2 ring-brand-500/20 shadow-2xs'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="text-xs font-bold font-mono">{preset.label}</div>
                <div className="text-[10px] text-slate-400 mt-0.5">{preset.hint}</div>
              </button>
            ))}
          </div>
        </div>
      }
    />
  );
};

