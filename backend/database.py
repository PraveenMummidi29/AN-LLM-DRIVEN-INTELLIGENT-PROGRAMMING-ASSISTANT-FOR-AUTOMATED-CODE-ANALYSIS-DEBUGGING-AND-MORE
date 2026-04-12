import os
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

# Use POSTGRES_URL env var from Vercel in production, fallback to SQLite locally
# Vercel Postgres populates POSTGRES_URL automatically
SQLALCHEMY_DATABASE_URL = os.environ.get("POSTGRES_URL", os.environ.get("DATABASE_URL", "sqlite:///./app.db"))

# Vercel/Heroku/Railway give postgres:// URLs — SQLAlchemy needs postgresql://
if SQLALCHEMY_DATABASE_URL.startswith("postgres://"):
    SQLALCHEMY_DATABASE_URL = SQLALCHEMY_DATABASE_URL.replace("postgres://", "postgresql://", 1)

# Supabase pooler compatibility. psycopg2 doesn't like the "supa" connection option.
SQLALCHEMY_DATABASE_URL = SQLALCHEMY_DATABASE_URL.replace("?supa=base-pooler.x&", "?").replace("&supa=base-pooler.x", "").replace("?supa=base-pooler.x", "")

# SQLite needs check_same_thread=False; PostgreSQL doesn't
# Add sslmode=require for Vercel connection if it's a remote Postgres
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
