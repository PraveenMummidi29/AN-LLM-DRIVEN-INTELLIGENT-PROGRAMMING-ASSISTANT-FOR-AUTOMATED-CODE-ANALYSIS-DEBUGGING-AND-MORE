/* pyodide-worker.js - runs in a Web Worker
   Loads Pyodide, runs user code with sys.settrace, posts steps back */

importScripts('https://cdn.jsdelivr.net/pyodide/v0.27.0/full/pyodide.js');

let pyodideReady = loadPyodide();

// Python tracer code template
const TRACER_CODE = `
import sys, json, copy

_steps = []
_heap = {}
_step_count = [0]
_MAX_STEPS = 80

def _to_heap_id(obj_id):
    # Shorten large ids to something readable
    return str(obj_id)[-6:]

def _serialize(val, heap, depth=0):
    if depth > 5:
        return {"kind": "str", "v": "..."}
    if val is None:
        return {"kind": "None", "v": "None"}
    if isinstance(val, bool):
        return {"kind": "bool", "v": str(val)}
    if isinstance(val, int):
        return {"kind": "int", "v": str(val)}
    if isinstance(val, float):
        return {"kind": "float", "v": str(round(val, 6))}
    if isinstance(val, str):
        return {"kind": "str", "v": repr(val)}
    if isinstance(val, (list, tuple, dict, set)):
        hid = _to_heap_id(id(val))
        _add_heap(hid, val, heap, depth)
        return {"kind": "ref", "hid": hid}
    # function, class, module, etc.
    hid = _to_heap_id(id(val))
    t = type(val).__name__
    if t == "function":
        heap[hid] = {"type": "function", "name": val.__name__}
    elif t == "module":
        heap[hid] = {"type": "module", "name": getattr(val, "__name__", "?")}
    elif t == "builtin_function_or_method":
        heap[hid] = {"type": "function", "name": val.__name__}
    else:
        heap[hid] = {"type": t, "display": repr(val)[:60]}
    return {"kind": "ref", "hid": hid}

def _add_heap(hid, obj, heap, depth):
    if hid in heap:
        return
    if isinstance(obj, list):
        heap[hid] = {"type": "list", "elems": None}  # placeholder
        heap[hid]["elems"] = [_serialize(v, heap, depth+1) for v in obj]
    elif isinstance(obj, tuple):
        heap[hid] = {"type": "tuple", "elems": None}
        heap[hid]["elems"] = [_serialize(v, heap, depth+1) for v in obj]
    elif isinstance(obj, dict):
        heap[hid] = {"type": "dict", "entries": None}
        heap[hid]["entries"] = [
            {"k": _serialize(k, heap, depth+1), "v": _serialize(v, heap, depth+1)}
            for k, v in obj.items()
        ]
    elif isinstance(obj, set):
        heap[hid] = {"type": "set", "elems": None}
        heap[hid]["elems"] = [_serialize(v, heap, depth+1) for v in obj]

def _serialize_frame(f, heap):
    out = {}
    for k, v in f.f_locals.items():
        if k.startswith('_'):
            continue
        out[k] = _serialize(v, heap)
    return out

def _tracer(frame, event, arg):
    global _steps, _step_count
    if _step_count[0] >= _MAX_STEPS:
        return None
    fname = str(frame.f_code.co_filename)
    if '<string>' not in fname:
        return _tracer
    if event not in ('line', 'call', 'return'):
        return _tracer

    heap = {}
    frames_data = []
    cur = frame
    while cur is not None:
        if '<string>' in str(cur.f_code.co_filename):
            frame_name = cur.f_code.co_name
            if frame_name == '<module>':
                frame_name = 'Global frame'
            frames_data.insert(0, {
                "name": frame_name,
                "line": cur.f_lineno,
                "locals": _serialize_frame(cur, heap)
            })
        cur = cur.f_back

    _step_count[0] += 1
    title = "Line %d" % frame.f_lineno
    if event == 'call':
        fn = frame.f_code.co_name
        title = "Call: %s()" % fn if fn != '<module>' else "Start"
    elif event == 'return':
        title = "Return from %s" % frame.f_code.co_name

    _steps.append({
        "step_number": _step_count[0],
        "line": frame.f_lineno,
        "event": event,
        "title": title,
        "explanation": "Executing line %d — event: %s" % (frame.f_lineno, event),
        "frames": frames_data,
        "heap": heap,
        "highlights": ["Line %d" % frame.f_lineno]
    })
    return _tracer

sys.settrace(_tracer)
try:
    exec(compile(__user_code__, '<string>', 'exec'), {"__name__": "__main__"})
except Exception as e:
    _steps.append({
        "step_number": len(_steps)+1,
        "line": 0,
        "event": "error",
        "title": "Runtime Error",
        "explanation": str(e),
        "frames": [],
        "heap": {},
        "highlights": []
    })
finally:
    sys.settrace(None)

import js
js.postResult(json.dumps({"steps": _steps}))
`;

self.onmessage = async (e) => {
    const { code } = e.data;
    try {
        const pyodide = await pyodideReady;

        // Expose postResult to Python
        pyodide.globals.set("__user_code__", code);
        self.postMessage({ type: 'status', message: 'Running...' });

        const js_module = {
            postResult: (json) => {
                self.postMessage({ type: 'result', json });
            }
        };
        pyodide.registerJsModule("js", js_module);

        await pyodide.runPythonAsync(TRACER_CODE);
    } catch (err) {
        self.postMessage({
            type: 'error',
            message: err.message || String(err)
        });
    }
};
