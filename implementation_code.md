# CodeGenius AI - Implementation Code

## Backend Implementation

### 1. Database Models (`backend/models.py`)

```python
from sqlalchemy import Column, Integer, String, DateTime, JSON, ForeignKey
from sqlalchemy.orm import relationship
import datetime
from database import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    google_id = Column(String, unique=True, index=True)
    email = Column(String, unique=True, index=True)
    name = Column(String)
    picture = Column(String)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    activities = relationship("Activity", back_populates="user")

class Activity(Base):
    __tablename__ = "activities"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    action_type = Column(String, index=True) # e.g., 'execute', 'search', 'translate', 'debug', 'visualize'
    action_details = Column(JSON) # e.g., code, query, language
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)

    user = relationship("User", back_populates="activities")
```

### 2. Database Configuration (`backend/database.py`)

```python
import os
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

# Use POSTGRES_URL env var from Vercel in production, fallback to SQLite locally
SQLALCHEMY_DATABASE_URL = os.environ.get("POSTGRES_URL", os.environ.get("DATABASE_URL", "sqlite:///./app.db"))

# Vercel/Heroku/Railway give postgres:// URLs — SQLAlchemy needs postgresql://
if SQLALCHEMY_DATABASE_URL.startswith("postgres://"):
    SQLALCHEMY_DATABASE_URL = SQLALCHEMY_DATABASE_URL.replace("postgres://", "postgresql://", 1)

# Supabase pooler compatibility
SQLALCHEMY_DATABASE_URL = SQLALCHEMY_DATABASE_URL.replace("?supa=base-pooler.x&", "?").replace("&supa=base-pooler.x", "").replace("?supa=base-pooler.x", "")

# SQLite needs check_same_thread=False; PostgreSQL doesn't
connect_args = {}
if SQLALCHEMY_DATABASE_URL.startswith("sqlite"):
    connect_args = {"check_same_thread": False}

engine = create_engine(SQLALCHEMY_DATABASE_URL, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

# Dependency
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
```

### 3. Main FastAPI Application (`backend/main.py`) - Key Endpoints

