import React, { useMemo, useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, ChevronRight, Upload, LogIn, Search, FileText, Send, Loader2, Trash2, Edit3 } from "lucide-react";

/**
 * JobFlow – a frontend-only demo that mimics a popular job board's flow
 * 1) Sign in → 2) Upload/parse resume → 3) Search jobs → 4) Select & auto-fill → 5) Review & submit
 *
 * Notes
 * - No external APIs. Everything is mocked in-memory for easy deploy on Vercel as a static app.
 * - No brands or logos from existing job sites. Purely a UX demo for personal testing.
 * - LocalStorage persistence so refreshes keep your session & mock data.
 * - A right-hand live log shows every step the "agent" is taking for transparency.
 *
 * How to use this in a real project
 * - Drop this as your App.tsx/App.jsx in a Vite or Next.js project and deploy to Vercel.
 * - Replace the mock functions with your real backend/automation/Playwright runner as needed.
 */

// ---------- Utilities ----------
const delay = (ms) => new Promise((res) => setTimeout(res, ms));
const uid = () => Math.random().toString(36).slice(2, 9);

function useLocalStorage(key, initial) {
  const [val, setVal] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  }, [key, val]);
  return [val, setVal];
}

// ---------- Mock data & parsers ----------
const MOCK_JOBS = [
  {
    id: uid(),
    title: "Frontend Engineer",
    company: "Acme, Inc.",
    location: "Remote",
    type: "Full-time",
    salary: "₹18–24 LPA",
    desc: "Build delightful UIs with React. Collaborate with design & backend.",
    questions: [
      { id: uid(), label: "Years of React experience?", type: "short" },
      { id: uid(), label: "Link to portfolio or Git repo", type: "short" },
      { id: uid(), label: "Work authorization (Yes/No)", type: "yesno" },
    ],
  },
  {
    id: uid(),
    title: "Automation QA (Playwright)",
    company: "TestPilot Labs",
    location: "Hyderabad, India",
    type: "Contract",
    salary: "₹10–16 LPA",
    desc: "Author robust Playwright scripts, CI integration, and dashboards.",
    questions: [
      { id: uid(), label: "Years of Playwright?", type: "short" },
      { id: uid(), label: "Comfort with TypeScript (Yes/No)", type: "yesno" },
    ],
  },
  {
    id: uid(),
    title: "Full‑Stack Developer",
    company: "Nimbus Cloud",
    location: "Bengaluru, India",
    type: "Hybrid",
    salary: "₹20–28 LPA",
    desc: "Next.js, Node, SQL, and a love for product craft.",
    questions: [
      { id: uid(), label: "Primary stack?", type: "short" },
      { id: uid(), label: "Notice period (days)", type: "short" },
    ],
  },
];

function smartParseResume(text) {
  // Very naive extraction for demo. Replace with a real parser.
  const email = (text.match(/[\w.-]+@[\w.-]+\.[A-Za-z]{2,}/) || [""])[0];
  const phone = (text.match(/[+]?\d[\d\s-]{6,}/) || [""])[0];
  const name = (text.match(/\b([A-Z][a-z]+\s[A-Z][a-z]+)\b/) || [""])[0];
  const skills = Array.from(new Set((text.match(/react|next|node|typescript|playwright|python|java/gi) || []).map(s => s.toLowerCase())));
  return { name, email, phone, skills };
}

// ---------- Components ----------
const Step = ({ n, title, icon, active, done }) => (
  <div className={`flex items-center gap-2 ${done ? "text-emerald-600" : active ? "text-blue-600" : "text-gray-500"}`}>
    <div className={`w-6 h-6 rounded-full flex items-center justify-center border ${done ? "bg-emerald-50 border-emerald-300" : active ? "bg-blue-50 border-blue-300" : "bg-gray-50 border-gray-300"}`}>
      {done ? <Check size={16}/> : icon}
    </div>
    <div className="text-sm font-medium">{n}. {title}</div>
  </div>
);

const Card = ({ children, className='' }) => (
  <div className={`rounded-2xl border border-gray-200 bg-white shadow-sm p-5 ${className}`}>{children}</div>
);

