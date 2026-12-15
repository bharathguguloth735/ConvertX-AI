/**
 * ConvertXAI — Developer Portal Page
 * Key management, usage metrics, and interactive API code snippets for B2B developers.
 */
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Key, Copy, Trash2, Plus, Code2, BarChart3, BookOpen,
  CheckCircle2, RefreshCw, Zap, AlertCircle, Eye, EyeOff,
  Terminal, Globe, Shield, Cpu, TrendingUp
} from 'lucide-react';
import api from '@/api/client';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/store/authStore';
import { Navbar } from '@/components/Navbar';

// ─── Types ───────────────────────────────────────────────────────────────────

interface ApiKeyEntry {
  id: string;
  name: string;
  key_prefix?: string;
  created_at: string;
  last_used_at?: string;
  is_active: boolean;
  requests_today?: number;
  requests_this_month?: number;
  monthly_limit?: number;
}

type TabId = 'keys' | 'usage' | 'docs';
type CodeLang = 'curl' | 'python' | 'nodejs';

// ─── Code Snippets ───────────────────────────────────────────────────────────

const CODE_SNIPPETS: Record<CodeLang, (key: string) => string> = {
  curl: (key) => `# Convert PDF to DOCX using ConvertXAI API
curl -X POST "https://api.ConvertXAI.com/api/convert/pdf-to-docx" \\
  -H "X-API-Key: ${key}" \\
  -H "Accept: application/json" \\
  -F "file=@document.pdf" \\
  -o "output.docx"

# Summarize a document with AI
curl -X POST "https://api.ConvertXAI.com/api/ai/summarize" \\
  -H "X-API-Key: ${key}" \\
  -H "Content-Type: application/json" \\
  -d '{"text": "Your document text here...", "style": "bullets"}'`,

  python: (key) => `import requests

# ConvertXAI Python SDK example
API_KEY = "${key}"
BASE_URL = "https://api.ConvertXAI.com"

headers = {"X-API-Key": API_KEY}

# Convert PDF to DOCX
def convert_pdf_to_docx(pdf_path: str, output_path: str):
    with open(pdf_path, "rb") as f:
        response = requests.post(
            f"{BASE_URL}/api/convert/pdf-to-docx",
            headers=headers,
            files={"file": f},
        )
    response.raise_for_status()
    with open(output_path, "wb") as out:
        out.write(response.content)
    print(f"Converted successfully → {output_path}")

# Document Text Analysis & Summary API
def summarize_document(text: str, style: str = "bullets") -> str:
    response = requests.post(
        f"{BASE_URL}/api/ai/summarize",
        headers={**headers, "Content-Type": "application/json"},
        json={"text": text, "style": style},
    )
    response.raise_for_status()
    return response.json()["summary"]

# Example usage
convert_pdf_to_docx("invoice.pdf", "invoice.docx")
summary = summarize_document("Your long document here...")
print(summary)`,

  nodejs: (key) => `const FormData = require('form-data');
const fs = require('fs');
const fetch = require('node-fetch'); // npm install node-fetch

const API_KEY = '${key}';
const BASE_URL = 'https://api.ConvertXAI.com';

const headers = { 'X-API-Key': API_KEY };

// Convert PDF to DOCX
async function convertPdfToDocx(pdfPath, outputPath) {
  const form = new FormData();
  form.append('file', fs.createReadStream(pdfPath));

  const res = await fetch(\`\${BASE_URL}/api/convert/pdf-to-docx\`, {
    method: 'POST',
    headers: { ...headers, ...form.getHeaders() },
    body: form,
  });

  if (!res.ok) throw new Error(\`API error: \${res.status}\`);
  const buffer = await res.buffer();
  fs.writeFileSync(outputPath, buffer);
  console.log(\`✅ Converted → \${outputPath}\`);
}

// Document Text Analysis & Summary API
async function summarize(text, style = 'bullets') {
  const res = await fetch(\`\${BASE_URL}/api/ai/summarize\`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, style }),
  });
  const data = await res.json();
  return data.summary;
}

// Run
convertPdfToDocx('document.pdf', 'document.docx');`,
};

// ─── Sub-components ───────────────────────────────────────────────────────────

const StatCard: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: string | number;
  sub?: string;
  color?: string;
}> = ({ icon, label, value, sub, color = 'blue' }) => {
  const colorMap: Record<string, string> = {
    blue: 'from-blue-500/10 to-indigo-500/10 border-blue-500/20 text-blue-600',
    green: 'from-emerald-500/10 to-teal-500/10 border-emerald-500/20 text-emerald-600',
    purple: 'from-purple-500/10 to-violet-500/10 border-purple-500/20 text-purple-600',
    amber: 'from-amber-500/10 to-orange-500/10 border-amber-500/20 text-amber-600',
  };
  return (
    <div className={`bg-gradient-to-br ${colorMap[color]} border rounded-2xl p-5`}>
      <div className="flex items-center justify-between mb-3">
        <span className="opacity-80">{icon}</span>
        {sub && <span className="text-[10px] font-semibold text-slate-400 bg-white/60 px-2 py-0.5 rounded-full">{sub}</span>}
      </div>
      <div className="text-2xl font-bold text-slate-900">{value}</div>
      <div className="text-xs font-medium text-slate-500 mt-0.5">{label}</div>
    </div>
  );
};