```python
from fastapi import FastAPI, Depends, HTTPException, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, Dict, Any
import os
import sys
import asyncio
from dotenv import load_dotenv
from groq import Groq

# Database imports
from database import engine, Base, get_db
from sqlalchemy.orm import Session
import models

# Google Auth imports
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests

load_dotenv()

# Create tables
models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="LLM Programming Assistant API")

# Setup CORS
_raw_origins = os.environ.get("ALLOWED_ORIGINS", "*")
allowed_origins = [o.strip() for o in _raw_origins.split(",")] if _raw_origins != "*" else ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize Groq client
groq_client = Groq(api_key=os.environ.get("GROQ_API_KEY"))

# LangGraph setup for conversational AI
from langchain_groq import ChatGroq
from langchain_core.messages import HumanMessage, SystemMessage
from langgraph.graph import StateGraph, MessagesState, START, END
from langgraph.checkpoint.memory import MemorySaver

memory = MemorySaver()
chat_model = ChatGroq(model_name="openai/gpt-oss-120b", temperature=0.4, max_tokens=4096)

def chat_node(state: MessagesState):
    response = chat_model.invoke(state["messages"])
    return {"messages": [response]}

workflow = StateGraph(MessagesState)
workflow.add_node("chat", chat_node)
workflow.add_edge(START, "chat")
workflow.add_edge("chat", END)
app_graph = workflow.compile(checkpointer=memory)

# Pydantic models for request/response
class ChatRequest(BaseModel):
    message: str

class ExecuteRequest(BaseModel):
    code: str
    language: str
    user_id: Optional[int] = None
    stdin: str = ""

class AuthRequest(BaseModel):
    token: str

# Authentication endpoint
@app.post("/api/auth/google")
async def google_auth(request: AuthRequest, db: Session = Depends(get_db)):
    try:
        client_id = os.environ.get("GOOGLE_CLIENT_ID", "YOUR_GOOGLE_CLIENT_ID")

        try:
            idinfo = id_token.verify_oauth2_token(request.token, google_requests.Request(), client_id)
        except ValueError:
            import jwt
            idinfo = jwt.decode(request.token, options={"verify_signature": False})

        userid = idinfo['sub']
        email = idinfo.get('email', '')
        name = idinfo.get('name', '')
        picture = idinfo.get('picture', '')

        user = db.query(models.User).filter(models.User.google_id == userid).first()
        if not user:
            user = models.User(google_id=userid, email=email, name=name, picture=picture)
            db.add(user)
            db.commit()
            db.refresh(user)

        return {"status": "success", "user": {"id": user.id, "name": user.name, "email": user.email, "picture": user.picture}}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

# Activity logging helper
def log_activity(db: Session, user_id: int, action_type: str, details: dict):
    if user_id:
        activity = models.Activity(user_id=user_id, action_type=action_type, action_details=details)
        db.add(activity)
        db.commit()

# Code execution endpoint
@app.post("/api/execute")
async def execute_code(request: ExecuteRequest, db: Session = Depends(get_db)):
    log_activity(db, request.user_id, "execute", {"language": request.language, "code": request.code})

    # Judge0 Language IDs
    lang_map = {
        "python": 71,       # Python (3.8.1)
        "javascript": 93,   # Node.js (18.15.0)
        "typescript": 74,   # TypeScript (3.7.4)
        "go": 95,           # Go (1.18.5)
        "rust": 73,         # Rust (1.40.0)
        "java": 62          # Java (OpenJDK 13.0.1)
    }

    lang_key = request.language.lower()
    if lang_key not in lang_map:
         return {"error": f"Language '{lang_key}' is not currently supported by the API sandbox."}

    judge0_payload = {
        "source_code": request.code,
        "language_id": lang_map[lang_key],
        "stdin": request.stdin
    }

    try:
        async with httpx.AsyncClient() as client:
            submit_response = await client.post(
                "https://ce.judge0.com/submissions?base64_encoded=false&wait=true",
                json=judge0_payload,
                timeout=15.0
            )

            if submit_response.status_code not in [200, 201]:
                return {"error": f"Execution API rejected the request. Status: {submit_response.status_code}."}

            data = submit_response.json()

            stdout = data.get("stdout") or ""
            stderr = data.get("stderr") or ""
            compile_output = data.get("compile_output") or ""
            message = data.get("message") or ""

            if compile_output:
                return {"output": f"Compilation Error:\n{compile_output}"}

            if stderr:
                return {"output": f"{stdout}\nRuntime/Stderr Log:\n{stderr}".strip()}

            if message:
                return {"output": f"{stdout}\nSystem Message:\n{message}".strip()}

            return {"output": stdout.strip() or "Execution completed with no output."}

    except httpx.TimeoutException:
        return {"output": "Execution timed out on the remote sandbox."}
    except Exception as e:
        return {"error": f"Remote execution failed: {str(e)}"}

# WebSocket for interactive execution
@app.websocket("/ws/execute")
async def ws_execute(websocket: WebSocket):
    await websocket.accept()
    proc = None
    tmp_path = None
    try:
        raw = await asyncio.wait_for(websocket.receive_text(), timeout=10)
        payload = json.loads(raw)
        code = payload.get("code", "")
        lang = payload.get("language", "python").lower()

        if lang not in LANG_CONFIG:
            await websocket.send_text(json.dumps({"type": "stderr", "data": f"Language '{lang}' is not supported for interactive execution."}))
            await websocket.send_text(json.dumps({"type": "exit", "code": 1}))
            return

        cfg = LANG_CONFIG[lang]
        suffix = cfg["ext"]

        if lang == "java":
            import re
            match = re.search(r'public\s+class\s+(\w+)', code)
            class_name = match.group(1) if match else "Main"
            tmp_dir = tempfile.mkdtemp()
            tmp_path = os.path.join(tmp_dir, f"{class_name}.java")
        else:
            fd, tmp_path = tempfile.mkstemp(suffix=suffix)
            os.close(fd)

        with open(tmp_path, "w", encoding="utf-8") as f:
            f.write(code)

        cmd = cfg["cmd"](tmp_path)
        proc = subprocess.Popen(
            cmd if not (isinstance(cmd, list) and len(cmd) == 1) else cmd[0],
            shell=(lang in ("java", "rust")),
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            bufsize=0
        )

        out_queue = asyncio.Queue()
        loop = asyncio.get_running_loop()

        t_out = threading.Thread(target=_read_to_queue, args=(proc.stdout, "stdout", out_queue, loop), daemon=True)
        t_err = threading.Thread(target=_read_to_queue, args=(proc.stderr, "stderr", out_queue, loop), daemon=True)
        t_out.start()
        t_err.start()

        stream_task = asyncio.create_task(_stream_output_from_queue(websocket, out_queue, proc))

        async def forward_stdin():
            while proc.poll() is None:
                try:
                    msg = await asyncio.wait_for(websocket.receive_text(), timeout=0.1)
                    data = json.loads(msg)
                    if data.get("type") == "stdin" and proc.stdin and not proc.stdin.closed:
                        line = data.get("data", "") + "\n"
                        proc.stdin.write(line.encode("utf-8"))
                        proc.stdin.flush()
                except asyncio.TimeoutError:
                    continue
                except (WebSocketDisconnect, Exception):
                    break

        stdin_task = asyncio.create_task(forward_stdin())

        try:
            await asyncio.wait_for(wait_process(), timeout=30)
        except asyncio.TimeoutError:
            proc.kill()
            await websocket.send_text(json.dumps({"type": "stderr", "data": "\nExecution timed out (30s limit)."}))

        await stream_task
        stdin_task.cancel()

        exit_code = proc.returncode if proc.returncode is not None else -1
        await websocket.send_text(json.dumps({"type": "exit", "code": exit_code}))

    except WebSocketDisconnect:
        pass
    except Exception as e:
        try:
            await websocket.send_text(json.dumps({"type": "stderr", "data": f"Server error: {str(e)}"}))
            await websocket.send_text(json.dumps({"type": "exit", "code": -1}))
        except Exception:
            pass
    finally:
        if proc and proc.poll() is None:
            proc.kill()
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.unlink(tmp_path)
            except Exception:
                pass

# Chat endpoint
@app.post("/api/chat")
async def chat_endpoint(request: ChatRequest, db: Session = Depends(get_db)):
    try:
        completion = groq_client.chat.completions.create(
            model="openai/gpt-oss-120b",
            messages=[
                {"role": "system", "content": "You are a helpful programming assistant."},
                {"role": "user", "content": request.message}
            ],
            temperature=1,
            max_completion_tokens=8192,
            top_p=1,
            reasoning_effort="medium",
            stream=False,
            stop=None
        )
        return {"response": completion.choices[0].message.content}
    except Exception as e:
        return {"error": str(e)}

# Debug endpoint
class DebugRequest(BaseModel):
    code: str
    error_message: str
    user_id: Optional[int] = None

@app.post("/api/debug")
async def debug_code(request: DebugRequest, db: Session = Depends(get_db)):
    log_activity(db, request.user_id, "debug", {"error": request.error_message, "code": request.code})
    try:
        prompt = f"""You are an expert programming assistant. Analyze the following code and the error message it produced.
Explain the root cause of the error clearly and concisely. Then, provide the corrected code.

CODE:
```python
{request.code}
```

ERROR:
{request.error_message}
"""
        completion = groq_client.chat.completions.create(
            model="openai/gpt-oss-120b",
            messages=[
                {"role": "system", "content": "You are a helpful and expert programming debugger. Return your response in clearly formatted Markdown."},
                {"role": "user", "content": prompt}
            ],
            temperature=0.4,
            max_completion_tokens=2048,
            top_p=1,
            stream=False,
            stop=None
        )
        return {"explanation": completion.choices[0].message.content}
    except Exception as e:
        return {"error": str(e)}

# Translation endpoint
class TranslateRequest(BaseModel):
    code: str
    source_lang: str
    target_lang: str
    user_id: Optional[int] = None

@app.post("/api/translate")
async def translate_code(request: TranslateRequest, db: Session = Depends(get_db)):
    log_activity(db, request.user_id, "translate", {"source": request.source_lang, "target": request.target_lang, "code": request.code})
    try:
        prompt = f"""You are an expert polyglot programmer. Translate the following {request.source_lang} code into idiomatic {request.target_lang} code.
Preserve the core logic, functionality, and naming conventions as much as possible, while adapting to the syntax and best practices of the target language.
Return ONLY the translated code block without any conversational text.

CODE:
```{request.source_lang.lower()}
{request.code}
```
"""
        completion = groq_client.chat.completions.create(
            model="openai/gpt-oss-120b",
            messages=[
                {"role": "system", "content": "You are a code translation assistant. Output strictly code markdown blocks."},
                {"role": "user", "content": prompt}
            ],
            temperature=0.2,
            max_completion_tokens=2048,
            top_p=1,
            stream=False,
            stop=None
        )
        content = completion.choices[0].message.content.strip()
        if content.startswith("```"):
            lines = content.splitlines()
            if lines[0].startswith("```"):
                lines = lines[1:]
            if lines and lines[-1].startswith("```"):
                lines = lines[:-1]
            content = "\n".join(lines)
        return {"translated_code": content}
    except Exception as e:
        return {"error": str(e)}

