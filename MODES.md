# CodePilot AI — Technical Documentation

This document provides a comprehensive technical overview of CodePilot AI, an end-to-end programming assistant platform. It covers the project architecture, API integrations, deployment strategies, and implementation details for each feature mode.

---

## Project Overview

CodePilot AI is a full-stack web application that provides developers with an integrated environment for code execution, debugging, visualization, translation, and intelligent search. The platform combines a React-based frontend with a FastAPI backend, leveraging cloud APIs for AI-powered features and secure code execution.

### Key Features
- **Multi-language Code Execution**: Support for Python, JavaScript, TypeScript, Go, Rust, and Java
- **Interactive Debugging**: AI-powered error analysis and fix suggestions
- **Code Visualization**: Step-by-step execution tracing
- **Cross-language Translation**: Automated code conversion between supported languages
- **Intelligent Search**: Context-aware programming assistance using conversational AI
- **User Authentication**: Google OAuth integration with activity tracking

---

## Architecture

### System Components

#### Frontend (React + Vite)
- **Framework**: React 18 with Vite for fast development and building
- **State Management**: React hooks for component state and editor synchronization
- **UI Components**: Custom JSX components with CSS modules
- **Deployment**: Vercel for serverless hosting with automatic scaling

#### Backend (FastAPI)
- **Framework**: FastAPI with async support for high-performance APIs
- **Database**: SQLAlchemy ORM with SQLite/PostgreSQL support
- **Authentication**: Google OAuth 2.0 integration
- **AI Integration**: Groq API for LLM-powered features, LangGraph for conversational memory
- **Code Execution**: Judge0 API for secure sandboxed multi-language execution
- **Deployment**: Railway for containerized deployment with Procfile-based process management

#### Database Schema
- **Users Table**: Google ID, email, name, profile picture
- **Activities Table**: User actions logging (execution, debug, translate, etc.)
- **Thread-based Chat History**: Persistent conversation memory using LangGraph checkpoints

### Data Flow
1. User authenticates via Google OAuth
2. Frontend sends API requests to backend endpoints
3. Backend processes requests using external APIs (Judge0, Groq) or local execution
4. Results are returned via HTTP responses
5. User activities are logged to database for analytics

---

## Backend APIs

### Authentication
**Endpoint**: `POST /api/auth/google`
- **Purpose**: Verify Google OAuth token and create/retrieve user
- **Request**: `{ "token": "google_jwt_token" }`
- **Response**: User profile data or error
- **Integration**: Uses Google OAuth2 library for token verification

### Code Execution
**Endpoint**: `POST /api/execute`
- **Purpose**: Execute code in sandboxed environment
- **Request**: `{ "code": "string", "language": "python|js|ts|go|rust|java", "stdin": "string", "user_id": int }`
- **Response**: `{ "output": "execution_result" }` or `{ "error": "message" }`
- **Integration**: Judge0 API (ce.judge0.com) for secure, multi-language code execution
- **Features**: Handles compilation errors, runtime errors, and output formatting

### AI-Powered Features

#### Chat/Search
**Endpoint**: `POST /api/chat`
- **Purpose**: General programming assistance
- **Request**: `{ "message": "user_query" }`
- **Response**: `{ "response": "ai_generated_answer" }`
- **Integration**: Groq API with GPT-OSS model for conversational responses

**Advanced Search**: `POST /api/search`
- **Purpose**: Context-aware code analysis and Q&A
- **Request**: `{ "query": "question", "context_code": "code_snippet", "thread_id": "string" }`
- **Response**: `{ "result": "detailed_answer" }`
- **Integration**: LangGraph with memory checkpoints for conversation persistence

#### Debugging
**Endpoint**: `POST /api/debug`
- **Purpose**: Error analysis and fix generation
- **Request**: `{ "code": "string", "error_message": "string", "user_id": int }`
- **Response**: `{ "explanation": "markdown_formatted_analysis" }`
- **Integration**: Groq API with specialized debugging prompts

#### Code Translation
**Endpoint**: `POST /api/translate`
- **Purpose**: Cross-language code conversion
- **Request**: `{ "code": "string", "source_lang": "string", "target_lang": "string", "user_id": int }`
- **Response**: `{ "translated_code": "converted_code" }`
- **Integration**: Groq API with language-specific translation prompts

#### Visualization
**Integration**: Python Tutor library integration
- **Purpose**: Provide interactive step-by-step UI visualization for supported languages (Python, JS, TS, Java, C, C++).
- **Implementation**: Frontend constructs a customized Python Tutor trace execution with the user's code and standard input, rendering the execution directly in the UI.
- **Integration**: Groq API with structured JSON output for execution simulation

### Analytics and History
**Endpoint**: `GET /api/user/{user_id}/history`
- **Purpose**: Retrieve user activity logs
- **Response**: Array of recent user actions

**Endpoint**: `GET /api/chat/history/{thread_id}`
- **Purpose**: Retrieve conversation history
- **Response**: Array of chat messages with roles

---

## Frontend Implementation

### Component Architecture
- **App.jsx**: Main application component with mode switching
- **LandingPage.jsx**: Authentication and feature overview
- **Editor Integration**: Shared code editor state across all modes

