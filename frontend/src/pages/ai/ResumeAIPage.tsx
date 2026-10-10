// DocuFlow AI — ResumeAIPage
import React, { useState } from 'react';
import { useDropzone } from 'react-dropzone';
import {
  Upload,
  Loader2,
  Download,
  Sparkles,
  Copy,
  Check,
  Briefcase,
  GraduationCap,
  Award,
  User,
  Mail,
  Phone,
  Sliders,
  Info,
} from 'lucide-react';
import { uploadWithProgress } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { BackToToolsButton } from '@/components/BackToToolsButton';
import { ToolDropZone } from '@/tools/common/ToolDropZone';

// ─── AI Resume Analyzer ───────────────────────────────────────────────────────

export const ResumeAIPage: React.FC = () => {
  const [result, setResult] = useState<any>(null);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadingFileName, setUploadingFileName] = useState<string | null>(null);
  const [targetRole, setTargetRole] = useState('');
  const [copied, setCopied] = useState(false);
  const { isAuthenticated } = useAuthStore();

  const onDrop = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setSelectedFile(f);
    setUploading(true);
    setUploadingFileName(f.name);
    try {
      const fd = new FormData();
      fd.append('file', f);
      const { data } = await uploadWithProgress('/ai/analyze-resume', fd, () => {});
      setResult(data);
      toast.success('Resume analyzed successfully!');
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || 'Failed to analyze resume';
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'text/plain': ['.txt'],
    },
    maxFiles: 1,
  });

  const extracted = result?.extracted || {};
  const skills: string[] = Array.isArray(extracted.skills) ? extracted.skills : [];
  const experience: any[] = Array.isArray(extracted.experience) ? extracted.experience : [];
  const education: any[] = Array.isArray(extracted.education) ? extracted.education : [];
  const strengths: string[] = Array.isArray(extracted.strengths) ? extracted.strengths : [];

  const handleCopy = () => {
    if (!result) return;
    navigator.clipboard.writeText(JSON.stringify(extracted, null, 2));
    setCopied(true);
    toast.success('Resume data copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadJson = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(extracted, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resume_analysis_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen pt-20 pb-16 px-3 sm:px-4 lg:px-8 relative z-10 text-slate-900 overflow-x-hidden">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Navigation & Header Status */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200/80">
          <div className="flex items-center gap-3">
            <BackToToolsButton defaultCategory="ai" />
            <div className="h-5 w-px bg-slate-200 hidden sm:block" />
            <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
              <span className="font-semibold text-slate-700">Resume AI</span>
              <span>•</span>
              <span className="text-slate-400">Career & Talent Intelligence</span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 shadow-2xs">
            <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
            <span>AI Resume Intelligence</span>
          </div>
        </div>

        {/* Guest Mode Banner */}
        {!isAuthenticated && (
          <div className="rounded-xl px-4 py-2.5 bg-gradient-to-r from-indigo-50/90 via-purple-50/70 to-slate-50 border border-indigo-200/80 flex items-center justify-between gap-3 text-xs sm:text-sm text-slate-700 shadow-2xs">
            <div className="flex items-center gap-2 min-w-0">
              <Info className="w-4 h-4 text-indigo-600 flex-shrink-0" />
              <p className="truncate">
                <span className="font-semibold text-slate-900">Guest Mode:</span> Files are processed privately.{' '}
                <Link to="/login" className="font-bold text-indigo-600 hover:underline">Login</Link> or{' '}
                <Link to="/register" className="font-bold text-indigo-600 hover:underline">Create Account</Link> to save parsed candidates.
              </p>
            </div>
          </div>
        )}

        {/* Horizontal 2-Column Studio Workbench */}
        {!result ? (
          <ToolDropZone
            title="Resume AI"
            description="Extract candidate profiles, technical competencies, work history, and education automatically."
            icon={<Briefcase className="w-7 h-7 text-indigo-600" />}
            acceptedFormats={['pdf', 'docx', 'txt']}
            maxSizeMB={25}
            getRootProps={getRootProps}
            getInputProps={getInputProps}
            isDragActive={isDragActive}
            selectedFile={selectedFile}
            uploadedFileName={uploadingFileName || selectedFile?.name}
            uploadedFileSize={selectedFile?.size}
            isUploading={uploading}
            uploadStatusText="Parsing Resume with AI..."
            onClearFile={() => {
              setSelectedFile(null);
              setUploadingFileName(null);
              setResult(null);
            }}
            extraFieldsNode={
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 uppercase tracking-wider">
                  <span className="flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-brand-600" />
                    <span>Parameters & Options</span>
                  </span>
                </div>

                <div className="rounded-2xl p-4 bg-slate-50/70 border border-slate-200/80 space-y-4">
                  {uploading ? (
                    <div className="flex items-center gap-2.5 p-3.5 bg-indigo-50/80 border border-indigo-200 rounded-xl text-xs text-indigo-900 font-medium">
                      <Loader2 className="w-4 h-4 text-indigo-600 animate-spin shrink-0" />
                      <span>Parsing candidate credentials, experience timeline & skills...</span>
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                          Target Role or Industry (Optional)
                        </label>
                        <input
                          type="text"
                          value={targetRole}
                          onChange={(e) => setTargetRole(e.target.value)}
                          placeholder="e.g. Senior Fullstack Engineer, Product Manager"
                          className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 shadow-inner"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                          Parsing Extraction Depth
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="p-2.5 rounded-xl text-xs font-semibold text-center border bg-indigo-600 text-white border-indigo-600 shadow-sm">
                            Complete Profile
                          </div>
                          <div className="p-2.5 rounded-xl text-xs font-semibold text-center border bg-white text-slate-700 border-slate-200">
                            Key Competencies
                          </div>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-200 text-xs text-slate-500 space-y-1.5">
                        <div className="flex justify-between">
                          <span className="text-slate-400">NER Engine:</span>
                          <span className="font-semibold text-indigo-600">Neural Resume Extraction</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Supported Documents:</span>
                          <span className="font-semibold text-slate-800">PDF, Word (.docx), TXT</span>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            }
          />
        ) : (
          /* Result Stage: 2-Column Responsive Studio */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* Left Column: Candidate Overview & Credentials */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-6 space-y-5">
                <div className="flex items-center gap-4 pb-4 border-b border-slate-100">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center text-xl font-bold shadow-sm">
                    <User className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-black text-slate-900 truncate">
                      {extracted.candidate_name || 'Candidate Profile'}
                    </h2>
                    {uploadingFileName && (
                      <p className="text-[11px] text-slate-400 font-mono truncate">{uploadingFileName}</p>
                    )}
                    <div className="flex flex-col gap-1 text-xs text-slate-500 mt-1">
                      {extracted.email && (
                        <span className="flex items-center gap-1.5 truncate">
                          <Mail className="w-3.5 h-3.5 text-indigo-600 shrink-0" /> {extracted.email}
                        </span>
                      )}
                      {extracted.phone && (
                        <span className="flex items-center gap-1.5 truncate">
                          <Phone className="w-3.5 h-3.5 text-indigo-600 shrink-0" /> {extracted.phone}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {extracted.summary && (
                  <div className="space-y-1.5">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                      Executive Summary
                    </span>
                    <p className="text-xs sm:text-sm text-slate-800 leading-relaxed bg-slate-50/80 p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs">
                      {extracted.summary}
                    </p>
                  </div>
                )}

                {/* Key Strengths */}
                {strengths.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                      Key Strengths
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {strengths.map((st, idx) => (
                        <span
                          key={idx}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs"
                        >
                          <Award className="w-3 h-3 text-emerald-600" />
                          {st}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Education */}
                {education.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                      Education & Credentials
                    </span>
                    <div className="space-y-2">
                      {education.map((edu, idx) => (
                        <div
                          key={idx}
                          className="bg-slate-50/80 p-3 rounded-xl border border-slate-200/80 shadow-2xs flex items-start gap-2.5"
                        >
                          <GraduationCap className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 text-xs">{edu.degree}</p>
                            <p className="text-[11px] text-slate-600 truncate">{edu.institution}</p>
                            {edu.year && <p className="text-[10px] text-slate-400 mt-0.5">{edu.year}</p>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-2 pt-2 border-t border-slate-100">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="btn-secondary text-xs py-2 px-3 flex items-center justify-center gap-1.5 shadow-2xs rounded-xl font-bold cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'Copied' : 'Copy Data'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={downloadJson}
                      className="btn-primary text-xs py-2 px-3 flex items-center justify-center gap-1.5 shadow-sm rounded-xl font-bold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> JSON
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFile(null);
                      setResult(null);
                      setUploadingFileName(null);
                    }}
                    className="btn-secondary w-full py-2.5 text-xs font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer mt-1"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Analyze Another Resume</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right Column: Skills & Experience */}
            <div className="lg:col-span-7 space-y-4">
              {/* Skills */}
              {skills.length > 0 && (
                <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-6 sm:p-7 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <h3 className="font-bold text-slate-900 text-sm">
                      Identified Skills & Technologies ({skills.length})
                    </h3>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {skills.map((s, idx) => (
                      <span
                        key={idx}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 shadow-2xs"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Work Experience */}
              {experience.length > 0 && (
                <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-6 sm:p-7 space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <h3 className="font-bold text-slate-900 text-sm">
                      Professional Work Experience
                    </h3>
                  </div>
                  <div className="space-y-3">
                    {experience.map((exp, idx) => (
                      <div
                        key={idx}
                        className="bg-slate-50/80 p-4 rounded-2xl border border-slate-200/80 shadow-2xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-900 text-sm">
                            {exp.role || exp.title || 'Role'}
                          </span>
                          <span className="text-xs text-indigo-600 font-mono font-medium">
                            {exp.duration || exp.dates || ''}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 font-medium">{exp.company}</p>
                        {(exp.highlights || exp.description) && (
                          <p className="text-xs text-slate-700 leading-relaxed pt-1">
                            {exp.highlights || exp.description}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ResumeAIPage;