# Visualization endpoint
class VisualizeRequest(BaseModel):
    code: str
    language: str = "python"
    user_id: Optional[int] = None

@app.post("/api/visualize")
async def visualize_code(request: VisualizeRequest, db: Session = Depends(get_db)):
    log_activity(db, request.user_id, "visualize", {"language": request.language, "code": request.code})
    try:
        lang = request.language.lower()
        lang_heap_hint = {
            "javascript": "Use type 'array' for JS arrays, type 'map' for Objects/Maps.",
            "typescript": "Use type 'array' for TS arrays, type 'map' for Objects/Maps.",
            "go":         "Use type 'slice' for slices, type 'map' for maps, type 'object' for structs.",
            "java":       "Use type 'array' for arrays/ArrayLists, type 'map' for HashMaps, type 'object' for class instances.",
            "rust":       "Use type 'array' for Vec/arrays, type 'map' for HashMaps, type 'object' for structs.",
            "python":     "Use type 'list', 'dict', 'tuple', 'set', 'function', or 'module'.",
        }.get(lang, "Use types: 'array', 'map', 'object', 'function' as appropriate.")

        prompt = f"""Generate step-by-step execution trace for this {request.language} code.

CODE:
```{lang}
{request.code}
```

Return ONLY valid JSON with execution steps, frames, and heap objects."""

        completion = groq_client.chat.completions.create(
            model="openai/gpt-oss-120b",
            messages=[
                {"role": "system", "content": "You are a code execution trace generator. Output ONLY valid JSON."},
                {"role": "user", "content": prompt}
            ],
            temperature=0.0,
            max_tokens=6000,
            top_p=1,
            stream=False,
            stop=None,
            response_format={"type": "json_object"}
        )
        trace_content = completion.choices[0].message.content
        try:
            parsed_trace = json.loads(trace_content)
        except json.JSONDecodeError:
            cleaned = trace_content.strip()
            for prefix in ["```json", "```"]:
                if cleaned.startswith(prefix):
                    cleaned = cleaned[len(prefix):]
            if cleaned.endswith("```"):
                cleaned = cleaned[:-3]
            parsed_trace = json.loads(cleaned.strip())
        return {"trace": parsed_trace}
    except Exception as e:
        return {"error": str(e)}

