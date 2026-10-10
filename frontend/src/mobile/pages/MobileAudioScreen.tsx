// DocuFlow AI — Mobile Audio Intelligence Screen
import React, { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Play, Pause, SkipBack, SkipForward, Volume2, VolumeX,
  Clock, User2, Download, Copy, Check, Sparkles,
  Music
} from 'lucide-react';
import { MobileLayout } from '../components/MobileLayout';

interface TranscriptSegment {
  speaker: string;
  timestamp: string;
  text: string;
}

const transcriptSegments: TranscriptSegment[] = [];

const summary = {
  title: 'AI summary',
  content: 'No transcript is available yet. Upload an audio file and run transcription to generate a live summary.',
  actionItems: ['Your generated action items will appear here once processing completes.'],
};

const tabs = ['Transcript', 'SRT', 'VTT', 'Summary'];

const MobileAudioScreen: React.FC = () => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration] = useState(156); // 2:36
  const [volume, setVolume] = useState(80);
  const [isMuted, setIsMuted] = useState(false);
  const [activeTab, setActiveTab] = useState('Transcript');
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const progressRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setCurrentTime(prev => {
        if (prev >= duration) { setIsPlaying(false); return 0; }
        return prev + 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isPlaying, duration]);

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!progressRef.current) return;
    const rect = progressRef.current.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setCurrentTime(pct * duration);
  };

  const handleCopy = (idx: number, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  };

  return (
    <MobileLayout title="Audio Intelligence" showBack>
      <div className="mobile-audio-page">
        {/* Audio Info Card */}
        <motion.div
          className="mobile-audio-info-card"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div className="mobile-audio-thumb">
            <Music className="w-8 h-8 text-violet-500" />
          </div>
          <div className="mobile-audio-details">
            <p className="mobile-audio-filename">Audio file</p>
            <p className="mobile-audio-meta">6.2 MB &bull; {formatTime(duration)}</p>
          </div>
        </motion.div>

        {/* Waveform Visualization */}
        <motion.div
          className="mobile-audio-waveform"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
        >
          <div className="mobile-waveform-bars">
            {Array.from({ length: 60 }).map((_, i) => {
              const h = 10 + Math.random() * 40;
              const played = i / 60 <= currentTime / duration;
              return (
                <div
                  key={i}
                  className={`mobile-waveform-bar ${played ? 'played' : ''}`}
                  style={{ height: `${h}px` }}
                />
              );
            })}
          </div>
        </motion.div>

        {/* Time Display */}
        <div className="mobile-audio-time-row">
          <span>{formatTime(currentTime)}</span>
          <span>{formatTime(duration)}</span>
        </div>

        {/* Progress Bar */}
        <div
          className="mobile-audio-progress"
          ref={progressRef}
          onClick={handleSeek}
        >
          <div
            className="mobile-audio-progress-fill"
            style={{ width: `${(currentTime / duration) * 100}%` }}
          />
          <div
            className="mobile-audio-progress-thumb"
            style={{ left: `${(currentTime / duration) * 100}%` }}
          />
        </div>

        {/* Controls */}
        <div className="mobile-audio-controls">
          <button
            className="mobile-audio-vol-btn"
            onClick={() => setIsMuted(!isMuted)}
          >
            {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>
          <button className="mobile-audio-ctrl-btn" onClick={() => setCurrentTime(Math.max(0, currentTime - 10))}>
            <SkipBack className="w-6 h-6" />
          </button>
          <button
            className="mobile-audio-play-btn"
            onClick={() => setIsPlaying(!isPlaying)}
          >
            {isPlaying ? <Pause className="w-8 h-8" /> : <Play className="w-8 h-8" />}
          </button>
          <button className="mobile-audio-ctrl-btn" onClick={() => setCurrentTime(Math.min(duration, currentTime + 10))}>
            <SkipForward className="w-6 h-6" />
          </button>
          <div className="mobile-audio-vol-slider">
            <input
              type="range"
              min={0}
              max={100}
              value={isMuted ? 0 : volume}
              onChange={e => { setVolume(+e.target.value); setIsMuted(false); }}
            />
          </div>
        </div>

        {/* Tabs */}
        <div className="mobile-audio-tabs">
          {tabs.map(tab => (
            <button
              key={tab}
              className={`mobile-audio-tab ${activeTab === tab ? 'active' : ''}`}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="mobile-audio-tab-content">
          {activeTab === 'Transcript' && (
            <div className="mobile-transcript-list">
              {transcriptSegments.length === 0 ? (
                <div className="mobile-files-empty">
                  <p>No transcript yet</p>
                  <span className="text-xs text-slate-500">Upload an audio file and run transcription to see live results.</span>
                </div>
              ) : transcriptSegments.map((seg, i) => (
                <motion.div
                  key={i}
                  className="mobile-transcript-segment"
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                >
                  <div className="mobile-transcript-header">
                    <span className="mobile-transcript-speaker">
                      <User2 className="w-3.5 h-3.5" /> {seg.speaker}
                    </span>
                    <span className="mobile-transcript-time">
                      <Clock className="w-3 h-3" /> {seg.timestamp}
                    </span>
                  </div>
                  <p className="mobile-transcript-text">{seg.text}</p>
                  <button
                    className="mobile-transcript-copy"
                    onClick={() => handleCopy(i, seg.text)}
                  >
                    {copiedIdx === i ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </motion.div>
              ))}
            </div>
          )}

          {(activeTab === 'SRT' || activeTab === 'VTT') && (
            <div className="mobile-subtitle-preview">
              <pre className="mobile-subtitle-code">
                {transcriptSegments.length === 0
                  ? 'No subtitle data available yet. Run transcription to generate captions.'
                  : activeTab === 'SRT'
                    ? transcriptSegments.map((s, i) => `${i + 1}\n${s.timestamp},000 --> ${s.timestamp},000\n${s.text}\n`).join('\n')
                    : `WEBVTT\n\n${transcriptSegments.map(s => `${s.timestamp}.000 --> ${s.timestamp}.000\n${s.text}`).join('\n\n')}`
                }
              </pre>
              <button className="mobile-subtitle-download">
                <Download className="w-4 h-4" /> Download .{activeTab.toLowerCase()}
              </button>
            </div>
          )}

          {activeTab === 'Summary' && (
            <div className="mobile-audio-summary">
              <div className="mobile-summary-card">
                <div className="mobile-summary-header">
                  <Sparkles className="w-5 h-5 text-violet-500" />
                  <h3>{summary.title}</h3>
                </div>
                <p className="mobile-summary-text">{summary.content}</p>
              </div>
              <div className="mobile-summary-card">
                <h4 className="mobile-action-items-title">Key Action Items</h4>
                {summary.actionItems.map((item, i) => (
                  <div key={i} className="mobile-action-item">
                    <div className="mobile-action-item-dot" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </MobileLayout>
  );
};

export default MobileAudioScreen;
