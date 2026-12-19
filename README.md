# CB-X 🤖

CB-X is a full-stack AI chatbot with a React frontend and FastAPI backend. It
supports streaming responses, visible worker activity, multiple model workers,
file-aware conversations, document generation, website previews, and optional
local Ollama inference.

## Features

- Stream AI responses and inspect worker activity as it is generated.
- Route work through dedicated Router, Research, Writer, Coder, Maths, and
  Merger workers.
- Save and switch between chat sessions; continue long conversations in a new
  chat with a generated summary after 30 exchanges.
- Upload up to five images or documents per message (10 MB each). Supported
  images include `JPG`, `PNG`, `WEBP`, `GIF`, and `BMP`; documents include
  `PDF`, `DOCX`, `TXT`, `MD`, `PY`, `JS`, `JSON`, `CSV`, `HTML`, and `CSS`.
- Create, download, list, and delete generated files.
- Preview generated websites from fenced `html`, `css`, and `js` code blocks.
- Configure hosted provider API keys per worker or use a shared key, or run
  workers locally with Ollama and select an installed model for each role.
- Configure a dedicated image worker for hosted and local image analysis.
- Use `/calc` for arithmetic and `/time` for the current time in a timezone.
- Use `/memorize` to save a writer-generated summary of the current chat. Use
  `/usememo <query>` to retrieve relevant passages from saved memos and answer
  the query with those passages as context. Up to 50 memos are retained per user.
- Guided first-run tutorial and responsive layouts for desktop and smaller
  screens.
- JWT authentication, editable profile instructions, and MongoDB persistence.

## Tech stack

- **Frontend:** React 19, Vite, Tailwind CSS, Axios, React Router, and
  `react-markdown`
- **Backend:** Python 3, FastAPI, Pydantic, Uvicorn, PyMongo, PyJWT, and MCP
- **AI/runtime:** Ollama plus configurable hosted providers
- **Storage:** MongoDB
- **Security:** Argon2 password hashing, JWT bearer tokens, and CORS

## Project structure

```text
CB-X/
├── frontend/                 # React application
│   ├── src/
│   │   ├── api/              # API and local Ollama clients
│   │   └── components/       # Chat, previews, setup, profile, and settings UI
│   └── package.json
├── backend/                  # FastAPI application
│   ├── main.py               # API entry point
│   ├── general.py            # Model orchestration and streaming
│   ├── db.py                 # MongoDB access
│   ├── doc_agent.py          # Document generation and parsing
│   ├── mcp_server.py         # Arithmetic and timezone tools
│   ├── tool_router.py        # Slash-command routing
│   └── requirements.txt
└── README.md
```

## Prerequisites

- Node.js 20.19+ or 22.12+ and npm (required by Vite 8)
- Python 3.10 or newer and pip
- A MongoDB database
- API credentials for the hosted providers you plan to use, or Ollama for
  local mode

## Installation

Clone the repository and install both sets of dependencies:

```bash
git clone https://github.com/MalayGoel07/Qbot-X.git
cd Qbot-X

python -m venv .venv
```

Activate the virtual environment:

```powershell
# Windows PowerShell
.\.venv\Scripts\Activate.ps1
```

```bash
# macOS / Linux
source .venv/bin/activate
```

Then install backend and frontend dependencies:

```bash
pip install -r backend/requirements.txt

cd frontend
npm install
```

Create `backend/.env` before starting the API:

```env
MONGO_USERNAME=your_mongodb_username
MONGO_PASSWORD=your_mongodb_password
MONGO_CLUSTER=your_cluster.mongodb.net
MONGO_MAX_FILE=20

SECRET_KEY=replace_with_a_long_random_secret
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=1440
ALLOWED_ORIGINS=http://localhost:5173

# Default model names for Router, Research, Writer, Coder, Maths, and Merger.
# Hosted provider API keys can be set per worker or shared in the Models panel.
A1=your_router_model
A2=your_research_model
A3=your_writer_model
A4=your_coder_model
A5=your_maths_model
A6=your_merger_model

# Optional: timezone used by /time when no timezone is supplied
# DEFAULT_TZ=Asia/Kolkata
```

Keep secrets in `.env`; do not commit them. Configure hosted API keys in the
Models panel. A local Ollama setup can be configured from the app's Local
Ollama panel. `ALLOWED_ORIGINS` accepts a comma-separated list of frontend
origins.

## Run locally

Start the backend from the repository root, with the virtual environment
active:

```bash
cd backend
python -m uvicorn main:app --reload --host localhost --port 8000
```

In another terminal, start the frontend:

```bash
cd frontend
npm run dev
```

Open <http://localhost:5173>.

### Local Ollama mode

Open **Local Ollama**, enter the Ollama address (usually
`http://localhost:11434`), test the connection, choose models, and enable local
mode. Ollama must be running and reachable from the browser; the in-app setup
guide includes platform-specific `OLLAMA_ORIGINS` commands. Local mode supports
image and text attachments, but not `PDF` or `DOCX`. The backend and MongoDB
are still used for authentication, saved chats, slash commands, and generated
files.

## Usage

1. Sign up or log in.
2. Complete the guided tutorial, or open it again from settings.
3. Configure hosted models and API keys in **Models**, or select local Ollama
   models in **Local Ollama**.
4. Start a chat, attach files when needed, and inspect streamed worker
   activity.
5. To preview a generated website, ask for a page with fenced `html`, `css`,
   and optional `js` code blocks. Use the preview pane to show, hide, or resize
   the result.
6. Enter `/calc (2400*0.85)*1.05` for a calculation, or
   `/time America/New_York` for the time in a timezone. `/time` without a
   timezone uses `DEFAULT_TZ` or `Asia/Kolkata`.
7. Use **History** to switch chats and **Collection** to manage generated
   files. After 30 exchanges, continue in a new chat with a summary and recent
   messages.

## API overview

### Authentication and profile

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/auth/signup` | Create an account |
| `POST` | `/auth/login` | Obtain a JWT |
| `GET` / `PUT` | `/me` | Read or update the signed-in profile |
| `POST` | `/me/tutorial` | Mark the tutorial complete |
| `DELETE` | `/me` | Delete the account and owned files |

### Chat, models, and files

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/chat` | Stream a response with optional attachments |
| `GET` / `POST` | `/history` | Read or save chat history |
| `GET` / `POST` | `/chats` | Read or save chat sessions |
| `POST` | `/chats/summarize` | Summarize a conversation for a new-chat handoff |
| `GET` / `POST` | `/me/memos` | List saved memos or create one from a chat summary |
| `POST` | `/me/memos/save` | Save a summary produced by the browser's local writer |
| `POST` | `/me/memos/search` | Retrieve relevant passages from saved memos |
| `DELETE` | `/me/memos/{memo_id}` | Delete a saved memo |
| `GET` | `/models` | List configured worker models |
| `GET` / `PUT` | `/me/models` | Read or save model/API-key settings |
| `GET` | `/models/installed` | List installed local models |
| `POST` | `/tools/command` | Run `/calc` or `/time` |
| `POST` | `/documents` | Generate a downloadable document |
| `GET` | `/files` | List the user's generated files |
| `GET` / `DELETE` | `/files/{file_id}` | Download or delete a file |

## Development

```bash
cd frontend
npm run lint
npm run build
```

Backend tests are located in `backend/` and can be run from the repository root
with:

```bash
python -m pytest backend
```

**Last updated:** December 14, 2026

**Repository:** <https://github.com/MalayGoel07/Qbot-X>