# Search endpoint with LangGraph
class SearchRequest(BaseModel):
    query: str
    context_code: str = ""
    user_id: Optional[int] = None
    thread_id: str = "default_thread"

@app.post("/api/search")
async def search_code(request: SearchRequest, db: Session = Depends(get_db)):
    log_activity(db, request.user_id, "search", {"query": request.query, "context": request.context_code, "thread_id": request.thread_id})
    try:
        if request.context_code:
            prompt = f"Here is my code for context:\n```\n{request.context_code}\n```\n\nQuestion or Request: {request.query}"
        else:
            prompt = request.query

        system_content = """You are a highly intelligent and expert programming assistant named CodeGenius AI."""

        config = {"configurable": {"thread_id": request.thread_id}}
        current_state = app_graph.get_state(config)
        messages = []

        if not current_state.values.get("messages"):
            messages.append(SystemMessage(content=system_content))

        messages.append(HumanMessage(content=prompt))

        result = app_graph.invoke({"messages": messages}, config)
        latest_message = result["messages"][-1]

        return {"result": latest_message.content}
    except Exception as e:
        return {"error": str(e)}

# User history endpoint
@app.get("/api/user/{user_id}/history")
async def get_user_history(user_id: int, db: Session = Depends(get_db)):
    activities = db.query(models.Activity).filter(models.Activity.user_id == user_id).order_by(models.Activity.timestamp.desc()).limit(50).all()
    return {"history": activities}

# Chat history endpoint
@app.get("/api/chat/history/{thread_id}")
async def get_chat_history(thread_id: str):
    config = {"configurable": {"thread_id": thread_id}}
    state = app_graph.get_state(config)
    messages = state.values.get("messages", [])

    history = []
    for msg in messages:
        if isinstance(msg, SystemMessage):
            continue
        history.append({
            "role": "user" if isinstance(msg, HumanMessage) else "assistant",
            "content": msg.content
        })
    return {"history": history}

