# CodeGenius AI
**An intelligent algorithmic playground featuring execution sandboxing, AI-powered logic translation, interactive visualization, and deep code search.**

---

## 🚀 Overview

CodeGenius AI is a comprehensive development environment that empowers developers to write, debug, translate, and trace computer algorithms across a multitude of languages. The platform combines a beautifully crafted interface with powerful backend execution technologies to seamlessly execute and understand code.

### Core Architecture
- **Frontend Engine**: React + Vite (Seamless interactive SPA with premium design)
- **Backend API**: Python FastAPI (High-performance asynchronous routing)
- **Database**: SQLite (Local, lightweight persistent history and user tracking)
- **Code Execution**: Isolated backend containerization (Python, Java, C, C++, Go, Rust, JavaScript)
- **Visualization**: Pyodide + Client-side type stripping (Zero-latency structural tracing)

---

## 🌟 Key Features

### 1. Multi-Language Code Execution Engine
Write and execute code in an isolated sandbox environment. 
- **Supported Languages**: Python, JavaScript, TypeScript, Go, Rust, Java, C, C++
- **Smart Context**: Instantly switch between languages while the UI automatically provisions syntax-perfect, language-specific boilerplate templates if your editor is empty.

### 2. AI Code Converter & Logic Bridge
Instantly translate complex proprietary logic between different programming languages.
- **Fidelity Control**: Choose between *Syntax*, *Structural*, or *Idiomatic* translations.
- **Context-Aware**: Uses AI to understand the core logic rather than just string-replacing keywords, resulting in naturally written target code.

### 3. Algorithm Visualizer (Live Trace)
Understand what your code is actually doing under the hood. 
- **Frame-by-Frame Execution**: Watch variables mutate and call stacks evolve dynamically as your script runs line-by-line.
- **TypeScript Transpilation**: Natively drop TypeScript code into the engine; the frontend automatically strips typing via Sucrase and executes structural javascript logic through the tracer.

### 4. Intelligent Teleport Debugger
Never copy-paste an error log again.
- **Instant Triage**: When an execution fails in the engine, click `🐞 Debug this Error` directly within your stack trace.
- **Seamless Bridging**: The engine instantly teleports your source code and error outputs into an AI Debugger, providing a smart, readable Markdown breakdown of the root cause and the optimal fix.

### 5. Semantic Search & Conversation
- Chat with a context-aware LLM that understands the snippets you've written in your active panes and tracks your query history.

---

## 🛠️ Installation & Setup

### Prerequisites
- **Node.js** v18+ (for frontend)
- **Python** 3.10+ (for backend)

### 1. Backend Setup
Navigate into the backend directory and set up a virtual environment:
```bash
cd backend
python -m venv venv
source venv/Scripts/activate  # On Windows
pip install -r requirements.txt
```

Launch the FastAPI Server:
```bash
python -m uvicorn main:app --reload --port 8000
```

### 2. Frontend Setup
Navigate into the frontend directory:
```bash
cd frontend
npm install
```

Launch the Vite Development Server:
```bash
npm run dev
```

### 3. Authentication (Optional)
To enable History tracking across sessions, you must provide a valid Google Client ID to the `<GoogleOAuthProvider>` inside the frontend implementation. Unauthenticated users can still access the entire execution and translation toolset.

---

## 🎨 UI/UX Philosophy
The interface was meticulously designed to evoke a "premium" feel. 
- Custom **Glassmorphism** panes ensure visual hierarchy.
- **Zero-Layout-Shift** tabs ensure context isn't lost when moving between Converter, Editor, and Visualizer views.
- **Micro-interactions** like SVG loading spinners and integrated copy-to-clipboard functionality reduce user friction.

---
*Built as a final year capstone project for the next generation of algorithmic exploration.*
