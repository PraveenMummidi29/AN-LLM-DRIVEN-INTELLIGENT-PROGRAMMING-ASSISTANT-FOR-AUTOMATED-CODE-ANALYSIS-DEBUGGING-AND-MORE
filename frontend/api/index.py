import os
import sys

# Ensure repo root is on sys.path so we can import backend modules.
ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

# Import the FastAPI app from the backend implementation.
# This file is used as a Vercel serverless function entrypoint.
try:
    from backend.main import app
except ImportError:
    # Fallback to direct import if backend is not a package (namespace package)
    from main import app  # noqa: F401

# Expose the app variable for Vercel Python runtime.


# Note: Vercel will call this function as an ASGI app.