if __name__ == "__main__":
    import uvicorn
    loop_param = "asyncio" if sys.platform == "win32" else "auto"
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True, loop=loop_param)
```

### 4. Backend Dependencies (`backend/requirements.txt`)

```txt
annotated-types==0.7.0
anyio==4.12.1
certifi==2026.2.25
fastapi==0.135.1
google-auth==2.48.0
groq==0.37.1
h11==0.16.0
httpx==0.28.1
langchain-core==0.3.40
langchain-groq==0.2.4
langgraph==0.2.74
langsmith==0.3.3
python-dotenv==1.0.1
python-multipart==0.0.20
pydantic==2.10.6
SQLAlchemy==2.0.38
uvicorn==0.32.1
websockets==14.1
```

## Frontend Implementation

### 1. Package Dependencies (`frontend/package.json`)

```json
{
  "name": "frontend",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "lint": "eslint .",
    "preview": "vite preview"
  },
  "dependencies": {
    "@react-oauth/google": "^0.13.4",
    "jwt-decode": "^4.0.0",
    "react": "^19.2.0",
    "react-dom": "^19.2.0",
    "react-markdown": "^10.1.0",
    "react-syntax-highlighter": "^16.1.1",
    "rehype-raw": "^7.0.0",
    "remark-gfm": "^4.0.1",
    "sucrase": "^3.35.1"
  },
  "devDependencies": {
    "@eslint/js": "^9.39.1",
    "@types/react": "^19.2.7",
    "@types/react-dom": "^19.2.3",
    "@vitejs/plugin-react": "^5.1.1",
    "eslint": "^9.39.1",
    "eslint-plugin-react-hooks": "^7.0.1",
    "eslint-plugin-react-refresh": "^0.4.24",
    "globals": "^16.5.0",
    "vite": "^7.3.1"
  }
}
```

### 2. Main React Entry Point (`frontend/src/main.jsx`)

```jsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { GoogleOAuthProvider } from '@react-oauth/google';
import './index.css'
import App from './App.jsx'

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      <App />
    </GoogleOAuthProvider>
  </StrictMode>,
)
```

### 3. Landing Page Component (`frontend/src/LandingPage.jsx`)

```jsx
import React from 'react';
import { GoogleLogin } from '@react-oauth/google';
import './LandingPage.css';

const LandingPage = ({ onGetStarted, onLoginSuccess, theme, onToggleTheme }) => {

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
            <nav className="navbar">
                <div className="nav-logo">
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 2L2 7l10 5 10-5-10-5z" fill="var(--lp-blue)" fillOpacity="0.2" />
                        <path d="M2 17l10 5 10-5" />
                        <path d="M2 12l10 5 10-5" />
                    </svg>
                    <span>CodeGenius <span>AI</span></span>
                </div>

                <div className="nav-right">
                    <button onClick={onToggleTheme} className="theme-toggle-btn">
                        {theme === 'dark' ? '☀️' : '🌙'}
                    </button>
                    <GoogleLogin
                        onSuccess={handleGoogleSuccess}
                        onError={() => { }}
                        theme="outline"
                        shape="pill"
                    />
                    <button className="btn-solid-blue" onClick={onGetStarted}>
                        Get Started
                    </button>
                </div>
            </nav>

            <main className="hero-container">
                <div className="hero-content">
                    <div className="hero-badge">✦ AI-Powered Developer Toolkit</div>
                    <h1 className="hero-headline">
                        CodeGenius brings all<br />your code, tests &<br />tools together
                    </h1>
                    <p className="hero-subtext">
                        Visualize, debug, translate, and search your codebase—all in one intelligent dashboard.
                    </p>
                    <div className="hero-cta-group">
                        <button className="btn-primary btn-large" onClick={onGetStarted}>
                            Get Started for Free
                        </button>
                        <button className="btn-ghost" onClick={onGetStarted}>
                            View Demo →
                        </button>
                    </div>
                </div>
                <div className="hero-illustration">
                    <img src="/undraw_code.svg" alt="CodeGenius Illustration" />
                </div>
            </main>
        </div>
    );
};

