import React, { useState, useRef, useEffect, useCallback } from 'react';


import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import { transform } from 'sucrase';

// Import unDraw SVGs for Tab Empty States
import undrawSearch from './assets/undraw_pair-programming_9jyg.svg';
import undrawViz from './assets/undraw_code-thinking_0vf2.svg';
import undrawDebug from './assets/undraw_fixing-bugs_1ytu.svg';
import undrawHistory from './assets/undraw_my-code-snippets_1t66.svg';
import undrawConvert from './assets/undraw_typing-code_6t2b.svg';
import undrawExecute from './assets/undraw_code-review_jdgp.svg';
import undrawDeveloper from './assets/undraw_developer-avatar_f6ac.svg';

import LandingPage from './LandingPage';
import './index.css';

// ─── Custom Visualizer Renderer ────────────────────────────────────────────────
const RenderValue = ({ val }) => {
  if (!val) return <span style={{ color: '#94a3b8' }}>undefined</span>;
  if (val.kind === 'ref') {
    return <span style={{ color: '#3b82f6', background: '#eff6ff', padding: '2px 6px', borderRadius: '4px', fontSize: '0.8rem', fontWeight: 600, border: '1px solid #bfdbfe', fontFamily: '"Fira Code", monospace' }}>Ref {val.hid}</span>;
  }
  if (val.kind === 'str') return <span style={{ color: '#10b981', fontFamily: '"Fira Code", monospace' }}>"{val.v}"</span>;
  if (val.kind === 'int' || val.kind === 'float') return <span style={{ color: '#f59e0b', fontFamily: '"Fira Code", monospace', fontWeight: 600 }}>{val.v}</span>;
  if (val.kind === 'bool') return <span style={{ color: '#ec4899', fontWeight: 600, fontFamily: '"Fira Code", monospace' }}>{val.v ? 'True' : 'False'}</span>;
  if (val.kind === 'None') return <span style={{ color: '#64748b', fontStyle: 'italic', fontFamily: '"Fira Code", monospace' }}>None</span>;
  return <span style={{ fontFamily: '"Fira Code", monospace' }}>{String(val.v || val)}</span>;
};