const UsageMeter: React.FC<{ used: number; limit: number; label: string }> = ({ used, limit, label }) => {
  const pct = Math.min(100, Math.round((used / limit) * 100));
  const color = pct > 85 ? 'bg-red-500' : pct > 60 ? 'bg-amber-500' : 'bg-emerald-500';
  return (
    <div>
      <div className="flex justify-between text-xs font-medium text-slate-600 mb-1.5">
        <span>{label}</span>
        <span>{used.toLocaleString()} / {limit.toLocaleString()}</span>
      </div>
      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
          className={`h-full ${color} rounded-full`}
        />
      </div>
      <div className="text-[10px] text-slate-400 mt-1 text-right">{pct}% used</div>
    </div>
  );
};

// ─── Main Component ───────────────────────────────────────────────────────────

const DeveloperPortalPage: React.FC = () => {
  const { isAuthenticated } = useAuthStore();
  const [activeTab, setActiveTab] = useState<TabId>('keys');
  const [apiKeys, setApiKeys] = useState<ApiKeyEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [showNewKeyDialog, setShowNewKeyDialog] = useState(false);
  const [newCreatedKey, setNewCreatedKey] = useState<string | null>(null);
  const [revealedKeys, setRevealedKeys] = useState<Set<string>>(new Set());
  const [codeLang, setCodeLang] = useState<CodeLang>('curl');
  const [copied, setCopied] = useState(false);

  const demoKey = apiKeys[0]?.key_prefix
    ? `df_live_${apiKeys[0].key_prefix}...`
    : 'df_live_your_api_key_here';

  useEffect(() => {
    if (isAuthenticated) {
      fetchApiKeys();
    } else {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  const fetchApiKeys = async () => {
    setIsLoading(true);
    try {
      const { data } = await api.get('/api/developer/keys');
      setApiKeys(data?.keys || data || []);
    } catch {
      // Demo mode for unauthenticated visitors
      setApiKeys([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateKey = async () => {
    if (!newKeyName.trim()) {
      toast.error('Please enter a name for the API key');
      return;
    }
    setIsCreating(true);
    try {
      const { data } = await api.post('/api/developer/keys', { name: newKeyName.trim() });
      setNewCreatedKey(data.key || data.raw_key || null);
      setNewKeyName('');
      setShowNewKeyDialog(false);
      await fetchApiKeys();
      toast.success('🔑 API key created successfully!');
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to create API key');
    } finally {
      setIsCreating(false);
    }
  };

  const handleRevokeKey = async (keyId: string) => {
    if (!window.confirm('Revoke this API key? All requests using it will fail immediately.')) return;
    try {
      await api.delete(`/api/developer/keys/${keyId}`);
      await fetchApiKeys();
      toast.success('API key revoked');
    } catch {
      toast.error('Failed to revoke key');
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      toast.success('Copied to clipboard!');
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const codeSnippet = CODE_SNIPPETS[codeLang](demoKey);

  const TABS: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: 'keys', label: 'API Keys', icon: <Key className="w-4 h-4" /> },
    { id: 'usage', label: 'Usage', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'docs', label: 'Code Examples', icon: <Code2 className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0a0a1a] via-[#0f0f2e] to-[#0a0a1a]">
      <Navbar />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-28 pb-20">

        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-10"
        >
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg">
              <Terminal className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                Developer Portal
              </h1>
              <p className="text-slate-400 text-sm font-medium">
                Manage API keys, monitor usage, and explore integration examples
              </p>
            </div>
          </div>

          {/* Stats row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
            <StatCard icon={<Key className="w-5 h-5" />} label="Active Keys" value={apiKeys.filter(k => k.is_active).length} color="blue" />
            <StatCard icon={<Zap className="w-5 h-5" />} label="Requests Today" value={(apiKeys[0]?.requests_today ?? 0).toLocaleString()} sub="today" color="green" />
            <StatCard icon={<TrendingUp className="w-5 h-5" />} label="This Month" value={(apiKeys[0]?.requests_this_month ?? 0).toLocaleString()} sub="month" color="purple" />
            <StatCard icon={<Shield className="w-5 h-5" />} label="API Version" value="v1.0" sub="stable" color="amber" />
          </div>
        </motion.div>

        {/* Tabs */}
        <div className="flex gap-1 bg-white/5 border border-white/10 rounded-2xl p-1 mb-6 w-fit">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              id={`dev-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
                activeTab === tab.id
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          {/* ─── Keys Tab ─────────────────────────────────────────────────── */}
          {activeTab === 'keys' && (
            <motion.div
              key="keys"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="space-y-4"
            >
              {/* New Key Banner */}
              {newCreatedKey && (
                <div className="bg-emerald-900/30 border border-emerald-500/40 rounded-2xl p-5">
                  <div className="flex items-center gap-2 text-emerald-400 font-bold mb-2">
                    <CheckCircle2 className="w-4 h-4" />
                    API Key Created — Copy it now, it won't be shown again!
                  </div>
                  <div className="flex items-center gap-3 bg-black/40 rounded-xl px-4 py-3 font-mono text-sm text-emerald-300 break-all">
                    <span className="flex-1">{newCreatedKey}</span>
                    <button
                      id="copy-new-key-btn"
                      onClick={() => copyToClipboard(newCreatedKey)}
                      className="shrink-0 text-emerald-400 hover:text-white transition-colors"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                  <button
                    onClick={() => setNewCreatedKey(null)}
                    className="mt-3 text-xs text-slate-500 hover:text-slate-300 transition-colors"
                  >
                    I've saved it — dismiss
                  </button>
                </div>
              )}

              {/* Keys List Header */}
              <div className="flex items-center justify-between">
                <h2 className="text-white font-bold text-lg">Your API Keys</h2>
                <button
                  id="create-api-key-btn"
                  onClick={() => setShowNewKeyDialog(true)}
                  className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4 py-2 rounded-xl transition-all shadow-md shadow-blue-600/30"
                >
                  <Plus className="w-4 h-4" />
                  New Key
                </button>
              </div>

              {/* Create Key Dialog */}
              <AnimatePresence>
                {showNewKeyDialog && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.97 }}
                    className="bg-white/5 border border-white/10 rounded-2xl p-5"
                  >
                    <h3 className="text-white font-bold mb-3">Name your API key</h3>
                    <div className="flex gap-3">
                      <input
                        id="api-key-name-input"
                        type="text"
                        value={newKeyName}
                        onChange={(e) => setNewKeyName(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleCreateKey()}
                        placeholder="e.g. Production App, My Automation Script"
                        className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
                      />
                      <button
                        onClick={handleCreateKey}
                        disabled={isCreating}
                        className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold text-sm px-5 py-2.5 rounded-xl transition-all flex items-center gap-2"
                      >
                        {isCreating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Key className="w-4 h-4" />}
                        Create
                      </button>
                      <button
                        onClick={() => setShowNewKeyDialog(false)}
                        className="text-slate-500 hover:text-white text-sm px-3 py-2.5 rounded-xl hover:bg-white/5 transition-all"
                      >
                        Cancel
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Keys List */}
              {isLoading ? (
                <div className="text-center py-12 text-slate-500">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-3" />
                  Loading your API keys...
                </div>
              ) : apiKeys.length === 0 ? (
                <div className="text-center py-16 border border-dashed border-white/10 rounded-2xl">
                  <Key className="w-10 h-10 text-slate-600 mx-auto mb-3" />
                  <p className="text-slate-400 font-medium">No API keys yet</p>
                  <p className="text-slate-600 text-sm mt-1">
                    {isAuthenticated ? 'Create your first API key to start integrating.' : 'Log in to create API keys.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {apiKeys.map((key) => (
                    <motion.div
                      key={key.id}
                      layout
                      className="bg-white/5 border border-white/10 hover:border-white/20 rounded-2xl p-5 transition-all"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-bold text-white text-sm truncate">{key.name}</span>
                            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                              key.is_active ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'
                            }`}>
                              {key.is_active ? 'Active' : 'Revoked'}
                            </span>
                          </div>
                          <div className="font-mono text-xs text-slate-400 break-all">
                            {revealedKeys.has(key.id) ? (key.key_prefix || 'df_live_...') : `df_live_${(key.key_prefix || '').slice(0, 8)}...`}
                          </div>
                          <div className="flex gap-4 mt-2 text-[10px] text-slate-500 font-medium">
                            <span>Created {new Date(key.created_at).toLocaleDateString()}</span>
                            {key.last_used_at && (
                              <span>Last used {new Date(key.last_used_at).toLocaleDateString()}</span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => setRevealedKeys(prev => {
                              const next = new Set(prev);
                              next.has(key.id) ? next.delete(key.id) : next.add(key.id);
                              return next;
                            })}
                            className="text-slate-500 hover:text-white transition-colors p-1.5 rounded-lg hover:bg-white/5"
                            title="Toggle visibility"
                          >
                            {revealedKeys.has(key.id) ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            onClick={() => copyToClipboard(key.key_prefix || '')}
                            className="text-slate-500 hover:text-white transition-colors p-1.5 rounded-lg hover:bg-white/5"
                            title="Copy key prefix"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          {key.is_active && (
                            <button
                              onClick={() => handleRevokeKey(key.id)}
                              className="text-red-500/70 hover:text-red-400 transition-colors p-1.5 rounded-lg hover:bg-red-500/10"
                              title="Revoke key"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {/* ─── Usage Tab ────────────────────────────────────────────────── */}
          {activeTab === 'usage' && (
            <motion.div
              key="usage"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="space-y-6"
            >
              <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
                <h2 className="text-white font-bold text-lg mb-5 flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-blue-400" />
                  Monthly API Usage
                </h2>
                <div className="space-y-5">
                  <UsageMeter
                    used={apiKeys[0]?.requests_this_month ?? 247}
                    limit={apiKeys[0]?.monthly_limit ?? 1000}
                    label="API Requests (Free Tier)"
                  />
                  <UsageMeter used={12} limit={50} label="AI Summarize Requests" />
                  <UsageMeter used={8} limit={25} label="Document Classifier Scans" />
                </div>
              </div>

              <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
                <h3 className="text-white font-semibold mb-4 flex items-center gap-2">
                  <Globe className="w-4 h-4 text-slate-400" />
                  Endpoints Used
                </h3>
                <div className="space-y-2">
                  {[
                    { endpoint: 'POST /api/convert/pdf-to-docx', calls: 142, color: 'blue' },
                    { endpoint: 'POST /api/ai/summarize', calls: 58, color: 'purple' },
                    { endpoint: 'POST /api/ai/invoice', calls: 31, color: 'emerald' },
                    { endpoint: 'POST /api/convert/image', calls: 16, color: 'amber' },
                  ].map((ep) => (
                    <div key={ep.endpoint} className="flex items-center justify-between text-xs py-2 border-b border-white/5 last:border-0">
                      <span className="font-mono text-slate-300">{ep.endpoint}</span>
                      <span className={`font-bold text-${ep.color}-400`}>{ep.calls} calls</span>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          {/* ─── Code Examples Tab ────────────────────────────────────────── */}
          {activeTab === 'docs' && (
            <motion.div
              key="docs"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="space-y-5"
            >
              {/* Info bar */}
              <div className="flex items-center gap-3 bg-blue-500/10 border border-blue-500/20 rounded-xl px-4 py-3 text-sm text-blue-300">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Replace <code className="bg-blue-500/20 px-1 rounded font-mono text-xs">{demoKey}</code> with your actual API key from the Keys tab.</span>
              </div>

              {/* Language Selector */}
              <div className="flex gap-1 bg-white/5 border border-white/10 rounded-xl p-1 w-fit">
                {(['curl', 'python', 'nodejs'] as CodeLang[]).map((lang) => (
                  <button
                    key={lang}
                    id={`code-lang-${lang}`}
                    onClick={() => setCodeLang(lang)}
                    className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      codeLang === lang ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {lang === 'nodejs' ? 'Node.js' : lang === 'curl' ? 'cURL' : 'Python'}
                  </button>
                ))}
              </div>

              {/* Code Block */}
              <div className="relative bg-[#0d1117] border border-white/10 rounded-2xl overflow-hidden">
                <div className="flex items-center justify-between px-4 py-2.5 bg-white/5 border-b border-white/10">
                  <div className="flex items-center gap-2">
                    <Cpu className="w-3.5 h-3.5 text-slate-500" />
                    <span className="text-xs font-semibold text-slate-400">
                      {codeLang === 'curl' ? 'Terminal' : codeLang === 'python' ? 'Python 3.8+' : 'Node.js 18+'}
                    </span>
                  </div>
                  <button
                    id="copy-code-btn"
                    onClick={() => copyToClipboard(codeSnippet)}
                    className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors"
                  >
                    {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied!' : 'Copy'}
                  </button>
                </div>
                <pre className="p-5 text-xs text-slate-300 leading-relaxed overflow-x-auto font-mono whitespace-pre-wrap">
                  {codeSnippet}
                </pre>
              </div>

              {/* API Reference Link */}
              <div className="flex items-center gap-3 bg-white/5 border border-white/10 rounded-xl px-4 py-4">
                <BookOpen className="w-5 h-5 text-slate-400 shrink-0" />
                <div>
                  <p className="text-white font-semibold text-sm">Full API Reference</p>
                  <p className="text-slate-500 text-xs">Explore all endpoints, parameters, and response schemas.</p>
                </div>
                <a
                  href="/docs"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-auto text-xs text-blue-400 hover:text-blue-300 font-semibold transition-colors shrink-0"
                >
                  View Docs →
                </a>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default DeveloperPortalPage;
