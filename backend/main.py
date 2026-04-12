from fastapi import FastAPI, Depends, HTTPException, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, Dict, Any
import os
import sys
import asyncio
from dotenv import load_dotenv
from groq import Groq

if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())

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

# Setup CORS — reads ALLOWED_ORIGINS env var (comma-separated) in production
_raw_origins = os.environ.get("ALLOWED_ORIGINS", "*")
allowed_origins = [o.strip() for o in _raw_origins.split(",")] if _raw_origins != "*" else ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,  # Set to False because we are using JWT tokens via JSON, not cookies. This allows '*' to work.
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize Groq client
groq_client = Groq(api_key=os.environ.get("GROQ_API_KEY"))

from groq import Groq
from langchain_groq import ChatGroq
from langchain_core.messages import HumanMessage, SystemMessage
from langgraph.graph import StateGraph, MessagesState, START, END
from langgraph.checkpoint.memory import MemorySaver

# Initialize Checkpointer for LangGraph
memory = MemorySaver()

# Initialize Chat Model
chat_model = ChatGroq(model_name="openai/gpt-oss-120b", temperature=0.4, max_tokens=4096)

def chat_node(state: MessagesState):
    response = chat_model.invoke(state["messages"])
    return {"messages": [response]}

workflow = StateGraph(MessagesState)
workflow.add_node("chat", chat_node)
workflow.add_edge(START, "chat")
workflow.add_edge("chat", END)
app_graph = workflow.compile(checkpointer=memory)

class ChatRequest(BaseModel):
    message: str

import tempfile
import subprocess
import asyncio
import uuid
import os
import json
from fastapi import WebSocket, WebSocketDisconnect

@app.get("/")
def read_root():
    return {"status": "Backend is running"}

class AuthRequest(BaseModel):
    token: str

@app.post("/api/auth/google")
async def google_auth(request: AuthRequest, db: Session = Depends(get_db)):
    try:
        # Use a placeholder client ID if not set in environment
        # WARNING: In production, the CLIENT_ID must match the Google Cloud console
        client_id = os.environ.get("GOOGLE_CLIENT_ID", "YOUR_GOOGLE_CLIENT_ID")
        
        # Verify the token
        try:
            idinfo = id_token.verify_oauth2_token(request.token, google_requests.Request(), client_id)
        except ValueError:
            # If the placeholder is used, we might fail verification.
            # For demonstration, if verification fails, we can decode without verification (NOT FOR PROD)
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

def log_activity(db: Session, user_id: int, action_type: str, details: dict):
    if user_id:
        activity = models.Activity(user_id=user_id, action_type=action_type, action_details=details)
        db.add(activity)
        db.commit()

class ExecuteRequest(BaseModel):
    code: str
    language: str
    user_id: Optional[int] = None
    stdin: str = ""

import httpx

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
            # Step 1: Create submission
            submit_response = await client.post(
                "https://ce.judge0.com/submissions?base64_encoded=false&wait=true",
                json=judge0_payload,
                timeout=15.0
            )
            
            if submit_response.status_code not in [200, 201]:
                return {"error": f"Execution API rejected the request. Status: {submit_response.status_code}. The public CE instance may be rate limited."}
                
            data = submit_response.json()
            
            # Extract possible outputs from Judge0
            stdout = data.get("stdout") or ""
            stderr = data.get("stderr") or ""
            compile_output = data.get("compile_output") or ""
            message = data.get("message") or ""
            
            # Formatting the response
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


import subprocess
import threading
from fastapi import WebSocket, WebSocketDisconnect

# ── WebSocket Interactive Execution ─────────────────────────────────────────
LANG_CONFIG = {
    "python":     {"ext": ".py",  "cmd": lambda f: ["python", "-u", f]},
    "javascript": {"ext": ".js",  "cmd": lambda f: ["node", f]},
    "typescript": {"ext": ".ts",  "cmd": lambda f: ["npx", "--yes", "ts-node", f]},
    "go":         {"ext": ".go",  "cmd": lambda f: ["go", "run", f]},
    "java":       {"ext": ".java","cmd": lambda f: ["cmd", "/c", f"javac {f} && java -cp {os.path.dirname(f)} Main"]},
    "rust":       {"ext": ".rs",  "cmd": lambda f: ["cmd", "/c", f"rustc {f} -o {f}.exe && {f}.exe"]},
}

async def _stream_output_from_queue(websocket: WebSocket, queue: asyncio.Queue, proc: subprocess.Popen):
    """Read from the unified output queue and send to WebSocket."""
    eof_count = 0
    while eof_count < 2:
        try:
            # Check if process died to prevent infinite hanging
            if proc.poll() is not None and queue.empty():
                break
                
            msg = await asyncio.wait_for(queue.get(), timeout=1.0)
            if msg["type"].startswith("EOF_"):
                eof_count += 1
            else:
                await websocket.send_text(json.dumps(msg))
        except asyncio.TimeoutError:
            continue
        except Exception:
            break

