import sys
from pathlib import Path

# Add the parent directory to sys.path so we can import modules
sys.path.append(str(Path(__file__).resolve().parent.parent))

from backend.database import engine, Base
from backend.models import User, Activity # Import all your models here so Base knows about them!

def init_db():
    print("Creating database tables...")
    Base.metadata.create_all(bind=engine)
    print("Database tables created successfully!")

if __name__ == "__main__":
    init_db()