const Field = ({ label, children }) => (
  <label className="block mb-3">
    <div className="text-sm font-medium text-gray-700 mb-1">{label}</div>
    {children}
  </label>
);

const Button = ({ children, className='', ...props }) => (
  <button className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2 border border-gray-300 shadow-sm hover:shadow transition disabled:opacity-50 ${className}`} {...props}>
    {children}
  </button>
);

const LogPanel = ({ lines, onClear }) => (
  <Card className="h-[520px] overflow-auto sticky top-4">
    <div className="flex items-center justify-between mb-2">
      <h3 className="font-semibold">Live Agent Log</h3>
      <Button onClick={onClear} className="text-xs py-1 px-2"><Trash2 size={14}/>Clear</Button>
    </div>
    <div className="space-y-2 text-sm">
      {lines.length === 0 ? (
        <div className="text-gray-500">No activity yet. Your actions will appear here.</div>
      ) : (
        lines.map((l) => (
          <div key={l.id} className="grid grid-cols-[110px_1fr] gap-3 items-start">
            <div className="text-gray-500 tabular-nums">{new Date(l.ts).toLocaleTimeString()}</div>
            <div>
              <div className="font-medium">{l.title}</div>
              {l.detail && <div className="text-gray-600">{l.detail}</div>}
            </div>
          </div>
        ))
      )}
    </div>
  </Card>
);

export default function App() {
  const [step, setStep] = useLocalStorage("jf_step", 1);
  const [log, setLog] = useLocalStorage("jf_log", []);
  const [user, setUser] = useLocalStorage("jf_user", { email: "", name: "", phone: "" });
  const [resume, setResume] = useLocalStorage("jf_resume", { text: "", parsed: null });
  const [query, setQuery] = useLocalStorage("jf_query", { role: "", location: "", type: "Any" });
  const [results, setResults] = useLocalStorage("jf_results", []);
  const [selected, setSelected] = useLocalStorage("jf_selected", {});
  const [applications, setApplications] = useLocalStorage("jf_apps", []);
  const [busy, setBusy] = useState(false);

  const addLog = (title, detail="") => setLog((ls) => [...ls, { id: uid(), ts: Date.now(), title, detail }]);
  const clearLog = () => setLog([]);

  const resetAll = () => {
    setStep(1);
    setUser({ email: "", name: "", phone: "" });
    setResume({ text: "", parsed: null });
    setQuery({ role: "", location: "", type: "Any" });
    setResults([]);
    setSelected({});
    setApplications([]);
    setLog([]);
  };

  // ---------- Step handlers ----------
  const doSignIn = async (e) => {
    e.preventDefault();
    if (!user.email) return alert("Enter email");
    setBusy(true);
    addLog("Signing in", `as ${user.email}`);
    await delay(700);
    addLog("MFA check", "No MFA configured. Proceeding.");
    await delay(400);
    addLog("Session established", "Demo token stored locally.");
    setBusy(false);
    setStep(2);
  };

  const doParseResume = async () => {
    if (!resume.text.trim()) return alert("Paste some resume text first");
    setBusy(true);
    addLog("Parsing resume", "Extracting contact & skills");
    await delay(600);
    const parsed = smartParseResume(resume.text);
    setResume((r) => ({ ...r, parsed }));
    setUser((u) => ({ ...u, name: u.name || parsed.name || "", email: u.email || parsed.email || "", phone: u.phone || parsed.phone || "" }));
    addLog("Parsed resume", JSON.stringify(parsed));
    setBusy(false);
    setStep(3);
  };

  const doSearch = async (e) => {
    e.preventDefault();
    setBusy(true);
    addLog("Searching jobs", `${query.role || "Any"} in ${query.location || "Anywhere"}`);
    await delay(700);
    // Very naive matching: filter by role keyword & type
    const filtered = MOCK_JOBS.filter(j => (
      (!query.role || j.title.toLowerCase().includes(query.role.toLowerCase())) &&
      (!query.type || query.type === "Any" || j.type.toLowerCase().includes(query.type.toLowerCase()))
    ));
    setResults(filtered);
    addLog("Found results", `${filtered.length} jobs`);
    setBusy(false);
  };

  const toggleSelect = (id) => setSelected((s) => ({ ...s, [id]: !s[id] }));

  const doAutoFill = async () => {
    const picked = results.filter(r => selected[r.id]);
    if (picked.length === 0) return alert("Select at least one job");
    setBusy(true);
    for (const job of picked) {
      addLog("Opening job", `${job.title} @ ${job.company}`);
      await delay(400);
      addLog("Auto-filling application", "Using parsed resume + defaults");
      await delay(600);
      // Build a mock application
      const answers = {};
      for (const q of job.questions) {
        answers[q.id] = q.type === "yesno" ? "Yes" : resume.parsed?.skills?.[0] || "3 years";
      }
      setApplications((apps) => [
        ...apps.filter(a => a.jobId !== job.id),
        {
          id: uid(),
          jobId: job.id,
          jobTitle: job.title,
          company: job.company,
          status: "ready",
          answers,
          applicant: { name: user.name, email: user.email, phone: user.phone },
        },
      ]);
      addLog("Review step", "Application staged for review");
      await delay(300);
    }
    setBusy(false);
    setStep(4);
  };

  const doSubmitAll = async () => {
    const staged = applications.filter(a => a.status === "ready");
    if (staged.length === 0) return alert("Nothing to submit");
    setBusy(true);
    for (const app of staged) {
      addLog("Submitting application", `${app.jobTitle} @ ${app.company}`);
      await delay(700);
      setApplications((apps) => apps.map(x => x.id === app.id ? { ...x, status: "submitted", submittedAt: Date.now() } : x));
      addLog("Submission complete", `${app.jobTitle}`);
    }
    setBusy(false);
    setStep(5);
  };

  const editAnswer = (appId, qid, val) => {
    setApplications((apps) => apps.map(a => a.id === appId ? { ...a, answers: { ...a.answers, [qid]: val } } : a));
  };

  const removeApp = (id) => setApplications((apps) => apps.filter(a => a.id !== id));

  // ---------- UI ----------
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="sticky top-0 z-10 bg-white/80 backdrop-blur border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-xl">JobFlow</div>
          <div className="flex items-center gap-2 text-sm text-gray-600">
            <Button onClick={resetAll}><Trash2 size={16}/>Reset</Button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 grid grid-cols-1 md:grid-cols-[1fr_340px] gap-6">
        <div className="space-y-6">
          {/* Progress */}
          <Card>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              <Step n={1} title="Sign in" icon={<LogIn size={16}/>} active={step===1} done={step>1}/>
              <Step n={2} title="Resume" icon={<Upload size={16}/>} active={step===2} done={step>2}/>
              <Step n={3} title="Search" icon={<Search size={16}/>} active={step===3} done={step>3}/>
              <Step n={4} title="Review" icon={<FileText size={16}/>} active={step===4} done={step>4}/>
              <Step n={5} title="Submit" icon={<Send size={16}/>} active={step===5} done={step>5}/>
            </div>
          </Card>

          {/* Step 1: Sign in */}
          {step === 1 && (
            <Card>
              <form onSubmit={doSignIn} className="grid sm:grid-cols-2 gap-4">
                <Field label="Email">
                  <input className="w-full rounded-xl border px-3 py-2" type="email" value={user.email} onChange={(e)=>setUser({...user, email:e.target.value})} placeholder="you@example.com" />
                </Field>
                <Field label="Password">
                  <input className="w-full rounded-xl border px-3 py-2" type="password" placeholder="••••••••" />
                </Field>
                <div className="sm:col-span-2 flex items-center gap-2">
                  <Button type="submit" disabled={busy} className="bg-blue-600 text-white border-blue-600">
                    {busy ? <Loader2 className="animate-spin" size={16}/> : <LogIn size={16}/>} Sign in
                  </Button>
                  <div className="text-sm text-gray-600">Demo only – no real auth.</div>
                </div>
              </form>
            </Card>
          )}

          {/* Step 2: Resume */}
          {step === 2 && (
            <Card>
              <div className="grid sm:grid-cols-2 gap-4">
                <Field label="Paste resume text (demo parser will extract name/email/phone/skills)">
                  <textarea rows={8} className="w-full rounded-xl border px-3 py-2" value={resume.text} onChange={(e)=>setResume({...resume, text:e.target.value})} placeholder={`Jane Doe\nSenior Frontend Engineer\nEmail: jane@doe.dev\nPhone: +91 9876543210\nSkills: React, Next.js, TypeScript, Playwright, Node`}/>
                </Field>
                <div className="space-y-4">
                  <Field label="Name"><input className="w-full rounded-xl border px-3 py-2" value={user.name} onChange={(e)=>setUser({...user, name:e.target.value})}/></Field>
                  <Field label="Phone"><input className="w-full rounded-xl border px-3 py-2" value={user.phone} onChange={(e)=>setUser({...user, phone:e.target.value})}/></Field>
                  <Button onClick={doParseResume} disabled={busy} className="bg-blue-600 text-white border-blue-600">
                    {busy ? <Loader2 className="animate-spin" size={16}/> : <Upload size={16}/>} Parse & continue
                  </Button>
                </div>
              </div>
            </Card>
          )}

          {/* Step 3: Search */}
          {step === 3 && (
            <Card>
              <form onSubmit={doSearch} className="grid sm:grid-cols-4 gap-4">
                <Field label="Role / keyword"><input className="w-full rounded-xl border px-3 py-2" value={query.role} onChange={(e)=>setQuery({...query, role:e.target.value})} placeholder="e.g., Playwright"/></Field>
                <Field label="Location"><input className="w-full rounded-xl border px-3 py-2" value={query.location} onChange={(e)=>setQuery({...query, location:e.target.value})} placeholder="e.g., Remote or Bengaluru"/></Field>
                <Field label="Type">
                  <select className="w-full rounded-xl border px-3 py-2" value={query.type} onChange={(e)=>setQuery({...query, type:e.target.value})}>
                    <option>Any</option>
                    <option>Full-time</option>
                    <option>Contract</option>
                    <option>Hybrid</option>
                  </select>
                </Field>
                <div className="flex items-end gap-2">
                  <Button type="submit" disabled={busy} className="bg-blue-600 text-white border-blue-600 w-full">
                    {busy ? <Loader2 className="animate-spin" size={16}/> : <Search size={16}/>} Search
                  </Button>
                </div>
              </form>
              <div className="mt-5 grid gap-3">
                {results.length === 0 ? (
                  <div className="text-gray-600">No results yet. Try a keyword like "React" or "Playwright".</div>
                ) : (
                  results.map((job)=> (
                    <div key={job.id} className="rounded-xl border p-4 bg-gray-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="font-semibold">{job.title}</div>
                        <div className="text-sm text-gray-700">{job.company} • {job.location} • {job.type} • {job.salary}</div>
                        <div className="text-sm text-gray-600 mt-1">{job.desc}</div>
                      </div>
                      <div className="flex items-center gap-3">
                        <label className="inline-flex items-center gap-2 text-sm">
                          <input type="checkbox" checked={!!selected[job.id]} onChange={()=>toggleSelect(job.id)} /> Select
                        </label>
                        <Button onClick={()=>{ setSelected(s=>({...s, [job.id]: true})); doAutoFill(); }} className="bg-emerald-600 text-white border-emerald-600">
                          Auto‑fill
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
              {results.length>0 && (
                <div className="mt-4">
                  <Button onClick={doAutoFill} disabled={busy} className="bg-emerald-600 text-white border-emerald-600">
                    {busy ? <Loader2 className="animate-spin" size={16}/> : <FileText size={16}/>} Auto‑fill selected
                  </Button>
                </div>
              )}
            </Card>
          )}

          {/* Step 4: Review */}
          {step === 4 && (
            <Card>
              <div className="space-y-4">
                {applications.filter(a=>a.status!=="submitted").length===0 ? (
                  <div className="text-gray-600">Nothing staged yet. Go back to Search, select jobs, and Auto‑fill.</div>
                ) : (
                  applications.filter(a=>a.status!=="submitted").map((app)=>{
                    const job = results.find(r=>r.id===app.jobId) || MOCK_JOBS.find(r=>r.id===app.jobId);
                    return (
                      <div key={app.id} className="rounded-xl border p-4 bg-gray-50">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <div className="font-semibold">{app.jobTitle}</div>
                            <div className="text-sm text-gray-700">{app.company}</div>
                          </div>
                          <Button onClick={()=>removeApp(app.id)}><Trash2 size={16}/>Remove</Button>
                        </div>
                        <div className="grid sm:grid-cols-2 gap-4 mt-3">
                          <Field label="Name"><input className="w-full rounded-xl border px-3 py-2" value={app.applicant.name} onChange={(e)=>setApplications((apps)=>apps.map(x=>x.id===app.id?{...x, applicant:{...x.applicant, name:e.target.value}}:x))}/></Field>
                          <Field label="Email"><input className="w-full rounded-xl border px-3 py-2" value={app.applicant.email} onChange={(e)=>setApplications((apps)=>apps.map(x=>x.id===app.id?{...x, applicant:{...x.applicant, email:e.target.value}}:x))}/></Field>
                          <Field label="Phone"><input className="w-full rounded-xl border px-3 py-2" value={app.applicant.phone} onChange={(e)=>setApplications((apps)=>apps.map(x=>x.id===app.id?{...x, applicant:{...x.applicant, phone:e.target.value}}:x))}/></Field>
                        </div>
                        <div className="mt-3">
                          <div className="text-sm font-medium text-gray-700 mb-1">Screening questions</div>
                          <div className="grid sm:grid-cols-2 gap-3">
                            {job?.questions?.map((q)=> (
                              <label key={q.id} className="text-sm">
                                <div className="text-gray-700 mb-1">{q.label}</div>
                                {q.type === "yesno" ? (
                                  <select className="w-full rounded-xl border px-3 py-2" value={app.answers[q.id]} onChange={(e)=>editAnswer(app.id, q.id, e.target.value)}>
                                    <option>Yes</option>
                                    <option>No</option>
                                  </select>
                                ) : (
                                  <input className="w-full rounded-xl border px-3 py-2" value={app.answers[q.id]||""} onChange={(e)=>editAnswer(app.id, q.id, e.target.value)} />
                                )}
                              </label>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
              <div className="mt-4 flex items-center gap-2">
                <Button onClick={doSubmitAll} disabled={busy} className="bg-blue-600 text-white border-blue-600">
                  {busy ? <Loader2 className="animate-spin" size={16}/> : <Send size={16}/>} Submit all
                </Button>
                <div className="text-sm text-gray-600">Submits staged applications (demo only).</div>
              </div>
            </Card>
          )}

          {/* Step 5: Submitted */}
          {step === 5 && (
            <Card>
              <h3 className="font-semibold mb-3">Submitted applications</h3>
              <div className="space-y-3">
                {applications.filter(a=>a.status==="submitted").length===0 ? (
                  <div className="text-gray-600">Nothing submitted yet.</div>
                ) : (
                  applications.filter(a=>a.status==="submitted").map((a)=> (
                    <div key={a.id} className="rounded-xl border p-4 bg-gray-50">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-semibold">{a.jobTitle}</div>
                          <div className="text-sm text-gray-700">{a.company}</div>
                        </div>
                        <div className="text-emerald-700 text-sm font-medium">Submitted {new Date(a.submittedAt).toLocaleString()}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div className="mt-4">
                <Button onClick={()=>setStep(3)} className="bg-gray-900 text-white border-gray-900">+ Find more jobs</Button>
              </div>
            </Card>
          )}
        </div>

        {/* Right column: Live log */}
        <div>
          <LogPanel lines={log} onClear={clearLog}/>
          <Card className="mt-6">
            <h3 className="font-semibold mb-2">What this demo proves</h3>
            <ul className="list-disc pl-5 text-sm text-gray-700 space-y-1">
              <li>Clean, step‑by‑step UX similar to major job sites (without copying branding).</li>
              <li>Resume parsing → search → auto‑fill → review → submit, all mocked on the client.</li>
              <li>Replace mocks with a backend or a Playwright runner for real automation.</li>
            </ul>
          </Card>
        </div>
      </main>

      <footer className="max-w-6xl mx-auto px-4 pb-10 text-xs text-gray-600">
        <div className="rounded-2xl border bg-white p-4">
          <strong>Disclaimer:</strong> This is a frontend‑only UX demo. It does not log in to third‑party sites or submit real job applications.
        </div>
      </footer>
    </div>
  );
}
