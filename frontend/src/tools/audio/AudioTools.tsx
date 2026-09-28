/**
 * Audio Tools — extracted from FileToolPage.tsx
 */
import React, { useState } from 'react';
import FileToolPage from '../FileToolPage';

// MP3 Cutter Tool
export const MP3CutterTool: React.FC = () => {
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(30);
  const [outputFormat, setOutputFormat] = useState('mp3');
  return (
    <FileToolPage
      title="MP3 Cutter"
      description="Cut and trim audio files with precision"
      icon="🎵"
      acceptedFormats={['mp3', 'wav', 'aac', 'ogg', 'flac', 'm4a']}
      endpoint="/audio/cut"
      previewType="audio"
      maxSizeMB={100}
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('start_seconds', String(start));
        fd.append('end_seconds', String(end));
        fd.append('output_format', outputFormat);
        return fd;
      }}
      extraFields={
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Start Time (seconds)</label>
              <input id="audio-start" type="number" className="input w-full font-medium text-slate-900 bg-white border-slate-300" value={start}
                onChange={e => setStart(Number(e.target.value))} min={0} step={0.5} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">End Time (seconds)</label>
              <input id="audio-end" type="number" className="input w-full font-medium text-slate-900 bg-white border-slate-300" value={end}
                onChange={e => setEnd(Number(e.target.value))} min={1} step={0.5} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Output Format</label>
            <select id="audio-format" className="select w-full font-medium text-slate-900 bg-white border-slate-300" value={outputFormat} onChange={e => setOutputFormat(e.target.value)}>
              <option value="mp3">MP3</option>
              <option value="wav">WAV</option>
              <option value="aac">AAC</option>
              <option value="ogg">OGG</option>
              <option value="flac">FLAC</option>
            </select>
          </div>
          <p className="text-slate-500 text-xs font-medium">Duration: {Math.max(0, end - start).toFixed(1)}s</p>
        </div>
      }
    />
  );
};

// Audio Converter Tool
export const AudioConverterTool: React.FC = () => {
  const [outputFormat, setOutputFormat] = useState('mp3');
  return (
    <FileToolPage
      title="Audio Converter"
      description="Convert audio between different formats"
      icon="🎧"
      acceptedFormats={['mp3', 'wav', 'aac', 'ogg', 'flac', 'm4a']}
      endpoint="/audio/convert"
      previewType="audio"
      maxSizeMB={100}
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('output_format', outputFormat);
        return fd;
      }}
      extraFields={
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Convert To</label>
          <select id="audio-convert-format" className="select w-full font-medium text-slate-900 bg-white border-slate-300" value={outputFormat} onChange={e => setOutputFormat(e.target.value)}>
            <option value="mp3">MP3</option>
            <option value="wav">WAV</option>
            <option value="aac">AAC</option>
            <option value="ogg">OGG</option>
            <option value="flac">FLAC</option>
          </select>
        </div>
      }
    />
  );
};

// Audio Compress Tool
export const AudioCompressTool: React.FC = () => {
  const [bitrate, setBitrate] = useState('128k');
  return (
    <FileToolPage
      title="Audio Compressor"
      description="Reduce audio file size by optimizing audio bitrate"
      icon="🗜️"
      acceptedFormats={['mp3', 'wav', 'aac', 'ogg', 'flac', 'm4a']}
      endpoint="/audio/compress"
      previewType="audio"
      maxSizeMB={100}
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('bitrate', bitrate);
        return fd;
      }}
      extraFields={
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Target Bitrate</label>
          <select id="audio-compress-bitrate" className="select w-full font-medium text-slate-900 bg-white border-slate-300" value={bitrate} onChange={e => setBitrate(e.target.value)}>
            <option value="64k">64 kbps (Smallest size, speech/podcast)</option>
            <option value="128k">128 kbps (Standard balance)</option>
            <option value="192k">192 kbps (High quality music)</option>
            <option value="256k">256 kbps (Very high quality)</option>
            <option value="320k">320 kbps (Maximum fidelity)</option>
          </select>
        </div>
      }
    />
  );
};