def _read_to_queue(stream, stream_type: str, queue: asyncio.Queue, loop: asyncio.AbstractEventLoop):
    """Blocking thread that reads from a stream and pushes to an asyncio Queue."""
    try:
        while True:
            chunk = stream.read(256)
            if not chunk:
                break
            text = chunk.decode("utf-8", errors="replace")
            # Thread-safe queue put
            asyncio.run_coroutine_threadsafe(queue.put({"type": stream_type, "data": text}), loop)
    except Exception:
        pass
    finally:
        try:
            asyncio.run_coroutine_threadsafe(queue.put({"type": f"EOF_{stream_type}", "data": ""}), loop)
        except Exception:
            pass



@app.websocket("/ws/execute")
async def ws_execute(websocket: WebSocket):
    await websocket.accept()
    proc = None
    tmp_path = None
    try:
        # First message: { code, language }
        raw = await asyncio.wait_for(websocket.receive_text(), timeout=10)
        payload = json.loads(raw)
        code = payload.get("code", "")
        lang = payload.get("language", "python").lower()

        if lang not in LANG_CONFIG:
            await websocket.send_text(json.dumps({"type": "stderr", "data": f"Language '{lang}' is not supported for interactive execution."}))
            await websocket.send_text(json.dumps({"type": "exit", "code": 1}))
            return

        cfg = LANG_CONFIG[lang]
        # Write code to a temp file
        suffix = cfg["ext"]
        # Java needs specific filename
        if lang == "java":
            import re
            # Try to find public class name, default to Main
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

        # Spawn process using standard subprocess.Popen to bypass Windows asyncio issues
        proc = subprocess.Popen(
            cmd if not (isinstance(cmd, list) and len(cmd) == 1) else cmd[0],
            shell=(lang in ("java", "rust") or (isinstance(cmd, list) and len(cmd) == 1)),
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            bufsize=0  # Unbuffered
        )

        out_queue = asyncio.Queue()
        loop = asyncio.get_running_loop()
        
        # Start reader threads
        t_out = threading.Thread(target=_read_to_queue, args=(proc.stdout, "stdout", out_queue, loop), daemon=True)
        t_err = threading.Thread(target=_read_to_queue, args=(proc.stderr, "stderr", out_queue, loop), daemon=True)
        t_out.start()
        t_err.start()

        # Run output streaming and stdin forwarding concurrently
        stream_task = asyncio.create_task(_stream_output_from_queue(websocket, out_queue, proc))

        async def forward_stdin():
            """Receive stdin lines from the WebSocket and pipe to the process."""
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

        # Wait for the process to finish (with a generous timeout)
        async def wait_process():
            while proc.poll() is None:
                await asyncio.sleep(0.1)
            return proc.returncode

        try:
            await asyncio.wait_for(wait_process(), timeout=30)
        except asyncio.TimeoutError:
            proc.kill()
            await websocket.send_text(json.dumps({"type": "stderr", "data": "\nExecution timed out (30s limit)."}))

        # Make sure all output is flushed
        await stream_task
        stdin_task.cancel()

        exit_code = proc.returncode if proc.returncode is not None else -1
        await websocket.send_text(json.dumps({"type": "exit", "code": exit_code}))

    except WebSocketDisconnect:
        pass
    except Exception as e:
        import traceback
        traceback.print_exc()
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
        # Strip out the markdown formatting from response if it exists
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

class AnalyzeInputRequest(BaseModel):
    code: str
    language: str