// ─── Main App ─────────────────────────────────────────────────────────────────
function App({ initialUser = null }) {
  const [currentView, setCurrentView] = useState('landing');
  const [activeTab, setActiveTab] = useState('converter');

  const [user, setUser] = useState(initialUser);
  const [theme, setTheme] = useState('light');
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const profileMenuRef = useRef(null);

  // Close profile menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target)) {
        setShowProfileMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // ── Per-mode isolated code state (no sharing between modes) ─────────────────
  const [editorCode, setEditorCode] = useState('');
  const [visualizerCode, setVisualizerCode] = useState('');
  const [converterCode, setConverterCode] = useState('');
  const [targetCode, setTargetCode] = useState('');
  const [debuggerCode, setDebuggerCode] = useState('');
  const [execLang, setExecLang] = useState('Python');

  const handleLanguageChange = (lang) => {
    setExecLang(lang);
    setOutput('');
    setExecInput('');
    setVisualizerUrl('');
    setIsVisualizing(false);
    setVizTrace(null);
    setVizError('');
    setVizStep(0);
    setShowVizEditor(true);
  };


  // Compiler / Interactive Terminal State
  const [output, setOutput] = useState(''); // kept for debugger integration
  const [isError, setIsError] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);
  const [terminalLines, setTerminalLines] = useState([]);
  const [waitingForInput, setWaitingForInput] = useState(false);
  const [terminalInput, setTerminalInput] = useState('');
  const [editorInput, setEditorInput] = useState('');
  const [visualizerInput, setVisualizerInput] = useState('');
  const wsRef = useRef(null);
  const terminalEndRef = useRef(null);

  // Visualizer State
  const [visualizerUrl, setVisualizerUrl] = useState('');
  const [isVisualizing, setIsVisualizing] = useState(false);
  const [vizError, setVizError] = useState('');
  const [showVizEditor, setShowVizEditor] = useState(true);


  // Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [chatHistory, setChatHistory] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const chatContainerRef = useRef(null);

  const copyToClipboard = async (text) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        showToast('Copied to clipboard!', 'success');
      } else {
        // Fallback for non-secure contexts or older browsers
        const textArea = document.createElement("textarea");
        textArea.value = text;
        textArea.style.position = "fixed";
        textArea.style.left = "-999999px";
        textArea.style.top = "-999999px";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        try {
          document.execCommand('copy');
          showToast('Copied to clipboard!', 'success');
        } catch (err) {
          console.error("Fallback copy failed", err);
          showToast('Failed to copy text', 'error');
        }
        textArea.remove();
      }
    } catch (err) {
      console.error("Failed to copy", err);
      showToast('Failed to copy text', 'error');
    }
  };

  const handleScrollToBottom = () => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  };

  useEffect(() => {
    handleScrollToBottom();
  }, [chatHistory, isSearching]);

  // Converter State
  const [sourceLang, setSourceLang] = useState('Python');
  const [targetLang, setTargetLang] = useState('Go');
  const [isTranslating, setIsTranslating] = useState(false);
  const [fidelity, setFidelity] = useState('Natural');

  // Debugger State
  const [debugCode, setDebugCode] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [debugExplanation, setDebugExplanation] = useState('');
  const [isDebugging, setIsDebugging] = useState(false);

  // Settings / History State
  const [settingsTab, setSettingsTab] = useState('configurations'); // 'configurations' | 'history'
  const [history, setHistory] = useState([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [currentThreadId, setCurrentThreadId] = useState(() => crypto.randomUUID());

  // Toast / Inline Alert State
  const [toast, setToast] = useState(null); // { msg, type, onSkip? }
  const showToast = (msg, type = 'warn', onSkip = null, duration = 5000) => {
    setToast({ msg, type, onSkip });
    if (!onSkip) setTimeout(() => setToast(null), duration);
  };

  const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api';

  useEffect(() => {
    // Load history when tab is history OR search (for the sidebar)
    const loadHistory = async () => {
      if (!user) return;
      setIsLoadingHistory(true);
      try {
        const res = await fetch(`${API_URL}/user/${user.id}/history`);
        const data = await res.json();
        if (data.history) setHistory(data.history);
      } catch (err) {
        console.error("Failed to load history", err);
      } finally {
        setIsLoadingHistory(false);
      }
    };

    if (activeTab === 'search' && user) {
      loadHistory();
    } else if (activeTab === 'settings' && settingsTab === 'history' && user) {
      loadHistory();
    }
  }, [activeTab, settingsTab, user, API_URL]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.body.setAttribute('data-theme', theme);
  }, [theme]);

  // ── Code execution (WebSocket interactive terminal) ────────────────────────
  const handleRunCode = async () => {
    if (!editorCode.trim()) {
      showToast('Please write some code before running.', 'warn');
      return;
    }

    setTerminalLines([]);
    setOutput('');
    setIsError(false);
    setIsExecuting(true);

    try {
      const langKey = execLang.toLowerCase();
      const inputCheckRes = await fetch(`${API_URL}/analyze-input`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: editorCode, language: langKey }),
      });
      const inputCheckData = await inputCheckRes.json();

      if (inputCheckData.requires_input) {
        const expectedCount = inputCheckData.required_input_count;
        const providedLines = editorInput.split('\n').filter(line => line.trim() !== '').length;

        if (expectedCount > 0 && providedLines < expectedCount) {
          setIsExecuting(false);
          showToast(`Your code expects ${expectedCount} input(s) but you only provided ${providedLines}. Please add more lines in the Standard Input box.`, 'error');
          return;
        } else if (expectedCount === -1 && providedLines === 0) {
          setIsExecuting(false);
          showToast('Your code appears to read input in a loop. Please provide some input lines in the Standard Input box before running.', 'error');
          return;
        }
      }
    } catch (e) {
      console.error("Failed to analyze input requirements", e);
      // Proceed without blocking if the check fails
    }

    try {
      const response = await fetch(`${API_URL}/execute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          code: editorCode,
          language: execLang.toLowerCase(),
          user_id: user?.id,
          stdin: editorInput
        }),
      });

      const data = await response.json();

      if (data.error) {
        setIsError(true);
        setTerminalLines([{ type: 'stderr', text: data.error }]);
        setOutput(data.error);
      } else {
        setTerminalLines([{ type: 'stdout', text: data.output }]);
        setOutput(data.output);
      }
    } catch (err) {
      setIsError(true);
      setTerminalLines([{ type: 'stderr', text: `Execution failed: ${err.message}` }]);
    } finally {
      setIsExecuting(false);
    }
  };

  // Auto-scroll terminal to bottom
  useEffect(() => {
    if (terminalEndRef.current) {
      terminalEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [terminalLines]);

  // ── Translator ──────────────────────────────────────────────────────────────
  const handleTranslate = async () => {
    if (!converterCode.trim()) {
      showToast('Source code is empty — paste some code to translate.', 'warn');
      return;
    }
    if (sourceLang === targetLang) {
      showToast('Source and target language are the same. Please choose a different target language.', 'warn');
      return;
    }
    setTargetCode('Translating code...');
    setIsTranslating(true);
    try {
      const response = await fetch(`${API_URL}/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: converterCode, source_lang: sourceLang, target_lang: targetLang, user_id: user?.id }),
      });
      const data = await response.json();
      if (data.error) setTargetCode(`Error: ${data.error}`);
      else setTargetCode(data.translated_code);
    } catch (err) { setTargetCode(`Translation failed: ${err.message}`); }
    finally { setIsTranslating(false); }
  };

  // ── Search ──────────────────────────────────────────────────────────────────
  const handleSearch = async () => {
    if (!searchQuery.trim()) return;

    const userQuery = searchQuery;
    setChatHistory(prev => [...prev, { role: 'user', content: userQuery }]);
    setSearchQuery(''); // Clear input
    setIsSearching(true);

    try {
      const response = await fetch(`${API_URL}/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: userQuery, context_code: editorCode, user_id: user?.id, thread_id: currentThreadId }),
      });
      const data = await response.json();
      if (data.error) {
        setChatHistory(prev => [...prev, { role: 'assistant', content: `Error: ${data.error}` }]);
      } else {
        setChatHistory(prev => [...prev, { role: 'assistant', content: data.result }]);
      }
    } catch (err) {
      setChatHistory(prev => [...prev, { role: 'assistant', content: `Search failed: ${err.message}` }]);
    }
    finally { setIsSearching(false); }
  };

  const handleVisualize = async () => {
    if (!visualizerCode.trim()) {
      showToast('Please paste some code before generating a trace.', 'warn');
      return;
    }

    const langKey = execLang.toLowerCase();

    setVizError('');
    setIsVisualizing(true);

    try {
      const inputCheckRes = await fetch(`${API_URL}/analyze-input`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: visualizerCode, language: langKey }),
      });
      const inputCheckData = await inputCheckRes.json();

      if (inputCheckData.requires_input) {
        const expectedCount = inputCheckData.required_input_count;
        const providedLines = visualizerInput.split('\n').filter(line => line.trim() !== '').length;

        if (expectedCount > 0 && providedLines < expectedCount) {
          setIsVisualizing(false);
          showToast(`Your code expects ${expectedCount} input(s) but you only provided ${providedLines}. Please add more lines in the Input Prompts box.`, 'error');
          return;
        } else if (expectedCount === -1 && providedLines === 0) {
          setIsVisualizing(false);
          showToast('Your code appears to read input in a loop. Please provide some input lines in the Input Prompts box before generating a trace.', 'error');
          return;
        }
      }
    } catch (e) {
      console.error("Failed to analyze input requirements", e);
      // Proceed without blocking if the check fails
    }

    if (user) {
      try {
        await fetch(`${API_URL}/visualize`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: visualizerCode, language: execLang.toLowerCase(), user_id: user.id }),
        });
      } catch (e) {
        console.error("Failed to log visualization", e);
      }
    }

    setTimeout(() => {
      const pyMap = {
        'python': '311',
        'javascript': 'js',
        'java': 'java',
        'c': 'c_gcc9.3.0',
        'c++': 'cpp_gcc9.3.0',
        'cpp': 'cpp_gcc9.3.0'
      };

      let pyVal = pyMap[langKey];
      let codeToVisualize = visualizerCode;

      if (langKey === 'typescript') {
        try {
          // Strip TypeScript types to plain JavaScript so Python Tutor can run it
          codeToVisualize = transform(visualizerCode, { transforms: ['typescript'] }).code;
          pyVal = 'js';
        } catch (e) {
          setVizError(`Failed to parse TypeScript for visualization: ${e.message}`);
          setVisualizerUrl('');
          setIsVisualizing(false);
          return;
        }
      }

      if (!pyVal) {
        setVizError(`Language '${execLang}' is not supported by the official Python Tutor visualizer. Supported languages: Python, JavaScript, TypeScript, Java, C, C++`);
        setVisualizerUrl('');
      } else {
        const encodedCode = encodeURIComponent(codeToVisualize);
        const inputList = visualizerInput ? visualizerInput.split('\n').filter(Boolean) : [];
        const encodedInput = encodeURIComponent(JSON.stringify(inputList));
        const url = `https://pythontutor.com/iframe-embed.html#code=${encodedCode}&cumulative=false&curInstr=0&heapPrimitives=nevernest&origin=opt-frontend.js&py=${pyVal}&rawInputLstJSON=${encodedInput}&textReferences=false&editCodeDisabled=true`;
        setVisualizerUrl(url);
        setShowVizEditor(false);
      }
      setIsVisualizing(false);
    }, 500);
  };

  // ── Debugger handler ────────────────────────────────────────────────────────
  const runDebug = async (codeToDebug, errMsg) => {
    setDebugExplanation('Analyzing code and error message...');
    setIsDebugging(true);
    try {
      const response = await fetch(`${API_URL}/debug`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: codeToDebug, error_message: errMsg, user_id: user?.id }),
      });
      const data = await response.json();
      if (data.error) setDebugExplanation(`Error: ${data.error}`);
      else setDebugExplanation(data.explanation);
    } catch (err) { setDebugExplanation(`Debugging failed: ${err.message}`); }
    finally { setIsDebugging(false); }
  };

  const handleDebug = () => {
    if (!debugCode.trim()) {
      showToast('Please paste your source code to debug.', 'warn');
      return;
    }
    if (!errorMessage.trim()) {
      showToast(
        'No error message entered. Provide an error for better results, or skip to analyze the code anyway.',
        'warn',
        () => { setToast(null); runDebug(debugCode, 'No error message provided — analyze code for general issues.'); }
      );
      return;
    }
    runDebug(debugCode, errorMessage);
  };

  if (currentView === 'landing') return <LandingPage onGetStarted={() => setCurrentView('app')} onLoginSuccess={(u) => { setUser(u); setCurrentView('app'); }} theme={theme} onToggleTheme={() => setTheme(t => t === 'dark' ? 'light' : 'dark')} />;

  return (
    <div className="app-container fade-in">
      {/* ─── Global Toast Banner ─────────────────────────────────────── */}
      {toast && (
        <div style={{
          position: 'fixed', top: '70px', left: '50%', transform: 'translateX(-50%)',
          background: 'var(--bg-secondary)', border: '1px solid #f59e0b',
          borderLeft: '4px solid #f59e0b', borderRadius: '10px',
          padding: '12px 18px', zIndex: 9999, display: 'flex', alignItems: 'center',
          gap: '12px', boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
          maxWidth: '520px', width: '90%', animation: 'fadeIn 0.2s ease'
        }}>
          <span style={{ fontSize: '1.2rem' }}>⚠️</span>
          <span style={{ flex: 1, fontSize: '0.875rem', color: 'var(--text-primary)', lineHeight: 1.5 }}>{toast.msg}</span>
          <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
            {toast.onSkip && (
              <button onClick={toast.onSkip} style={{ background: 'var(--accent-primary)', color: 'white', border: 'none', borderRadius: '6px', padding: '6px 14px', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}>
                Skip anyway
              </button>
            )}
            <button onClick={() => setToast(null)} style={{ background: 'transparent', color: 'var(--text-secondary)', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '6px 10px', fontSize: '0.8rem', cursor: 'pointer' }}>
              ✕
            </button>
          </div>
        </div>
      )}
      {/* ─── Header ─────────────────────────────────────────────────────── */}
      <header className="header">
        <div className="header-left">
          <div className="header-brand" style={{ color: 'var(--accent-primary)', cursor: 'pointer' }} onClick={() => setCurrentView('landing')}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'block' }}>
              <path d="M12 2L2 7l10 5 10-5-10-5z" fill="var(--accent-primary)" fillOpacity="0.2" />
              <path d="M2 17l10 5 10-5" />
              <path d="M2 12l10 5 10-5" />
            </svg>
            <span style={{ color: 'var(--text-primary)', marginLeft: '4px' }}>CodeGenius <span style={{ color: 'var(--accent-primary)', fontWeight: 800 }}>AI</span></span>
          </div>
          <div className="header-project">Project: code-geni</div>
        </div>
        <div className="header-right" style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {/* Dark / Light Mode Toggle */}
          <button
            onClick={() => setTheme(t => t === 'dark' ? 'light' : 'dark')}
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            style={{ background: 'transparent', border: '1px solid var(--border-color)', borderRadius: '8px', width: '34px', height: '34px', cursor: 'pointer', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s', flexShrink: 0 }}
          >
            {theme === 'dark' ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="5" />
                <line x1="12" y1="1" x2="12" y2="3" />
                <line x1="12" y1="21" x2="12" y2="23" />
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                <line x1="1" y1="12" x2="3" y2="12" />
                <line x1="21" y1="12" x2="23" y2="12" />
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
          </button>
          {user ? (
            <div style={{ position: 'relative' }} ref={profileMenuRef}>
              <div
                onClick={() => setShowProfileMenu(!showProfileMenu)}
                style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '4px 12px', background: 'var(--bg-tertiary)', borderRadius: '20px', border: '1px solid var(--border-color)', cursor: 'pointer', transition: 'all 0.2s' }}
                className="hover-brighten"
              >
                {user.picture ? <img src={user.picture} style={{ width: '24px', height: '24px', borderRadius: '50%' }} alt="Profile" /> : <div className="profile-pic" style={{ width: '24px', height: '24px' }}></div>}
                <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)' }}>{user.name.split(' ')[0]}</span>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ transform: showProfileMenu ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}><polyline points="6 9 12 15 18 9"></polyline></svg>
              </div>

              {/* Profile Dropdown Menu */}
              {showProfileMenu && (
                <div className="profile-dropdown">
                  <div className="profile-dropdown-header">
                    <p className="profile-dropdown-name">{user.name}</p>
                    <p className="profile-dropdown-email">{user.email}</p>
                  </div>
                  <div className="profile-dropdown-divider"></div>
                  <button className="profile-dropdown-item" onClick={() => { setActiveTab('settings'); setShowProfileMenu(false); }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                    Settings
                  </button>
                  <div className="profile-dropdown-divider"></div>
                  <button className="profile-dropdown-item text-danger" onClick={() => { setUser(null); setShowProfileMenu(false); setCurrentView('landing'); }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>
                    Logout
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button className="btn-outline" onClick={() => setCurrentView('landing')}>Sign In</button>
          )}
        </div>
      </header>

      <main className="main-content">
        {/* ─── Sidebar ────────────────────────────────────────────────────── */}
        <aside className="sidebar">
          <div className="sidebar-top">
            <div className="sidebar-section-title">Modes</div>

            {/* Editor */}
            <button className={`sidebar-mode-btn ${activeTab === 'editor' ? 'active' : ''}`} onClick={() => setActiveTab('editor')}>
              <span className="sidebar-mode-icon editor">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="4 17 10 11 4 5" /><line x1="12" y1="19" x2="20" y2="19" /></svg>
              </span>
              <span className="sidebar-mode-text">
                <span className="sidebar-mode-label">Editor</span>
                <span className="sidebar-mode-desc">Run & test code</span>
              </span>
            </button>

            {/* Visualizer */}
            <button className={`sidebar-mode-btn ${activeTab === 'visualizer' ? 'active' : ''}`} onClick={() => setActiveTab('visualizer')}>
              <span className="sidebar-mode-icon viz">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><polygon points="10 8 16 12 10 16 10 8" /></svg>
              </span>
              <span className="sidebar-mode-text">
                <span className="sidebar-mode-label">Visualizer</span>
                <span className="sidebar-mode-desc">Step-through traces</span>
              </span>
            </button>

            {/* Debugger */}
            <button className={`sidebar-mode-btn ${activeTab === 'debugger' ? 'active' : ''}`} onClick={() => setActiveTab('debugger')}>
              <span className="sidebar-mode-icon debug">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4" /><path d="M6 20v-2a6 6 0 0 1 12 0v2" /><line x1="12" y1="14" x2="12" y2="20" /></svg>
              </span>
              <span className="sidebar-mode-text">
                <span className="sidebar-mode-label">Debugger</span>
                <span className="sidebar-mode-desc">AI error analysis</span>
              </span>
            </button>



            {/* Search */}
            <button className={`sidebar-mode-btn ${activeTab === 'search' ? 'active' : ''}`} onClick={() => setActiveTab('search')}>
              <span className="sidebar-mode-icon search">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
              </span>
              <span className="sidebar-mode-text">
                <span className="sidebar-mode-label">Search</span>
                <span className="sidebar-mode-desc">Ask AI anything</span>
              </span>
            </button>

            {/* Converter */}
            <button className={`sidebar-mode-btn ${activeTab === 'converter' ? 'active' : ''}`} onClick={() => setActiveTab('converter')}>
              <span className="sidebar-mode-icon convert">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="1 4 1 10 7 10" /><polyline points="23 20 23 14 17 14" /><path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10M23 14l-4.64 4.36A9 9 0 0 1 3.51 15" /></svg>
              </span>
              <span className="sidebar-mode-text">
                <span className="sidebar-mode-label">Converter</span>
                <span className="sidebar-mode-desc">Translate languages</span>
              </span>
            </button>

          </div>

          {/* Bottom utility row */}
          <div className="sidebar-bottom">
            <button className={`sidebar-btn ${activeTab === 'settings' ? 'active' : ''}`} onClick={() => setActiveTab('settings')}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /><circle cx="12" cy="12" r="3" /></svg>
              Settings
            </button>
          </div>
        </aside>

        <section className="tool-area" style={{ padding: '24px 32px' }}>

          {/* ═══ CONVERTER TAB ═══════════════════════════════════════════════ */}
          {activeTab === 'converter' && (
            <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', height: '100%', flex: 1, minHeight: 0 }}>
              <div className="tool-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <h1 className="tool-title">Code Converter</h1>
                  <p className="tool-desc">Translate source logic between languages with a smart conversion mode.</p>
                </div>
                <div className="tool-actions">
                  <button className="btn-primary" onClick={handleTranslate} disabled={isTranslating}>
                    {isTranslating ? <><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ animation: 'spin 1s linear infinite' }}><line x1="12" y1="2" x2="12" y2="6"></line><line x1="12" y1="18" x2="12" y2="22"></line><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line><line x1="2" y1="12" x2="6" y2="12"></line><line x1="18" y1="12" x2="22" y2="12"></line><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"></line><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"></line></svg> Translating...</> : '▶ Execute & Translate'}
                  </button>
                </div>
              </div>
              <div className="converter-layout">
                <div className="code-pane" style={{ flex: 1 }}>
                  <div className="pane-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div className="mac-controls">
                        <span className="mac-dot close"></span>
                        <span className="mac-dot minimize"></span>
                        <span className="mac-dot maximize"></span>
                      </div>
                      <span className="pane-title">Source Code</span>
                    </div>
                    <div className="viz-lang-tabs">
                      <select className="viz-lang-tab" value={sourceLang} onChange={(e) => {
                        const l = e.target.value;
                        setSourceLang(l);
                        setTargetCode('');
                      }}>
                        {['Python', 'JavaScript', 'TypeScript', 'Go', 'Rust', 'Java', 'C', 'C++'].map(l => (
                          <option key={l} value={l}>{l}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <textarea className="code-editor-area" value={converterCode} onChange={e => setConverterCode(e.target.value)} spellCheck="false" placeholder="Paste code to convert..." />
                </div>
                <div className="logic-bridge">
                  <div style={{ marginBottom: '12px', color: 'var(--accent-primary)', fontSize: '1.4rem' }}>⇄</div>
                  <div style={{ fontSize: '0.6rem', fontWeight: 700, color: 'var(--text-secondary)', letterSpacing: '1px', marginBottom: '12px' }}>MODE</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', width: '100%' }}>
                    {['Exact', 'Smart'].map(m => (
                      <button
                        key={m}
                        onClick={() => setFidelity(m)}
                        style={{
                          padding: '6px 10px',
                          borderRadius: '6px',
                          border: fidelity === m ? '1px solid var(--accent-primary)' : '1px solid var(--border-color)',
                          background: fidelity === m ? 'var(--accent-primary)' : 'transparent',
                          color: fidelity === m ? 'white' : 'var(--text-secondary)',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          fontFamily: 'inherit',
                          transition: 'all 0.2s ease'
                        }}
                      >{m}</button>
                    ))}
                  </div>
                  <div style={{ width: '100%', height: '1px', background: 'var(--border-color)', margin: '12px 0' }} />
                  <button className="btn-reconvert" onClick={handleTranslate} disabled={isTranslating}>↻ Convert</button>
                </div>
                <div className="code-pane" style={{ flex: 1 }}>
                  <div className="pane-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                      <div className="mac-controls">
                        <span className="mac-dot close"></span>
                        <span className="mac-dot minimize"></span>
                        <span className="mac-dot maximize"></span>
                      </div>
                      <span className="pane-title">Target Code</span>
                      <div className="viz-lang-tabs">
                        <select className="viz-lang-tab" value={targetLang} onChange={(e) => setTargetLang(e.target.value)}>
                          {['Python', 'JavaScript', 'TypeScript', 'Go', 'Rust', 'Java', 'C', 'C++'].map(l => (
                            <option key={l} value={l}>{l}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    {targetCode && (
                      <button
                        onClick={() => copyToClipboard(targetCode)}
                        style={{ background: 'transparent', color: '#64748b', border: '1px solid var(--border-color)', borderRadius: '4px', padding: '4px 10px', fontSize: '0.75rem', cursor: 'pointer', marginRight: '10px' }}
                      >
                        📋 Copy
                      </button>
                    )}
                  </div>
                  <textarea className="code-editor-area" value={targetCode} readOnly placeholder="Translated output will appear here..." spellCheck="false" />
                </div>
              </div>
            </div>
          )}

          {/* ═══ SEARCH TAB ══════════════════════════════════════════════════ */}
          {activeTab === 'search' && (
            <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', height: '100%', flex: 1, minHeight: 0 }}>
              <div className="tool-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <h1 className="tool-title">AI Chat</h1>
                  <p className="tool-desc">Ask questions about your codebase, patterns, or get implementation help.</p>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, paddingBottom: '20px' }}>
                <div className="code-pane" style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                  <div className="pane-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div className="mac-controls">
                        <span className="mac-dot close"></span>
                        <span className="mac-dot minimize"></span>
                        <span className="mac-dot maximize"></span>
                      </div>
                      <span className="pane-title">AI Assistant</span>
                    </div>
                  </div>
                  <div className="markdown-body" ref={chatContainerRef} style={{ flex: 1, overflowY: 'auto', padding: '20px', background: 'var(--bg-secondary)', fontSize: '0.9rem', lineHeight: '1.6', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    {chatHistory.length === 0 ? (
                      <div className="viz-empty-state" style={{ height: '100%', border: 'none' }}>
                        <img src={undrawSearch} alt="AI Assistant" style={{ width: '180px', marginBottom: '16px', filter: 'drop-shadow(0 10px 15px rgba(27, 111, 235, 0.1))', animation: 'float 6s ease-in-out infinite' }} />
                        <div>
                          <h3 className="viz-empty-title">AI Assistant</h3>
                          <p className="viz-empty-desc">Ask questions about your code, get explanations, or request refactors.</p>
                        </div>
                      </div>
                    ) : (
                      chatHistory.map((msg, idx) => (
                        <div key={idx} style={{
                          alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
                          background: msg.role === 'user' ? 'var(--accent-primary)' : 'var(--bg-tertiary)',
                          color: msg.role === 'user' ? 'white' : 'var(--text-primary)',
                          padding: '12px 18px',
                          borderRadius: '16px',
                          borderBottomRightRadius: msg.role === 'user' ? '4px' : '16px',
                          borderBottomLeftRadius: msg.role === 'assistant' ? '4px' : '16px',
                          maxWidth: '85%',
                          border: msg.role === 'user' ? 'none' : '1px solid var(--border-color)',
                          boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
                        }}>
                          {msg.role === 'assistant' ? (
                            <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw]}>{msg.content}</ReactMarkdown>
                          ) : (
                            <div style={{ whiteSpace: 'pre-wrap' }}>{msg.content}</div>
                          )}
                        </div>
                      ))
                    )}
                    {isSearching && (
                      <div style={{ alignSelf: 'flex-start', background: 'var(--bg-tertiary)', padding: '12px 18px', borderRadius: '16px', borderBottomLeftRadius: '4px', color: 'var(--text-secondary)', border: '1px solid var(--border-color)' }}>
                        <span style={{ animation: 'pulse 1.5s infinite' }}>Thinking...</span>
                      </div>
                    )}
                  </div>
                  <div style={{ padding: '16px', background: 'var(--bg-primary)', borderTop: '1px solid var(--border-color)', display: 'flex', gap: '10px' }}>
                    <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                      placeholder="Message AI Assistant..." onKeyDown={e => e.key === 'Enter' && handleSearch()}
                      style={{ flex: 1, padding: '12px 16px', borderRadius: '24px', border: '1px solid var(--border-color)', outline: 'none', background: 'var(--bg-tertiary)', color: 'var(--text-primary)' }} />
                    <button className="btn-primary" onClick={handleSearch} disabled={isSearching || !searchQuery.trim()} style={{ borderRadius: '50%', width: '45px', height: '45px', padding: 0 }}>
                      {isSearching ? <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ animation: 'spin 1s linear infinite' }}><line x1="12" y1="2" x2="12" y2="6"></line><line x1="12" y1="18" x2="12" y2="22"></line><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line><line x1="2" y1="12" x2="6" y2="12"></line><line x1="18" y1="12" x2="22" y2="12"></line><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"></line><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"></line></svg> : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>}
                    </button>
                  </div>
                  <div style={{
                    display: 'flex',
                    justifyContent: 'center',
                    padding: '10px',
                    borderTop: '1px solid var(--border-color)',
                    background: 'var(--bg-secondary)'
                  }}>
                    <button className="btn-outline" onClick={() => { setChatHistory([]); setSearchQuery(''); setCurrentThreadId(crypto.randomUUID()); }} style={{ fontSize: '0.8rem', padding: '6px 12px' }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ marginRight: '6px' }}><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                      Start New Chat
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ═══ EDITOR TAB ══════════════════════════════════════════════════ */}
          {activeTab === 'editor' && (
            <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', height: '100%', flex: 1, minHeight: 0 }}>
              <div className="tool-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexShrink: 0 }}>
                <div>
                  <h1 className="tool-title">Code Execution Engine</h1>
                  <p className="tool-desc">Write, test, and execute code in isolated sandboxes. Supports live interactive input.</p>
                </div>
                <div className="tool-actions">
                  {isExecuting && (
                    <button
                      onClick={() => { if (wsRef.current) { wsRef.current.close(); wsRef.current = null; } setIsExecuting(false); setWaitingForInput(false); setTerminalLines(prev => [...prev, { type: 'system', text: '\n[Execution cancelled]' }]); }}
                      style={{ background: 'var(--error-banner-bg)', color: 'var(--error)', border: '1px solid var(--error-banner-border)', borderRadius: '8px', padding: '8px 18px', fontWeight: 600, cursor: 'pointer', fontSize: '0.875rem', marginRight: '8px' }}
                    >
                      ■ Stop
                    </button>
                  )}
                  <button className="btn-primary" onClick={handleRunCode} disabled={isExecuting}>
                    {isExecuting ? <><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ animation: 'spin 1s linear infinite' }}><line x1="12" y1="2" x2="12" y2="6"></line><line x1="12" y1="18" x2="12" y2="22"></line><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line><line x1="2" y1="12" x2="6" y2="12"></line><line x1="18" y1="12" x2="22" y2="12"></line><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"></line><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"></line></svg> Running...</> : '▶ Run Code'}
                  </button>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '20px', flexDirection: 'column', paddingBottom: '20px', flex: 1, minHeight: 0, overflowY: 'auto' }}>
                {/* Code Editor Pane */}
                <div className="code-pane" style={{ display: 'flex', flexDirection: 'column', minHeight: '360px' }}>
                  <div className="pane-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div className="mac-controls">
                        <span className="mac-dot close"></span>
                        <span className="mac-dot minimize"></span>
                        <span className="mac-dot maximize"></span>
                      </div>
                      <span className="pane-title">Source Code</span>
                    </div>
                    <div className="viz-lang-tabs">
                      <select className="viz-lang-tab" value={execLang} onChange={(e) => handleLanguageChange(e.target.value)}>
                        {['Python', 'JavaScript', 'TypeScript', 'Go', 'Rust', 'Java'].map(l => (
                          <option key={l} value={l}>{l}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <textarea className="code-editor-area" value={editorCode} onChange={e => setEditorCode(e.target.value)}
                    placeholder={`Write your ${execLang} code here...`} spellCheck="false" style={{ minHeight: '300px', padding: '20px' }} />
                </div>

                {/* Interactive Terminal Pane */}
                <div className="code-pane" style={{ display: 'flex', flexDirection: 'column', background: 'var(--bg-secondary)', minHeight: '420px' }}>
                  <div className="pane-header" style={{ background: 'var(--bg-tertiary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div className="mac-controls">
                        <span className="mac-dot close"></span>
                        <span className="mac-dot minimize"></span>
                        <span className="mac-dot maximize"></span>
                      </div>
                      <span className="pane-title" style={{ color: isError ? 'var(--error)' : 'var(--text-secondary)' }}>
                        {isExecuting ? '⚡ Running...' : 'Execution Terminal'}
                      </span>
                      {isExecuting && (
                        <span style={{ fontSize: '0.72rem', background: '#3b82f622', color: '#3b82f6', border: '1px solid #3b82f655', borderRadius: '4px', padding: '2px 8px', fontWeight: 600 }}>⏳ Executing via Judge0 API...</span>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      {isError && output && (
                        <button
                          onClick={() => { setActiveTab('debugger'); setDebugCode(editorCode); setErrorMessage(output); }}
                          style={{ background: 'var(--error-banner-bg)', color: 'var(--error)', border: '1px solid var(--error-banner-border)', borderRadius: '4px', padding: '4px 10px', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                        >
                          🐞 Debug this Error
                        </button>
                      )}
                      {terminalLines.length > 0 && (
                        <button
                          onClick={() => copyToClipboard(terminalLines.map(l => l.text).join(''))}
                          style={{ background: 'transparent', color: '#64748b', border: '1px solid var(--border-color)', borderRadius: '4px', padding: '4px 10px', fontSize: '0.75rem', cursor: 'pointer' }}
                        >
                          📋 Copy
                        </button>
                      )}
                      {terminalLines.length > 0 && !isExecuting && (
                        <button
                          onClick={() => { setTerminalLines([]); setIsError(false); setOutput(''); }}
                          style={{ background: 'transparent', color: '#64748b', border: '1px solid var(--border-color)', borderRadius: '4px', padding: '4px 10px', fontSize: '0.75rem', cursor: 'pointer' }}
                        >
                          🗑 Clear
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Terminal Output Area */}
                  <div
                    style={{
                      overflowY: 'auto', fontFamily: '"Fira Code", monospace',
                      fontSize: '0.88rem', padding: '14px 18px', lineHeight: 1.6,
                      background: 'var(--bg-secondary)', display: 'flex', flexDirection: 'column',
                      minHeight: '160px', maxHeight: '240px'
                    }}
                  >
                    {terminalLines.length === 0 && !isExecuting ? (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', opacity: 0.8, textAlign: 'center' }}>
                        <img src={undrawExecute} alt="Execute Code" style={{ width: '100px', marginBottom: '14px', filter: 'drop-shadow(0 10px 15px rgba(27, 111, 235, 0.1))', animation: 'float 6s ease-in-out infinite' }} />
                        <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', fontWeight: 600 }}>Interactive Terminal</span>
                        <span style={{ color: '#94a3b8', fontSize: '0.8rem', marginTop: '4px' }}>Click Run Code — live output + interactive input supported</span>
                      </div>
                    ) : (
                      <pre style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                        {terminalLines.map((line, i) => (
                          <span
                            key={i}
                            style={{
                              color: line.type === 'stderr'
                                ? 'var(--error, #ef4444)'
                                : line.type === 'input'
                                  ? 'var(--accent-primary, #3b82f6)'
                                  : line.type === 'system'
                                    ? '#94a3b8'
                                    : 'inherit'
                            }}
                          >{line.text}</span>
                        ))}
                        {isExecuting && !waitingForInput && (
                          <span style={{ animation: 'pulse 1s infinite', color: 'var(--text-secondary)' }}>▌</span>
                        )}
                      </pre>
                    )}
                    <div ref={terminalEndRef} />
                  </div>

                  {/* Standard Input area for REST execution */}
                  <div style={{
                    display: 'flex', flexDirection: 'column', gap: '8px',
                    padding: '16px 18px', borderTop: '1px solid var(--border-color)',
                    background: 'var(--bg-tertiary)'
                  }}>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontFamily: '"Plus Jakarta Sans", sans-serif', fontWeight: 600, letterSpacing: '0.5px' }}>
                      STANDARD INPUT (STDIN)
                    </span>
                    <textarea
                      value={editorInput}
                      onChange={e => setEditorInput(e.target.value)}
                      placeholder="Type any optional inputs here before running..."
                      style={{
                        background: 'var(--bg-primary)',
                        border: '1px solid var(--border-color)',
                        outline: 'none',
                        fontFamily: '"Fira Code", monospace',
                        fontSize: '0.85rem',
                        padding: '12px',
                        color: 'var(--text-primary)',
                        borderRadius: '6px',
                        resize: 'vertical',
                        minHeight: '80px',
                        lineHeight: 1.5,
                        boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.02)'
                      }}
                      onFocus={(e) => { e.target.style.borderColor = 'var(--accent-primary)'; e.target.style.boxShadow = '0 0 0 2px rgba(27, 111, 235, 0.2)'; }}
                      onBlur={(e) => { e.target.style.borderColor = 'var(--border-color)'; e.target.style.boxShadow = 'inset 0 2px 4px rgba(0,0,0,0.02)'; }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ═══ VISUALIZER TAB ══════════════════════════════════════════════ */}
          {activeTab === 'visualizer' && (
            <div className="fade-in viz-container-premium" style={{ display: 'flex', flexDirection: 'column', height: '100%', flex: 1, padding: '20px 32px' }}>
              {/* Header row */}
              <div className="tool-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <h1 className="tool-title" style={{ fontSize: '1.6rem', letterSpacing: '-0.5px', margin: 0 }}>Algorithm Visualizer</h1>
                  <p className="tool-desc" style={{ fontSize: '0.85rem', opacity: 0.8, marginTop: '4px' }}>
                    {execLang === 'Python'
                      ? <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--success)', display: 'inline-block' }}></span>Real Python execution, frame-by-frame via Pyodide</span>
                      : <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><span style={{ width: 8, height: 8, borderRadius: '50%', background: '#f59e0b', display: 'inline-block' }}></span>LLM-simulated trace — switch to Python for live execution</span>}
                  </p>
                </div>
                <div className="tool-actions">
                  {/* Toggle Editor button */}
                  {visualizerUrl && !isVisualizing && (
                    <button className="btn-outline" onClick={() => setShowVizEditor(!showVizEditor)}>
                      {showVizEditor ? 'Hide Editor' : 'Edit Code'}
                    </button>
                  )}
                  {/* Language selector for visualizer */}
                  <div className="viz-lang-tabs">
                    <select className="viz-lang-tab" value={execLang} onChange={(e) => handleLanguageChange(e.target.value)}>
                      {['Python', 'JavaScript', 'TypeScript', 'Java', 'C', 'C++'].map(l => (
                        <option key={l} value={l}>{l}</option>
                      ))}
                    </select>
                  </div>
                  <button className="btn-primary" onClick={handleVisualize} disabled={isVisualizing}>
                    {isVisualizing ? (
                      <>
                        <span style={{ animation: 'spin 1s linear infinite', display: 'inline-block' }}>⚙️</span>
                        Running...
                      </>
                    ) : (
                      <>
                        <span>▶</span> Generate Trace
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Main split: code left | visualizer right */}
              <div style={{ display: 'flex', gap: '24px', flex: 1, minHeight: 0, paddingBottom: '15px' }}>

                {/* ── Left: Code + Controls ── */}
                <div className="viz-glass-pane" style={{
                  flex: '0 0 420px',
                  display: showVizEditor ? 'flex' : 'none',
                  flexDirection: 'column',
                  transition: 'all 0.3s ease',
                  minHeight: 0,
                  overflow: 'hidden'
                }}>
                  <div className="viz-pane-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div className="mac-controls">
                        <span className="mac-dot close"></span>
                        <span className="mac-dot minimize"></span>
                        <span className="mac-dot maximize"></span>
                      </div>
                      <span className="viz-pane-title">Source Code</span>
                    </div>
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                      <button onClick={() => setVisualizerCode('')} style={{ background: 'transparent', color: 'var(--text-secondary)', border: '1px solid var(--border-color)', borderRadius: '4px', padding: '2px 8px', fontSize: '0.7rem', cursor: 'pointer', transition: 'all 0.2s' }}>Clear</button>
                      <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-primary)', background: 'var(--bg-primary)', border: '1px solid var(--border-color)', padding: '2px 8px', borderRadius: '12px' }}>{execLang}</span>
                    </div>
                  </div>
                  <textarea
                    className="code-editor-area"
                    value={visualizerCode}
                    onChange={e => setVisualizerCode(e.target.value)}
                    placeholder={`Paste ${execLang} algorithm here…`}
                    spellCheck="false"
                    style={{ flex: 1, padding: '24px', outline: 'none' }}
                  />
                  {/* Standard Input Section */}
                  <div className="viz-pane-header" style={{ borderTop: '1px solid var(--border-color)', borderBottom: 'none' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span className="viz-pane-title" style={{ fontSize: '0.8rem' }}>Input Prompts (optional)</span>
                    </div>
                  </div>
                  <textarea
                    className="code-editor-area"
                    value={visualizerInput}
                    onChange={e => setVisualizerInput(e.target.value)}
                    placeholder="Enter inputs to pre-feed input() calls (one per line)"
                    spellCheck="false"
                    style={{ flex: 0.3, minHeight: '80px', padding: '12px 24px', fontSize: '0.85rem', outline: 'none' }}
                  />
                </div>

                {/* ── Right: Python Tutor Iframe ── */}
                <div className="viz-glass-pane" style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  overflow: 'hidden',
                }}>
                  {vizError && (
                    <div style={{ padding: '12px 20px', color: 'var(--error-banner-text)', background: 'var(--error-banner-bg)', borderBottom: '1px solid var(--error-banner-border)', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
                      <span>⚠️</span>
                      <div><strong>Visualization Error</strong><br />{vizError}</div>
                    </div>
                  )}

                  <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
                    {isVisualizing ? (
                      <div className="viz-empty-state" style={{ height: '100%' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' }}>
                          <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: 'var(--bridge-icon-bg)', border: '2px solid var(--accent-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', animation: 'pulse 1.5s ease-in-out infinite' }}>
                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--accent-primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12" /></svg>
                          </div>
                          <div style={{ textAlign: 'center' }}>
                            <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)', marginBottom: '4px' }}>Building Execution Trace</div>
                            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Connecting to engine &amp; parsing code structure…</div>
                          </div>
                          <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                            {[0, 1, 2].map(i => (
                              <span key={i} style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--accent-primary)', opacity: 0.3, animation: `pulse 1.2s ease-in-out ${i * 0.2}s infinite` }} />
                            ))}
                          </div>
                        </div>
                      </div>
                    ) : visualizerUrl ? (
                      <>
                        {/* Status bar */}
                        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '38px', padding: '0 16px', background: 'var(--glass-header)', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', zIndex: 10, backdropFilter: 'blur(8px)', flexShrink: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <div className="mac-controls">
                              <span className="mac-dot close"></span>
                              <span className="mac-dot minimize"></span>
                              <span className="mac-dot maximize"></span>
                            </div>
                            <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', fontWeight: 600, color: 'var(--success)' }}>
                              <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: 'var(--success)', display: 'inline-block', boxShadow: '0 0 6px var(--success)' }}></span>
                              Live Trace Active
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            {!showVizEditor && (
                              <button onClick={() => setShowVizEditor(true)} style={{ background: 'var(--accent-primary)', color: 'white', border: 'none', borderRadius: '5px', padding: '3px 10px', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer' }}>
                                ← Edit Code
                              </button>
                            )}
                            <span style={{ fontSize: '0.72rem', fontFamily: 'monospace', color: 'var(--text-secondary)', background: 'var(--bg-tertiary)', padding: '2px 8px', borderRadius: '10px', border: '1px solid var(--border-color)' }}>via pythontutor.com</span>
                          </div>
                        </div>
                        {/* Iframe */}
                        <div style={{ position: 'absolute', top: '38px', left: 0, right: 0, bottom: 0, overflow: 'hidden' }}>
                          <iframe
                            src={visualizerUrl}
                            style={{
                              width: '100%',
                              height: '100%',
                              border: 'none',
                              filter: 'var(--visualizer-filter)',
                              transition: 'filter 0.3s'
                            }}
                            title="Python Tutor Visualizer"
                            sandbox="allow-scripts allow-same-origin"
                          />
                        </div>
                      </>
                    ) : (
                      <div className="viz-empty-state" style={{ height: '100%' }}>
                        <img src={undrawViz} alt="Algorithm Visualizer" style={{ width: '180px', marginBottom: '20px', filter: 'drop-shadow(0 10px 15px rgba(27, 111, 235, 0.12))', animation: 'float 6s ease-in-out infinite' }} />
                        <div style={{ textAlign: 'center' }}>
                          <h3 className="viz-empty-title" style={{ marginBottom: '8px' }}>Step-by-Step Execution</h3>
                          <p className="viz-empty-desc">Paste your code in the editor and click <strong style={{ color: 'var(--accent-primary)' }}>Generate Trace</strong> to see every variable, frame, and pointer change visualized live.</p>
                          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', marginTop: '20px', flexWrap: 'wrap' }}>
                            {['🐍 Python', '☕ Java', '🌐 JavaScript', 'C / C++'].map(l => (
                              <span key={l} style={{ padding: '4px 12px', borderRadius: '20px', border: '1px solid var(--border-color)', fontSize: '0.78rem', color: 'var(--text-secondary)', background: 'var(--bg-secondary)' }}>{l}</span>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ═══ DEBUGGER TAB ════════════════════════════════════════════════ */}
          {activeTab === 'debugger' && (
            <div className="fade-in viz-container-premium" style={{ display: 'flex', flexDirection: 'column', height: '100%', flex: 1, padding: '30px 40px' }}>
              {/* Header row */}
              <div className="tool-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', position: 'relative', zIndex: 1 }}>
                <div>
                  <h1 className="tool-title" style={{ fontSize: '1.8rem', letterSpacing: '-0.5px' }}>AI Debugger</h1>
                  <p className="tool-desc" style={{ fontSize: '0.95rem', opacity: 0.8 }}>Instantly diagnose and fix errors with AI-powered root-cause analysis.</p>
                </div>
                <div className="tool-actions">
                  <button className="btn-primary" onClick={handleDebug} disabled={isDebugging}>
                    {isDebugging ? (
                      <>
                        <span style={{ animation: 'spin 1s linear infinite', display: 'inline-block' }}>⚙️</span>
                        Analyzing...
                      </>
                    ) : (
                      <>
                        <span>▶</span> Diagnose & Fix
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Main split: Input Left | Explanation Right */}
              <div style={{ display: 'flex', gap: '24px', flex: 1, minHeight: 0, paddingBottom: '15px' }}>

                {/* ── Left: Source + Error Input ── */}
                <div className="viz-glass-pane" style={{
                  flex: '0 0 450px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '16px',
                  padding: '16px'
                }}>
                  {/* Source Code Box */}
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: 'var(--bg-primary)', borderRadius: '12px', border: '1px solid var(--border-color)', overflow: 'hidden' }}>
                    <div className="viz-pane-header" style={{ padding: '12px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div className="mac-controls">
                          <span className="mac-dot close"></span>
                          <span className="mac-dot minimize"></span>
                          <span className="mac-dot maximize"></span>
                        </div>
                        <span className="viz-pane-title">Source Code</span>
                      </div>
                    </div>
                    <textarea
                      className="code-editor-area"
                      value={debugCode}
                      onChange={e => setDebugCode(e.target.value)}
                      placeholder="Paste the failing code block here..."
                      spellCheck="false"
                      style={{
                        flex: 1,
                        padding: '16px',
                        background: 'var(--bg-secondary)',
                        color: 'var(--code-text)',
                        fontFamily: '"Fira Code", "Courier New", monospace',
                        fontSize: '13px',
                        lineHeight: '1.6',
                        border: 'none',
                        resize: 'none'
                      }}
                    />
                  </div>

                  {/* Error Message Box */}
                  <div style={{ height: '35%', display: 'flex', flexDirection: 'column', background: 'var(--bg-primary)', borderRadius: '12px', border: '1px solid var(--error-banner-border)', overflow: 'hidden' }}>
                    <div className="viz-pane-header" style={{ padding: '12px 16px', background: 'var(--error-banner-bg)', borderBottom: '1px solid var(--error-banner-border)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div className="mac-controls">
                          <span className="mac-dot close"></span>
                          <span className="mac-dot minimize"></span>
                          <span className="mac-dot maximize"></span>
                        </div>
                        <span className="viz-pane-title" style={{ color: '#f87171' }}>Error Stack / Output</span>
                      </div>
                    </div>
                    <textarea
                      className="code-editor-area"
                      value={errorMessage}
                      onChange={e => setErrorMessage(e.target.value)}
                      placeholder="Paste the traceback or error message..."
                      spellCheck="false"
                      style={{
                        flex: 1,
                        padding: '16px',
                        background: 'var(--error-banner-bg)',
                        color: 'var(--error-banner-text)',
                        fontFamily: '"Fira Code", "Courier New", monospace',
                        fontSize: '13px',
                        lineHeight: '1.6',
                        border: 'none',
                        resize: 'none'
                      }}
                    />
                  </div>
                </div>

                {/* ── Right: AI Explanation ── */}
                <div className="viz-glass-pane" style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column'
                }}>
                  <div className="viz-pane-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div className="mac-controls">
                        <span className="mac-dot close"></span>
                        <span className="mac-dot minimize"></span>
                        <span className="mac-dot maximize"></span>
                      </div>
                      <span className="viz-pane-title">Resolution</span>
                    </div>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, background: 'linear-gradient(135deg, var(--accent-primary) 0%, var(--accent-secondary) 100%)', color: 'white', padding: '4px 12px', borderRadius: '12px', boxShadow: '0 2px 8px var(--gradient-blue)' }}>✨ AI Insights</span>
                  </div>

                  <div style={{ flex: 1, overflowY: 'auto', padding: '24px' }}>
                    {isDebugging ? (
                      <div className="viz-empty-state" style={{ height: '100%' }}>
                        <div className="viz-loading-spinner" style={{ fontSize: '2.5rem' }}>🧠</div>
                        <div className="viz-loading-text" style={{ fontSize: '1.1rem' }}>Diagnosing Problem...</div>
                        <div style={{ fontSize: '0.85rem', color: '#64748b' }}>Analyzing stack trace and logic flow</div>
                      </div>
                    ) : debugExplanation ? (
                      <div className="markdown-body" style={{ fontSize: '0.95rem', lineHeight: '1.7', color: 'var(--text-primary)' }}>
                        <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw]}>{debugExplanation}</ReactMarkdown>
                      </div>
                    ) : (
                      <div className="viz-empty-state" style={{ height: '100%' }}>
                        <img src={undrawDebug} alt="AI Debugger" style={{ width: '200px', marginBottom: '16px', filter: 'drop-shadow(0 10px 15px rgba(27, 111, 235, 0.1))', animation: 'float 6s ease-in-out infinite' }} />
                        <div>
                          <h3 className="viz-empty-title">Ready to Debug</h3>
                          <p className="viz-empty-desc">Provide your <strong>source code</strong> and the <strong>error message</strong>, then click Debug & Explain.</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* ═══ SETTINGS TAB ═════════════════════════════════════════════════ */}
          {activeTab === 'settings' && (
            <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', height: '100%', flex: 1, minHeight: 0 }}>
              <div className="tool-header" style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '16px', marginBottom: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <h1 className="tool-title">Account & Preferences</h1>
                    <p className="tool-desc">Manage your workspace settings and review your activity history.</p>
                  </div>
                </div>

                {/* Settings Sub-Navigation */}
                <div style={{ display: 'flex', gap: '12px', marginTop: '20px' }}>
                  <button
                    onClick={() => setSettingsTab('configurations')}
                    style={{
                      padding: '8px 16px', borderRadius: '6px', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer', transition: 'all 0.2s',
                      background: settingsTab === 'configurations' ? 'var(--bg-tertiary)' : 'transparent',
                      color: settingsTab === 'configurations' ? 'var(--text-primary)' : 'var(--text-secondary)',
                      border: settingsTab === 'configurations' ? '1px solid var(--border-color)' : '1px solid transparent'
                    }}
                  >
                    Configurations
                  </button>
                  <button
                    onClick={() => setSettingsTab('history')}
                    style={{
                      padding: '8px 16px', borderRadius: '6px', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer', transition: 'all 0.2s',
                      background: settingsTab === 'history' ? 'var(--bg-tertiary)' : 'transparent',
                      color: settingsTab === 'history' ? 'var(--text-primary)' : 'var(--text-secondary)',
                      border: settingsTab === 'history' ? '1px solid var(--border-color)' : '1px solid transparent'
                    }}
                  >
                    History
                  </button>
                </div>
              </div>

              {/* Configurations View */}
              {settingsTab === 'configurations' && (
                <div className="fade-in" style={{ flex: 1, overflowY: 'auto', background: 'var(--bg-secondary)', borderRadius: '8px', border: '1px solid var(--border-color)', padding: '24px' }}>
                  <h3 style={{ margin: '0 0 20px 0', fontSize: '1.1rem', color: 'var(--text-primary)' }}>Appearance & Behavior</h3>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px', background: 'var(--bg-primary)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                    <div>
                      <h4 style={{ margin: '0 0 4px 0', fontSize: '0.95rem', color: 'var(--text-primary)' }}>Theme Preference</h4>
                      <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Switch between Light and Dark mode for the interface.</p>
                    </div>
                    <div className="theme-toggle-wrapper">
                      <button
                        className={`theme-toggle-btn ${theme === 'dark' ? 'active' : ''}`}
                        onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                        title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
                      >
                        {theme === 'dark' ? (
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="5" />
                            <line x1="12" y1="1" x2="12" y2="3" />
                            <line x1="12" y1="21" x2="12" y2="23" />
                            <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                            <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                            <line x1="1" y1="12" x2="3" y2="12" />
                            <line x1="21" y1="12" x2="23" y2="12" />
                            <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                            <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
                          </svg>
                        ) : (
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                          </svg>
                        )}
                        <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* History View */}
              {settingsTab === 'history' && (
                <div className="fade-in" style={{ flex: 1, overflowY: 'auto', background: 'var(--bg-secondary)', borderRadius: '8px', border: '1px solid var(--border-color)', padding: '20px' }}>
                  {!user ? (
                    <div className="viz-empty-state" style={{ height: '100%', border: 'none' }}>
                      <h3 style={{ color: 'var(--text-primary)' }}>Sign in Required</h3>
                      <p style={{ color: 'var(--text-secondary)', marginBottom: '20px' }}>Please log in with Google to save and view your history.</p>
                      <button className="btn-solid-blue" onClick={() => setCurrentView('landing')}>Sign In</button>
                    </div>
                  ) : isLoadingHistory ? (
                    <p>Loading your activity...</p>
                  ) : history.length === 0 ? (
                    <div className="viz-empty-state" style={{ padding: '60px 20px', border: 'none' }}>
                      <img src={undrawHistory} alt="No Activity Yet" style={{ width: '220px', marginBottom: '20px', filter: 'drop-shadow(0 10px 15px rgba(27, 111, 235, 0.1))', animation: 'float 6s ease-in-out infinite' }} />
                      <h3>No Activity Yet</h3>
                      <p>Run some code or perform a search to see it appear here.</p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                      {history.map((record, i) => (
                        <div key={i} style={{ background: 'var(--bg-primary)', padding: '16px', borderRadius: '8px', border: '1px solid var(--border-color)', boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', alignItems: 'center' }}>
                            <span style={{ fontWeight: 600, textTransform: 'uppercase', fontSize: '0.8rem', color: 'var(--accent-primary)' }}>{record.action_type}</span>
                            <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{new Date(record.timestamp).toLocaleString()}</span>
                          </div>
                          <div style={{ fontSize: '0.85rem', fontFamily: '"Fira Code", monospace', background: 'var(--bg-tertiary)', padding: '10px', borderRadius: '4px', color: '#475569', maxHeight: '150px', overflowY: 'auto' }}>
                            <pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
                              {record.action_type === 'search' ? record.action_details.query : record.action_details.code}
                            </pre>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

        </section>
      </main>

      <footer className="status-bar">
        <span>BRANCH: MAIN&nbsp;&nbsp;&nbsp;UTF-8&nbsp;&nbsp;&nbsp;{execLang.toUpperCase()}</span>
        <span>LN 12, COL 45 &nbsp;&nbsp;&nbsp;<span style={{ color: 'var(--success)' }}>● CONNECTED</span></span>
      </footer>
    </div >
  );
}

export default App;