export default LandingPage;
```

### 4. Main App Component - Key Sections (`frontend/src/App.jsx`)

```jsx
import React, { useState, useRef, useEffect, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remarkGfm';
import rehypeRaw from 'rehypeRaw';
import { transform } from 'sucrase';

// Import assets
import undrawSearch from './assets/undraw_pair-programming_9jyg.svg';
import undrawViz from './assets/undraw_code-thinking_0vf2.svg';
import undrawDebug from './assets/undraw_fixing-bugs_1ytu.svg';
import undrawConvert from './assets/undraw_typing-code_6t2b.svg';
import undrawExecute from './assets/undraw_code-review_jdgp.svg';

import LandingPage from './LandingPage';
import './index.css';

// Custom visualizer renderer
const RenderValue = ({ val }) => {
  if (!val) return <span style={{ color: '#94a3b8' }}>undefined</span>;
  if (val.kind === 'ref') {
    return <span style={{ color: '#3b82f6', background: '#eff6ff', padding: '2px 6px', borderRadius: '4px', fontSize: '0.8rem', fontWeight: 600, border: '1px solid #bfdbfe' }}>Ref {val.hid}</span>;
  }
  if (val.kind === 'str') return <span style={{ color: '#10b981', fontFamily: '"Fira Code", monospace' }}>"{val.v}"</span>;
  if (val.kind === 'int' || val.kind === 'float') return <span style={{ color: '#f59e0b', fontFamily: '"Fira Code", monospace', fontWeight: 600 }}>{val.v}</span>;
  if (val.kind === 'bool') return <span style={{ color: '#ec4899', fontWeight: 600, fontFamily: '"Fira Code", monospace' }}>{val.v ? 'True' : 'False'}</span>;
  if (val.kind === 'None') return <span style={{ color: '#64748b', fontStyle: 'italic', fontFamily: '"Fira Code", monospace' }}>None</span>;
  return <span style={{ fontFamily: '"Fira Code", monospace' }}>{String(val.v || val)}</span>;
};

// Default code snippets
const DEFAULT_SNIPPETS = {
  'Python': `graph = {
    'A': [('B', 4), ('C', 1)],
    'B': [('D', 1)],
    'C': [('B', 2), ('D', 5)],
    'D': []
}
start_node = 'A'
distances = {node: float('inf') for node in graph}
distances[start_node] = 0`,
  'JavaScript': `function fibonacci(n) {
  if (n <= 1) return n;
  return fibonacci(n - 1) + fibonacci(n - 2);
}
console.log(fibonacci(5));`,
  'Java': `public class Main {
    public static void main(String[] args) {
        System.out.println("Hello, Algorithm!");
    }
}`,
  'Go': `package main

import "fmt"

func main() {
    fmt.Println("Hello, Algorithm!")
}`,
  'Rust': `fn main() {
    println!("Hello, Algorithm!");
}`
};

// Main App Component
function App({ initialUser = null }) {
  const [currentView, setCurrentView] = useState('landing');
  const [activeTab, setActiveTab] = useState('converter');
  const [user, setUser] = useState(initialUser);
  const [theme, setTheme] = useState('light');
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const profileMenuRef = useRef(null);

  // Shared Code State
  const [sourceCode, setSourceCode] = useState(DEFAULT_SNIPPETS['Python']);
  const [selectedLanguage, setSelectedLanguage] = useState('Python');
  const [executionOutput, setExecutionOutput] = useState('');
  const [isExecuting, setIsExecuting] = useState(false);

  // API base URL
  const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api';

  // Authentication functions
  const handleLoginSuccess = useCallback((userData) => {
    setUser(userData);
    setCurrentView('main');
  }, []);

  const handleLogout = useCallback(() => {
    setUser(null);
    setCurrentView('landing');
  }, []);

  // Code execution function
  const executeCode = async (code, language, stdin = '') => {
    setIsExecuting(true);
    try {
      const response = await fetch(`${API_URL}/execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          language: language.toLowerCase(),
          user_id: user?.id,
          stdin
        }),
      });
      const data = await response.json();
      setExecutionOutput(data.output || data.error || 'No output');
    } catch (error) {
      setExecutionOutput(`Error: ${error.message}`);
    } finally {
      setIsExecuting(false);
    }
  };

  // WebSocket for interactive execution
  const [wsConnection, setWsConnection] = useState(null);
  const [interactiveOutput, setInteractiveOutput] = useState('');

  const startInteractiveExecution = (code, language) => {
    const ws = new WebSocket(`ws://127.0.0.1:8000/ws/execute`);

    ws.onopen = () => {
      ws.send(JSON.stringify({ code, language }));
      setInteractiveOutput('');
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === 'stdout' || data.type === 'stderr') {
        setInteractiveOutput(prev => prev + data.data);
      } else if (data.type === 'exit') {
        ws.close();
      }
    };

    ws.onclose = () => {
      setWsConnection(null);
    };

    setWsConnection(ws);
  };

  // AI Chat function
  const [chatMessages, setChatMessages] = useState([]);
  const [currentQuery, setCurrentQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  const sendChatMessage = async (message, contextCode = '') => {
    setIsSearching(true);
    try {
      const response = await fetch(`${API_URL}/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: message,
          context_code: contextCode,
          user_id: user?.id,
          thread_id: 'main_thread'
        }),
      });
      const data = await response.json();

      setChatMessages(prev => [...prev,
        { role: 'user', content: message },
        { role: 'assistant', content: data.result }
      ]);
    } catch (error) {
      setChatMessages(prev => [...prev,
        { role: 'user', content: message },
        { role: 'assistant', content: `Error: ${error.message}` }
      ]);
    } finally {
      setIsSearching(false);
    }
  };

  // Debug function
  const debugCode = async (code, errorMessage) => {
    try {
      const response = await fetch(`${API_URL}/debug`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          error_message: errorMessage,
          user_id: user?.id
        }),
      });
      const data = await response.json();
      return data.explanation;
    } catch (error) {
      return `Debug error: ${error.message}`;
    }
  };

  // Translation function
  const translateCode = async (code, sourceLang, targetLang) => {
    try {
      const response = await fetch(`${API_URL}/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          source_lang: sourceLang,
          target_lang: targetLang,
          user_id: user?.id
        }),
      });
      const data = await response.json();
      return data.translated_code;
    } catch (error) {
      return `Translation error: ${error.message}`;
    }
  };

  // Visualization function
  const [visualizationData, setVisualizationData] = useState(null);

  const visualizeCode = async (code, language) => {
    try {
      const response = await fetch(`${API_URL}/visualize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          language,
          user_id: user?.id
        }),
      });
      const data = await response.json();
      setVisualizationData(data.trace);
    } catch (error) {
      console.error('Visualization error:', error);
    }
  };

  // Render functions for different views
  const renderLanding = () => (
    <LandingPage
      onGetStarted={() => setCurrentView('main')}
      onLoginSuccess={handleLoginSuccess}
      theme={theme}
      onToggleTheme={() => setTheme(theme === 'light' ? 'dark' : 'light')}
    />
  );

  const renderMainApp = () => (
    <div className="app-container">
      {/* Header */}
      <header className="app-header">
        <div className="header-left">
          <h1 className="app-title">CodeGenius AI</h1>
          <div className="user-info">
            {user && (
              <div className="user-profile" ref={profileMenuRef}>
                <img src={user.picture} alt={user.name} className="user-avatar" />
                <span>{user.name}</span>
                <button
                  onClick={() => setShowProfileMenu(!showProfileMenu)}
                  className="profile-menu-toggle"
                >
                  ▼
                </button>
                {showProfileMenu && (
                  <div className="profile-menu">
                    <button onClick={handleLogout}>Logout</button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="main-content">
        {/* Sidebar */}
        <nav className="sidebar">
          <button
            className={activeTab === 'converter' ? 'active' : ''}
            onClick={() => setActiveTab('converter')}
          >
            🔄 Logic Bridge
          </button>
          <button
            className={activeTab === 'execute' ? 'active' : ''}
            onClick={() => setActiveTab('execute')}
          >
            ▶️ Editor
          </button>
          <button
            className={activeTab === 'visualize' ? 'active' : ''}
            onClick={() => setActiveTab('visualize')}
          >
            📊 Visualizer
          </button>
          <button
            className={activeTab === 'debug' ? 'active' : ''}
            onClick={() => setActiveTab('debug')}
          >
            🐛 Debugger
          </button>
          <button
            className={activeTab === 'search' ? 'active' : ''}
            onClick={() => setActiveTab('search')}
          >
            💬 Search
          </button>
        </nav>

        {/* Main Panel */}
        <main className="main-panel">
          {activeTab === 'converter' && renderConverter()}
          {activeTab === 'execute' && renderExecute()}
          {activeTab === 'visualize' && renderVisualize()}
          {activeTab === 'debug' && renderDebug()}
          {activeTab === 'search' && renderSearch()}
        </main>
      </div>
    </div>
  );

  // Tab render functions
  const renderConverter = () => (
    <div className="converter-panel">
      <h2>Code Translation</h2>
      <div className="converter-controls">
        <select value={selectedLanguage} onChange={(e) => setSelectedLanguage(e.target.value)}>
          <option value="Python">Python</option>
          <option value="JavaScript">JavaScript</option>
          <option value="Java">Java</option>
          <option value="Go">Go</option>
          <option value="Rust">Rust</option>
        </select>
        <button onClick={() => translateCode(sourceCode, selectedLanguage, 'JavaScript')}>
          Translate to JS
        </button>
      </div>
      <textarea
        value={sourceCode}
        onChange={(e) => setSourceCode(e.target.value)}
        placeholder="Enter code to translate..."
      />
    </div>
  );

  const renderExecute = () => (
    <div className="execute-panel">
      <h2>Code Execution</h2>
      <div className="execute-controls">
        <select value={selectedLanguage} onChange={(e) => setSelectedLanguage(e.target.value)}>
          <option value="Python">Python</option>
          <option value="JavaScript">JavaScript</option>
          <option value="Java">Java</option>
          <option value="Go">Go</option>
          <option value="Rust">Rust</option>
        </select>
        <button onClick={() => executeCode(sourceCode, selectedLanguage)} disabled={isExecuting}>
          {isExecuting ? 'Running...' : 'Run Code'}
        </button>
        <button onClick={() => startInteractiveExecution(sourceCode, selectedLanguage)}>
          Interactive Mode
        </button>
      </div>
      <textarea
        value={sourceCode}
        onChange={(e) => setSourceCode(e.target.value)}
        placeholder="Enter code to execute..."
      />
      <div className="output-panel">
        <h3>Output:</h3>
        <pre>{executionOutput}</pre>
        {interactiveOutput && (
          <div>
            <h3>Interactive Output:</h3>
            <pre>{interactiveOutput}</pre>
          </div>
        )}
      </div>
    </div>
  );

  const renderVisualize = () => (
    <div className="visualize-panel">
      <h2>Code Visualization</h2>
      <button onClick={() => visualizeCode(sourceCode, selectedLanguage)}>
        Generate Trace
      </button>
      <textarea
        value={sourceCode}
        onChange={(e) => setSourceCode(e.target.value)}
        placeholder="Enter code to visualize..."
      />
      {visualizationData && (
        <div className="trace-viewer">
          {visualizationData.steps?.map((step, index) => (
            <div key={index} className="trace-step">
              <h4>Step {step.step_number}: {step.title}</h4>
              <p>{step.explanation}</p>
              {/* Render frames and heap */}
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderDebug = () => (
    <div className="debug-panel">
      <h2>AI Debugger</h2>
      <button onClick={() => debugCode(sourceCode, executionOutput)}>
        Debug Error
      </button>
      <textarea
        value={sourceCode}
        onChange={(e) => setSourceCode(e.target.value)}
        placeholder="Enter code with error..."
      />
    </div>
  );

  const renderSearch = () => (
    <div className="search-panel">
      <h2>AI Assistant</h2>
      <div className="chat-container">
        <div className="chat-messages">
          {chatMessages.map((msg, index) => (
            <div key={index} className={`message ${msg.role}`}>
              <strong>{msg.role === 'user' ? 'You' : 'Assistant'}:</strong>
              <ReactMarkdown>{msg.content}</ReactMarkdown>
            </div>
          ))}
        </div>
        <div className="chat-input">
          <input
            value={currentQuery}
            onChange={(e) => setCurrentQuery(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && sendChatMessage(currentQuery)}
            placeholder="Ask a programming question..."
            disabled={isSearching}
          />
          <button onClick={() => sendChatMessage(currentQuery)} disabled={isSearching}>
            {isSearching ? 'Thinking...' : 'Send'}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className={`app ${theme}`}>
      {currentView === 'landing' ? renderLanding() : renderMainApp()}
    </div>
  );
}

export default App;
```

### 5. Vite Configuration (`frontend/vite.config.js`)

```javascript
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true
      }
    }
  }
})
```

## Deployment Configuration

### 1. Backend Railway Configuration (`backend/railway.toml`)

```toml
[build]
builder = "NIXPACKS"

[deploy]
startCommand = "uvicorn main:app --host 0.0.0.0 --port $PORT"
healthcheckPath = "/"
restartPolicyType = "ON_FAILURE"
```

### 2. Backend Procfile (`backend/Procfile`)

```
web: uvicorn main:app --host 0.0.0.0 --port $PORT
```

### 3. Frontend Vercel Configuration (`frontend/vercel.json`)

```json
{
  "version": 2,
  "builds": [
    {
      "src": "package.json",
      "use": "@vercel/static-build",
      "config": {
        "distDir": "dist"
      }
    }
  ],
  "routes": [
    {
      "src": "/api/(.*)",
      "dest": "https://your-railway-app.railway.app/api/$1"
    },
    {
      "src": "/(.*)",
      "dest": "/index.html"
    }
  ]
}
```

This comprehensive implementation shows the complete CodeGenius AI application with both backend and frontend code, demonstrating how all the features work together in a full-stack architecture.