@app.post("/api/analyze-input")
async def analyze_input(request: AnalyzeInputRequest):
    try:
        prompt = f"""Analyze the following {request.language} code. How many separate lines of standard input (e.g. using input() in Python, Scanner.nextLine() in Java, cin in C++, etc.) does it expect to read during a normal full execution?

RULES:
1. If no input is read, return exactly: 0
2. If it reads a fixed, predictable number of inputs, return that exact integer (e.g., 3).
3. If it reads inputs inside an indeterminate or infinite loop (like `while True`), return exactly: -1
4. Reply ONLY with the integer. Do NOT provide any text, explanation, or markdown.

CODE:
```{request.language}
{request.code}
```"""
        completion = groq_client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[
                {"role": "user", "content": prompt}
            ],
            temperature=0.0,
            max_completion_tokens=10,
            top_p=1,
            stream=False,
            stop=None
        )
        response_text = completion.choices[0].message.content.strip()
        
        try:
            required_input_count = int(response_text)
        except ValueError:
            # Fallback if the LLM output something weird
            required_input_count = 0 
            if "YES" in response_text.upper():
                required_input_count = -1 
                
        return {"requires_input": required_input_count != 0, "required_input_count": required_input_count}
    except Exception as e:
        return {"error": str(e)}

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

        prompt = (
            f"You are a code execution visualizer like Python Tutor, supporting ALL programming languages.\n"
            f"Simulate step-by-step execution of this {request.language} code.\n\n"
            f"CODE:\n```{lang}\n{request.code}\n```\n\n"
            f"Return ONLY valid JSON. No markdown fences, no extra text outside JSON.\n\n"
            f"RULES:\n"
            f"1. Generate 10-25 meaningful steps: focus on variable assignments, loop iterations, function calls/returns.\n"
            f"2. Every step MUST include both 'frames' and 'heap' keys (heap may be empty dict if no heap objects exist).\n"
            f"3. {lang_heap_hint}\n\n"
            f"VALUE SERIALIZATION FORMAT (use EXACTLY this):\n"
            '- Integer:   {"kind": "int",   "v": "42"}\n'
            '- Float:     {"kind": "float", "v": "3.14"}\n'
            '- String:    {"kind": "str",   "v": "hello"}\n'
            '- Boolean:   {"kind": "bool",  "v": "true"}\n'
            '- Null/None: {"kind": "None",  "v": "null"}\n'
            '- Reference: {"kind": "ref",   "hid": "h001"}  <- use for any non-primitive (list, dict, object, etc.)\n\n'
            "HEAP OBJECT TYPES:\n"
            '- List/array/slice/Vec: {"type": "list", "elems": [<value>, ...]}\n'
            '- Dict/Map:             {"type": "dict", "entries": [{"k": <value>, "v": <value>}]}\n'
            '- Tuple/Set:            {"type": "tuple", "elems": [<value>, ...]}\n'
            '- Function:             {"type": "function", "name": "funcName"}\n'
            '- Class/struct/object:  {"type": "object", "name": "ClassName", "entries": [{"k":{"kind":"str","v":"field"},"v":<value>}]}\n\n'
            "OUTPUT FORMAT:\n"
            '{"steps": [{"step_number": 1, "line": 2, "title": "Short title", "explanation": "What happened.", '
            '"frames": [{"name": "Global frame", "line": 2, "locals": {"x": {"kind": "int", "v": "5"}, "arr": {"kind": "ref", "hid": "h001"}}}], '
            '"heap": {"h001": {"type": "list", "elems": [{"kind":"int","v":"1"},{"kind":"int","v":"2"}]}}}]}'
        )

        completion = groq_client.chat.completions.create(
            model="openai/gpt-oss-120b",
            messages=[
                {"role": "system", "content": "You are a code execution trace generator. Output ONLY valid JSON matching the schema. Never include markdown fences or text outside the JSON object."},
                {"role": "user", "content": prompt}
            ],
            temperature=0.0,
            max_completion_tokens=6000,
            top_p=1,
            stream=False,
            stop=None,
            response_format={"type": "json_object"}
        )
        import json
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
            prompt = f"Context Code from Editor:\n```\n{request.context_code}\n```\n\nUser Question/Request: {request.query}\n\n(Instructions: Carefully address the user's request. If the user is just greeting, greet them back naturally. Only explain or modify the context code if the user's request explicitly asks about it or is logically related. Always output clean Markdown.)"
        else:
            prompt = request.query
            
        system_content = """You are a highly intelligent and expert programming assistant named CodeGenius AI.
Your purpose is to help users understand code, debug issues, learn new concepts, and write better software.
- ALWAYS respond using clean, formatted Markdown.
- When providing code, ALWAYS wrap it in specific language blocks (e.g., ```python).
- Be concise unless a detailed explanation is specifically requested.
- If the user provides context code, ensure your answer directly addresses their code.
- Provide actionable advice and clear examples."""

        config = {"configurable": {"thread_id": request.thread_id}}
        current_state = app_graph.get_state(config)
        messages = []
        
        # Add system prompt if starting a new thread
        if not current_state.values.get("messages"):
            messages.append(SystemMessage(content=system_content))
            
        messages.append(HumanMessage(content=prompt))
        
        result = app_graph.invoke({"messages": messages}, config)
        latest_message = result["messages"][-1]
        
        return {"result": latest_message.content}
    except Exception as e:
        import traceback
        traceback.print_exc()
        return {"error": str(e)}

@app.get("/api/user/{user_id}/history")
async def get_user_history(user_id: int, db: Session = Depends(get_db)):
    activities = db.query(models.Activity).filter(models.Activity.user_id == user_id).order_by(models.Activity.timestamp.desc()).limit(50).all()
    return {"history": activities}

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
    import sys
    import uvicorn
    loop_param = "asyncio" if sys.platform == "win32" else "auto"
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True, loop=loop_param)
