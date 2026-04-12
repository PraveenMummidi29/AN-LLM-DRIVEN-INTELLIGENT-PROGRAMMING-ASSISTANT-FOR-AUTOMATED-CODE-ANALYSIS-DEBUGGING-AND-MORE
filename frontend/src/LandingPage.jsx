import React, { useState } from 'react';
import { GoogleLogin } from '@react-oauth/google';
import './LandingPage.css';
import undrawCode from './assets/undraw_code.svg';
import undrawThinking from './assets/undraw_code-thinking_0vf2.svg';
import undrawTyping from './assets/undraw_typing-code_6t2b.svg';
import undrawBugs from './assets/undraw_fixing-bugs_1ytu.svg';
import undrawPair from './assets/undraw_pair-programming_9jyg.svg';
import undrawProductivity from './assets/undraw_dev-productivity_5wps.svg';
import logo from './assets/logo.png';

const LandingPage = ({ onGetStarted, onLoginSuccess, theme, onToggleTheme }) => {
    const [showAuthModal, setShowAuthModal] = useState(false);
    const [authMode, setAuthMode] = useState('register');
    const [email, setEmail] = useState('');
    const [name, setName] = useState('');
    const [password, setPassword] = useState('');
    const [authError, setAuthError] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const handleAuthSubmit = async (e) => {
        e.preventDefault();
        setAuthError('');
        setIsLoading(true);
        try {
            const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api';
            const endpoint = authMode === 'login' ? '/auth/login' : '/auth/register';
            const body = authMode === 'login' ? { email, password } : { email, name, password };

            const res = await fetch(`${API_URL}${endpoint}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            const data = await res.json();

            if (!res.ok || data.error) {
                setAuthError(data.detail || data.error || 'Authentication failed');
            } else if (data.status === 'success') {
                localStorage.setItem('access_token', data.token);
                onLoginSuccess(data.user);
            }
        } catch (err) {
            setAuthError('Network error. Please try again.');
        } finally {
            setIsLoading(false);
        }
    };

    const handleGoogleSuccess = async (credentialResponse) => {
        try {
            const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api';
            const res = await fetch(`${API_URL}/auth/google`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token: credentialResponse.credential }),
            });
            const data = await res.json();
            if (data.status === 'success') onLoginSuccess(data.user);
        } catch (err) {
            console.error('Auth error', err);
        }
    };

    return (
        <div className="landing-layout">
            {showAuthModal && (
                <div className="auth-modal-overlay">
                    <div className="auth-modal-content">
                        <button onClick={() => setShowAuthModal(false)} style={{ position: 'absolute', top: '16px', right: '16px', background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '1.2rem' }}>✕</button>

                        <h2 style={{ fontSize: '1.5rem', marginBottom: '24px', color: 'var(--text-primary)', textAlign: 'center' }}>
                            {authMode === 'login' ? 'Welcome Back' : 'Create an Account'}
                        </h2>

                        <div style={{ display: 'flex', gap: '8px', marginBottom: '24px', background: 'var(--bg-secondary)', padding: '4px', borderRadius: '8px' }}>
                            <button onClick={() => { setAuthMode('login'); setAuthError(''); }} style={{ flex: 1, padding: '8px', borderRadius: '6px', border: 'none', background: authMode === 'login' ? 'var(--bg-primary)' : 'transparent', color: authMode === 'login' ? 'var(--text-primary)' : 'var(--text-secondary)', fontWeight: 600, cursor: 'pointer', boxShadow: authMode === 'login' ? '0 2px 4px rgba(0,0,0,0.05)' : 'none', transition: 'all 0.2s' }}>Log In</button>
                            <button onClick={() => { setAuthMode('register'); setAuthError(''); }} style={{ flex: 1, padding: '8px', borderRadius: '6px', border: 'none', background: authMode === 'register' ? 'var(--bg-primary)' : 'transparent', color: authMode === 'register' ? 'var(--text-primary)' : 'var(--text-secondary)', fontWeight: 600, cursor: 'pointer', boxShadow: authMode === 'register' ? '0 2px 4px rgba(0,0,0,0.05)' : 'none', transition: 'all 0.2s' }}>Sign Up</button>
                        </div>

                        {authError && <div className="fade-in" style={{ background: 'var(--error-banner-bg)', color: 'var(--error)', padding: '10px 14px', border: '1px solid var(--error-banner-border)', borderRadius: '6px', marginBottom: '16px', fontSize: '0.85rem' }}>{authError}</div>}

                        <form onSubmit={handleAuthSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                            {authMode === 'register' && (
                                <input type="text" placeholder="Full Name" value={name} onChange={e => setName(e.target.value)} required style={{ padding: '12px 16px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', outline: 'none', fontSize: '0.95rem', fontFamily: 'inherit' }} />
                            )}
                            <input type="email" placeholder="Email Address" value={email} onChange={e => setEmail(e.target.value)} required style={{ padding: '12px 16px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', outline: 'none', fontSize: '0.95rem', fontFamily: 'inherit' }} />
                            <input type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} required style={{ padding: '12px 16px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', outline: 'none', fontSize: '0.95rem', fontFamily: 'inherit' }} />

                            <button type="submit" disabled={isLoading} className="btn-solid-blue" style={{ width: '100%', padding: '12px', marginTop: '8px', display: 'flex', justifyContent: 'center' }}>
                                {isLoading ? 'Please wait...' : (authMode === 'login' ? 'Log In' : 'Create Account')}
                            </button>
                        </form>

                        <div style={{ display: 'flex', alignItems: 'center', margin: '24px 0', color: 'var(--text-secondary)' }}>
                            <div style={{ flex: 1, height: '1px', background: 'var(--border-color)' }}></div>
                            <span style={{ margin: '0 12px', fontSize: '0.8rem', fontWeight: 600, letterSpacing: '0.5px' }}>OR</span>
                            <div style={{ flex: 1, height: '1px', background: 'var(--border-color)' }}></div>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'center' }}>
                            <GoogleLogin onSuccess={handleGoogleSuccess} onError={() => setAuthError('Google login failed')} shape="pill" theme={theme === 'dark' ? 'filled_black' : 'outline'} type="standard" text="continue_with" />
                        </div>

                        <div style={{ marginTop: '24px', textAlign: 'center' }}>
                            <button type="button" onClick={onGetStarted} style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', fontSize: '0.85rem', cursor: 'pointer', textDecoration: 'underline' }}>
                                Skip and continue as Guest
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {/* Top Navigation */}
            <nav className="navbar">
                <div className="nav-logo" style={{ color: 'var(--lp-blue)', display: 'flex', alignItems: 'center' }}>
                    <img src={logo} alt="CodePilot" style={{ height: '56px', borderRadius: '8px', mixBlendMode: 'multiply' }} />
                </div>

                <div className="nav-right">
                    <button
                        onClick={onToggleTheme}
                        title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                        className="theme-toggle-btn"
                    >
                        {theme === 'dark' ? (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <circle cx="12" cy="12" r="5" />
                                <line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" />
                                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                                <line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" />
                                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
                            </svg>
                        ) : (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                            </svg>
                        )}
                    </button>
                    <button className="btn-solid-blue" onClick={() => setShowAuthModal(true)}>
                        Log In / Sign Up
                    </button>
                </div>
            </nav>

            {/* Hero Section */}
            <main className="hero-container">
                <div className="hero-content">
                    <div className="hero-badge">✦ AI-Powered Developer Toolkit</div>
                    <h1 className="hero-headline">
                        <span className="hero-headline-gradient">CodePilot</span> brings all<br />your code, tests &<br />tools together
                    </h1>
                    <p className="hero-subtext">
                        Visualize, debug, translate, and search your codebase—all in one intelligent dashboard, without context-switching.
                    </p>
                    <div className="hero-cta-group">
                        <button className="btn-primary btn-large" onClick={() => setShowAuthModal(true)}>
                            Get Started for Free
                        </button>
                        <button className="btn-ghost" onClick={() => setShowAuthModal(true)}>
                            View Demo →
                        </button>
                    </div>
                </div>
                <div className="hero-illustration">
                    <img src={undrawCode} alt="CodePilot Illustration" className="undraw-hero-img" style={{ width: '100%', maxWidth: '580px', filter: 'drop-shadow(0 24px 40px rgba(27, 111, 235, 0.12))', animation: 'float 6s ease-in-out infinite' }} />
                </div>
            </main>

            {/* Features Split Section */}
            <section className="features-section">
                <div className="features-left">
                    <div className="section-label">What We Offer</div>
                    <h2 className="section-headline">Built for every kind of developer</h2>
                    <p className="section-description">
                        From beginners tracing through algorithms to senior engineers shipping production code — CodePilot scales with you.
                    </p>
                    <button className="btn-solid-blue" onClick={() => setShowAuthModal(true)}>
                        Get Started Free
                    </button>
                </div>

                <div className="features-right-grid">
                    <div className="feature-box">
                        <div className="feature-icon-wrapper">
                            <img src={undrawThinking} alt="Visual Execution" style={{ width: '80px' }} />
                        </div>
                        <h4>Visual Execution</h4>
                        <p>Step through your algorithms live with memory tracing powered by Python Tutor.</p>
                    </div>

                    <div className="feature-box">
                        <div className="feature-icon-wrapper">
                            <img src={undrawTyping} alt="Smart Translation" style={{ width: '80px' }} />
                        </div>
                        <h4>Smart Translation</h4>
                        <p>Convert logic faithfully between 20+ languages with AI-powered idiomatic rewriting.</p>
                    </div>

                    <div className="feature-box">
                        <div className="feature-icon-wrapper">
                            <img src={undrawBugs} alt="AI Debugger" style={{ width: '80px' }} />
                        </div>
                        <h4>AI Debugger</h4>
                        <p>Diagnose errors instantly and receive AI-generated resilient patches in seconds.</p>
                    </div>

                    <div className="feature-box">
                        <div className="feature-icon-wrapper">
                            <img src={undrawPair} alt="Semantic Search" style={{ width: '80px' }} />
                        </div>
                        <h4>Semantic Search</h4>
                        <p>Ask questions in plain English and get precise code answers from your codebase.</p>
                    </div>
                </div>
            </section>

            {/* Bottom Productivity Section */}
            <section className="productivity-section">
                <div className="productivity-content">
                    <div className="section-label">Why CodePilot</div>
                    <h2 className="section-headline">Boost your productivity<br />like never before</h2>
                    <p className="section-description">
                        Write, test, visualize, and understand your architecture in one dashboard — no tedious context-switching, ever again.
                    </p>
                    <button className="btn-solid-blue" onClick={() => setShowAuthModal(true)}>
                        Start Building →
                    </button>
                </div>
                <div className="productivity-illustration">
                    <img src={undrawProductivity} alt="Boost Productivity" style={{ width: '100%', maxWidth: '500px', animation: 'float 6s ease-in-out infinite', filter: 'drop-shadow(0 24px 40px rgba(27, 111, 235, 0.18))' }} />
                </div>
            </section>

        </div >
    );
};

export default LandingPage;