### API Integration
- **HTTP Client**: Fetch API for REST endpoints
- **Error Handling**: Comprehensive error states and user feedback
- **Authentication Flow**: Token-based auth with automatic refresh

### Build and Optimization
- **Vite Configuration**: Fast HMR and optimized production builds
- **Asset Management**: Static file serving and CDN integration
- **Environment Variables**: Secure API key management

---

## Deployment Strategies

### Backend Deployment (Railway)
- **Containerization**: Dockerfile-based deployment
- **Process Management**: Procfile for web process definition
- **Environment Variables**: Secure credential management
- **Database**: PostgreSQL with automatic migrations
- **Scaling**: Horizontal scaling with load balancing

### Frontend Deployment (Vercel)
- **Serverless Functions**: Automatic scaling and edge deployment
- **Build Optimization**: Vite production builds with asset optimization
- **CDN Integration**: Global content delivery
- **Environment Management**: Preview deployments for staging

### Development Workflow
- **Local Development**: Hot reload with Vite and FastAPI reload
- **Testing**: Unit tests for API endpoints and components
- **CI/CD**: Automated deployment on git push
- **Monitoring**: Error tracking and performance monitoring

---

## Technologies Used

### Backend
- **Python 3.9+**: Core language
- **FastAPI**: High-performance web framework
- **SQLAlchemy**: Database ORM
- **Groq API**: LLM integration
- **LangGraph**: Conversational AI framework
- **Judge0 API**: Code execution sandbox
- **Google OAuth2**: Authentication

### Frontend
- **React 18**: UI framework
- **Vite**: Build tool and dev server
- **JavaScript/TypeScript**: Core languages
- **CSS Modules**: Component styling

### Infrastructure
- **Railway**: Backend hosting and database
- **Vercel**: Frontend hosting
- **PostgreSQL**: Production database
- **SQLite**: Development database

### External APIs
- **Groq**: AI model hosting (GPT-OSS)
- **Judge0**: Code execution service
- **Google OAuth**: User authentication

---

## Modes and Technical Implementation

### 1) Editor (Code Execution Engine)
**Technical Details**:
- **Primary API**: `POST /api/execute` for sandboxed execution
- **Language Support**: 6 languages with Judge0 language ID mapping
- **Input Handling**: Standard stdin parsing and payload alignment
- **Error Processing**: Compilation/runtime error parsing and formatting
- **Timeout Management**: 15s HTTP timeout for standard execution

### 2) Visualizer (Algorithm Visualizer)
**Technical Details**:
- **Integration**: Uses Python Tutor visualization engine for live step-by-step tracing
- **Language Support**: Python, JavaScript, TypeScript (transpiled to JS), Java, C, C++
- **Implementation**: The frontend encodes the source code and input sequence, generating a runtime payload for the Python Tutor engine
- **Execution Mode**: Runs completely client-side in the visualization layer without backend simulation overhead
- **Memory Modeling**: Heap object references with type-specific serialization

### 3) Debugger (AI Debugger)
**Technical Details**:
- **API**: `POST /api/debug` with code and error message
- **AI Model**: Groq GPT-OSS with debugging-specific prompts
- **Output Format**: Markdown-formatted explanations and fixes
- **Integration**: Triggered from execution errors in Editor mode
- **Context Preservation**: Full code context for accurate analysis

### 4) Logic Bridge (Code Converter)
**Technical Details**:
- **API**: `POST /api/translate` with source/target languages
- **Translation Modes**: Literal vs Natural conversion algorithms
- **AI Processing**: Groq API with language-specific translation prompts
- **Code Formatting**: Automatic syntax highlighting and indentation
- **Validation**: Post-translation syntax checking

### 5) Search (Intelligent Search)
**Technical Details**:
- **API**: `POST /api/search` with LangGraph memory
- **Thread Management**: Persistent conversation threads
- **Context Integration**: Code snippet analysis with query context
- **Response Formatting**: Markdown with code block syntax highlighting
- **Memory Persistence**: LangGraph checkpoints for conversation continuity

---

## Security and Performance

### Security Measures
- **OAuth Authentication**: Secure token-based user authentication
- **API Rate Limiting**: Built-in rate limiting on external APIs
- **Code Sandboxing**: Isolated execution environments
- **Input Validation**: Comprehensive request validation with Pydantic
- **CORS Configuration**: Domain-restricted cross-origin requests

### Performance Optimizations
- **Async Processing**: Non-blocking I/O for all API calls
- **Caching**: Response caching for frequent queries
- **Database Indexing**: Optimized queries for user activity logs
- **CDN Delivery**: Global asset distribution

---

## Development and Maintenance

### Code Organization
- **Modular Architecture**: Separated concerns across backend/frontend
- **Environment Management**: Development/staging/production configs
- **Logging**: Comprehensive activity logging for analytics
- **Error Handling**: Graceful degradation and user feedback

### Monitoring and Analytics
- **User Activity Tracking**: Database logging of all user interactions
- **Performance Metrics**: Response times and error rates
- **API Usage Monitoring**: External service usage tracking
- **Real-time Dashboards**: Admin interface for system monitoring

This technical documentation provides the foundation for understanding, maintaining, and extending the CodePilot AI platform.