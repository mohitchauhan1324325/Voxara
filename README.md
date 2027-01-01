# Voxara

**An AI-powered personal work assistant for natural-language task management and voice interaction.**

[![React](https://img.shields.io/badge/React-19-20232A?logo=react&logoColor=61DAFB)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-Express-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Amazon Bedrock](https://img.shields.io/badge/Amazon_Bedrock-Nova_2_Lite-232F3E?logo=amazonaws&logoColor=white)](https://aws.amazon.com/bedrock/)
[![MCP](https://img.shields.io/badge/MCP-Streamable_HTTP-5B5B5B)](https://modelcontextprotocol.io/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

- [Live application](https://voxara-one.vercel.app)
- [GitHub repository](https://github.com/mohitchauhan1324325/Voxara)

## Overview

Voxara combines chat, task management, notification handling, browser voice input, and spoken responses in one authenticated application. Users can manage their own work through a React dashboard or describe actions to an AI agent, which uses Amazon Bedrock and Model Context Protocol (MCP) tools to inspect and update PostgreSQL data.

The project is designed as a local or independently deployed full-stack application. The source includes an Express API, a Streamable HTTP MCP server, a Bedrock agent, PostgreSQL integration, an optional Kokoro TTS service, and an optional wake-word WebSocket service.

## Features

- User signup and login with normalized email addresses and bcrypt password hashing.
- JWT session cookies protected with the `voxara_token` HTTP-only cookie name.
- Protected chat, task, and notification routes tied to the authenticated database user ID.
- Natural-language task requests powered by Amazon Bedrock Nova 2 Lite.
- MCP tool discovery and tool calls for task and notification operations.
- Task creation, listing, updating, completion, and deletion through the AI agent.
- Direct task dashboard creation and completion.
- Priority, status, and due-date handling.
- Unread task-reminder notifications with mark-as-read support.
- Automatic reminder polling every minute.
- Browser Speech Recognition for one-shot voice input.
- Kokoro text-to-speech playback with a stop control.
- Wake-word and interruption events through an optional Python WebSocket service.
- MCP Apps task UI embedded in the MCP server.
- Automatic retry for retriable chat network failures and server errors, with idempotency-key reuse.

## Screenshots and Demo

The repository does not include application screenshots or a recorded demo. The live frontend URL found in the source is:

- **Live application:** https://voxara-one.vercel.app

The backend deployment URL is not recorded in the repository.

## System Architecture

```mermaid
flowchart LR
    User[User]

    subgraph Frontend["React + Vite frontend"]
        UI[Landing, login, signup, chat and task dashboard]
        Speech[Browser Speech Recognition]
        Audio[Browser Audio playback]
        WakeClient[Wake-word WebSocket client]
    end

    subgraph Backend["Node.js + Express process"]
        Auth[JWT cookie authentication]
        API[Chat, task and notification routes]
        Agent[Bedrock agent]
        MCP[MCP Streamable HTTP endpoint]
        Tools[MCP task and notification tools]
        WebSocket[Wake-word WebSocket relay]
    end

    Bedrock[Amazon Bedrock<br/>Nova 2 Lite]
    DB[(PostgreSQL)]
    TTS[Python Kokoro HTTP server<br/>127.0.0.1:5001]
    WakeServer[Optional Python wake-word server]

    User --> UI
    UI -->|Login/signup and credentialed API requests| Auth
    Auth -->|Set/read voxara_token cookie| UI
    Auth --> API

    UI -->|POST /api/chat| API
    API --> Agent
    Agent -->|Converse API| Bedrock
    Agent -->|Discover and call tools| MCP
    MCP -->|x-mcp-secret| Tools
    Tools --> DB
    API -->|Tasks and notifications| DB

    Speech -->|One-shot transcript| UI
    UI -->|POST JSON text| TTS
    TTS -->|WAV audio| Audio
    Audio --> User

    WakeServer <-->|Wake-word and speech events| WebSocket
    WebSocket <-->|Browser WebSocket events| WakeClient
```

For normal API traffic, the browser sends requests with credentials. Signup and login set the JWT cookie; protected routes verify that cookie before binding operations to `req.user.id`.

For AI chat traffic, the Express route verifies the user's JWT, passes the authenticated user ID to the Bedrock agent, and overrides any `userId` suggested for an MCP tool call. The agent discovers MCP tools over Streamable HTTP and sends them back to Bedrock as tool specifications.

The Express API and MCP endpoint run in the same Node.js HTTP server. MCP requests to `/mcp` must include the `x-mcp-secret` header matching `MCP_SECRET`; regular Express routes use JWT authentication instead.

## Technology Stack

| Area | Technologies |
| --- | --- |
| Frontend | React 19, Vite, JavaScript, Tailwind CSS 4, Axios |
| Backend | Node.js, Express 5, JSON Web Tokens, bcrypt, cookie-parser, CORS |
| Database | PostgreSQL, `pg` connection pool |
| AI | Amazon Bedrock Converse API, Amazon Nova 2 Lite |
| MCP | `@modelcontextprotocol/server`, `@modelcontextprotocol/client`, Streamable HTTP, Zod, MCP Apps |
| Voice | Browser Speech Recognition, Web Audio API, Python, Kokoro, `soundfile` |
| Wake-word | Python, `openwakeword`, Silero VAD, `sounddevice`, WebSockets |
| Tools | npm, Vite, nodemon, UUID |

The backend also declares `groq-sdk`, but the current AI request path does not use Groq.

## Project Structure

```text
Voxara/
├── backend/
│   ├── package.json
│   ├── package-lock.json
│   └── src/
│       ├── agent.js                   # Bedrock agent and MCP client
│       ├── api.js                     # Authenticated Express API routes
│       ├── auth.js                    # Signup, login, session, and logout
│       ├── db.js                      # PostgreSQL connection pool
│       ├── db-test.js                 # PostgreSQL connectivity test
│       ├── reminder.js                # Reminder column and polling logic
│       ├── server.js                  # HTTP server, MCP tools, and wake WebSocket
│       ├── test-bedrock.js            # Bedrock connectivity test
│       └── middleware/
│           └── authMiddleware.js      # JWT cookie verification
│   └── ui/
│       ├── index.html
│       ├── main.js                    # Embedded MCP Apps task UI
│       └── vite.config.js
├── frontend/
│   ├── package.json
│   ├── package-lock.json
│   └── src/
│       ├── App.jsx                    # Main chat, voice, notification UI
│       ├── main.jsx
│       ├── api/
│       ├── component/
│       └── context/AuthContext.jsx
├── kokoro_server.py                   # Local Kokoro TTS HTTP server
├── requirements-tts.txt               # Kokoro TTS dependencies
├── wake_word_server.py                # Optional local wake-word listener
├── test_kokoro.py                     # Kokoro audio-generation test
├── LICENSE
└── README.md
```

`backend/ui/dist/index.html` is generated and ignored from source control. Build it before starting the backend if the MCP Apps task resource must be available:

```powershell
cd backend
npm run build:ui
```

## Getting Started

### Prerequisites

- Node.js and npm compatible with Vite 8 and the project lockfiles.
- PostgreSQL.
- An AWS account with Bedrock access and AWS credentials permitted to invoke `global.amazon.nova-2-lite-v1:0` in the configured region.
- Python 3.12 for Kokoro and wake-word experiments. The repository includes a Python virtual environment layout on Windows, but it should not be committed.
- A modern browser for the React application.
- Microphone and Speech Recognition support for browser voice input. Text chat does not require this.

### 1. Clone the repository

```powershell
git clone https://github.com/mohitchauhan1324325/Voxara.git
cd Voxara
```

### 2. Install PostgreSQL and initialize the schema

Create a PostgreSQL database named `voxara`, then execute the following schema in that database.

```sql
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(254) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE tasks (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    priority VARCHAR(20) NOT NULL DEFAULT 'medium'
        CHECK (priority IN ('low', 'medium', 'high')),
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    due_date TIMESTAMP NULL,
    remind_at TIMESTAMP NULL,
    idempotency_key UUID NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT tasks_user_id_idempotency_key_key
        UNIQUE (user_id, idempotency_key)
);

CREATE TABLE notifications (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    task_id INTEGER REFERENCES tasks(id) ON DELETE CASCADE,
    message TEXT NOT NULL,
    type VARCHAR(50) NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

`reminder.js` also executes `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS remind_at` and copies `due_date` into `remind_at` for existing rows when reminder checks start.

### 3. Install dependencies

```powershell
cd backend
npm ci
npm run build:ui

cd ..\frontend
npm ci
```

### 4. Configure environment variables

Create `backend/.env` and `frontend/.env`. The repository does not currently contain `.env.example` files.

#### `backend/.env`

```env
DB_USER=your_postgres_user
DB_HOST=localhost
DB_NAME=voxara
DB_PASSWORD=your_postgres_password
DB_PORT=5432

JWT_SECRET=replace_with_a_long_random_secret
JWT_EXPIRES_IN=7d
MCP_SECRET=replace_with_a_different_long_random_secret

PORT=4000
MCP_URL=http://localhost:4000/mcp
AWS_REGION=ap-south-1
NODE_ENV=development
```

| Variable | Required | Purpose |
| --- | --- | --- |
| `DB_USER` | Yes | PostgreSQL user |
| `DB_HOST` | Yes | PostgreSQL host |
| `DB_NAME` | Yes | PostgreSQL database name |
| `DB_PASSWORD` | Yes | PostgreSQL password |
| `DB_PORT` | Yes | PostgreSQL port |
| `JWT_SECRET` | Yes | Signs and verifies HS256 JWT cookies |
| `JWT_EXPIRES_IN` | No | JWT lifetime; defaults to `7d` |
| `MCP_SECRET` | Yes | Shared secret for MCP `/mcp` requests |
| `PORT` | No | Express/MCP port; defaults to `4000` |
| `MCP_URL` | No | MCP URL used by the Bedrock agent; defaults to `http://localhost:4000/mcp` |
| `AWS_REGION` | No | AWS Bedrock region; defaults to `ap-south-1` |
| `NODE_ENV` | No | Use `production` for production SSL and secure cross-site cookies |

The Bedrock model ID is currently fixed in source as `global.amazon.nova-2-lite-v1:0`. AWS credentials are resolved from the AWS SDK standard credential provider chain. The source does not define a Groq API key path.

#### `frontend/.env`

```env
VITE_API_URL=http://localhost:4000
```

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | Yes | Base URL used by the frontend Axios client |

The Kokoro TTS URL and wake-word WebSocket URL are hard-coded to `http://127.0.0.1:5001/tts` and `ws://127.0.0.1:4000`. They are not environment-configurable.

### 5. Start the backend

```powershell
cd backend
npm start
```

For development restarts:

```powershell
npm run dev
```

The backend starts Express, MCP, reminder polling, and the wake-word WebSocket relay on `PORT`.

### 6. Start the frontend

```powershell
cd frontend
npm run dev
```

Open the Vite URL, normally `http://localhost:5173`.

### 7. Optional: start Kokoro TTS

```powershell
py -3.12 -m venv kokoro-py312
.\kokoro-py312\Scripts\Activate.ps1
python -m pip install -r requirements-tts.txt
python kokoro_server.py
```

The TTS service listens on `127.0.0.1:5001` by default and supports `POST /tts`. The frontend falls back to text responses if it is unavailable.

The Kokoro server also reads `PORT` from the process environment. Set `PORT=5001` for the frontend's current hard-coded URL, or update the frontend source if it is changed.

### 8. Optional: run wake-word listening

The repository also includes `wake_word_server.py`, which listens for **Hey Jarvis**, detects interruption speech, and relays events to the backend WebSocket. Its additional imports are not covered by `requirements-tts.txt`; install compatible versions of `openwakeword`, `silero-vad`, `sounddevice`, `websockets`, `numpy`, and `torch` before running:

```powershell
python wake_word_server.py
```

Keep the backend running while the wake-word service is active.

## Environment Variables

All environment variables read directly by the source are listed above. No real credentials or secrets are required in this README. For a production frontend, set `VITE_API_URL` to the deployed backend origin and ensure that origin appears in the backend CORS allowlist.

## Authentication and Security

- Signup and login normalize email addresses and validate password length.
- Passwords are hashed with bcrypt at cost 12.
- Successful authentication signs a JWT containing `{ userId }` and sets `voxara_token`.
- The cookie is HTTP-only. It uses `secure` and `sameSite: "none"` in production and `lax` outside production.
- `/api/auth/me` and chat, task, and notification routes verify the cookie through `authenticateToken`.
- Protected database queries use the authenticated ID. They do not accept a trusted fixed user ID from the HTTP API.
- Login and signup are rate-limit-unaware; no CSRF token, refresh-token rotation, password-reset flow, or MFA is implemented.
- CORS allows `http://localhost:5173` and `https://voxara-one.vercel.app` and supports credentials.
- `/mcp` has a separate timing-safe shared-secret check using `x-mcp-secret`.
- MCP tool implementations generally scope database operations with their supplied `userId`; the agent replaces tool arguments with the authenticated user ID.
- The JWT secret, MCP secret, database password, AWS credentials, and other deployment secrets must remain outside source control.

## API Documentation

All `/api` endpoints are implemented in `backend/src/api.js` or `backend/src/auth.js`.

### Authentication

| Method | Path | Authentication | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/auth/signup` | Public | Create a user and set the session cookie |
| `POST` | `/api/auth/login` | Public | Verify credentials and set the session cookie |
| `GET` | `/api/auth/me` | JWT cookie | Return the current authenticated user |
| `POST` | `/api/auth/logout` | Public | Clear `voxara_token` |

Signup and login accept JSON `{ "email": "...", "password": "..." }`. Signup requires an 8–128 character password and a valid email shape.

### Chat and work data

| Method | Path | Authentication | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/chat` | JWT cookie | Send a message to the Bedrock/MCP agent |
| `GET` | `/api/tasks` | JWT cookie | List the authenticated user's tasks |
| `POST` | `/api/tasks` | JWT cookie | Create a task for the authenticated user |
| `PATCH` | `/api/tasks/:id/complete` | JWT cookie | Complete one owned task |
| `GET` | `/api/notifications` | JWT cookie | List unread owned notifications |
| `PATCH` | `/api/notifications/:id/read` | JWT cookie | Mark one owned notification as read |

Example chat request:

```json
{
  "message": "Create a high-priority task to prepare the demo for tomorrow",
  "conversationHistory": [],
  "idempotencyKey": "8f7e6d5c-4b3a-2918-1716-15a14b13c12d"
}
```

Example chat response:

```json
{
  "response": "I created the task.",
  "tasks": null,
  "notifications": null
}
```

Create-task JSON accepts `title`, `priority` (`low`, `medium`, or `high`), and `due_date`. Due date handling in the direct REST route is basic; the AI agent can also pass separate `dueDate` and `remindAt` values to MCP.

Protected routes return `401` for missing, invalid, or expired JWT cookies. Invalid request bodies or missing task titles return `400`.

## MCP Integration

The MCP server is mounted at `/mcp` in the Express process. The agent uses `StreamableHTTPClientTransport`, sends `MCP_SECRET` in `x-mcp-secret`, lists tools, converts tool schemas into Bedrock tool specifications, executes tool calls, and sends tool results back into the next Bedrock conversation round.

The loop permits up to five tool-calling rounds. The Bedrock system prompt is responsible for:

- Resolving relative dates from the current server time.
- Separating due dates from reminder times.
- Finding tasks by name before completing, updating, or deleting them.
- Filtering task responses by status, priority, and basic date expressions.
- Keeping the authenticated user ID as the scope for every database operation.

### MCP tools

| Tool | Parameters | Purpose |
| --- | --- | --- |
| `get_tasks` | `userId: string` | List tasks newest first |
| `get_notifications` | `userId: string` | List unread notifications |
| `find_task` | `userId: string`, `query: string` | Search titles using `ILIKE` or PostgreSQL text search |
| `create_task` | `userId`, `title`, `priority`, optional `dueDate`, `remindAt`, `idempotencyKey` | Create a pending task |
| `update_task` | `userId`, `taskId`, optional `title`, `priority`, `dueDate` | Update selected task fields |
| `complete_task` | `userId`, `taskId` | Set status to `completed` |
| `delete_task` | `userId`, `taskId` | Delete one task |
| `delete_all_tasks` | `userId` | Delete every task owned by the supplied user |

`get_tasks` is registered as an MCP App tool with the resource URI `ui://voxara/tasks.html`. The generated task UI can list, create, and complete tasks. In the current embedded UI implementation, `userId` is hard-coded to `user123`; it is not derived from the logged-in web session. The regular React dashboard remains scoped through authenticated REST routes.

## Voice Architecture

### Speech recognition

The browser microphone button uses `SpeechRecognition` or `webkitSpeechRecognition`. It:

- Uses `en-US`.
- Enables interim results.
- Uses one-shot, non-continuous recognition.
- Stops pending or active TTS playback before opening the microphone.
- Places recognized text into the chat field and sends it automatically.
- Requires browser microphone permission and API support.

### Kokoro TTS

The frontend cleans Markdown and technical identifiers and sends text to `POST /tts`:

```http
POST http://127.0.0.1:5001/tts
Content-Type: application/json

{"text":"I found one pending task."}
```

The Python server initializes `KPipeline(lang_code="a")`, uses the `af_heart` voice, generates at 24 kHz, and returns the first generated WAV chunk. It can be started through `kokoro_server.py` and uses port `5001` by default.

Browser playback has stop and pending-request invalidation controls. New unread notifications are polled every 30 seconds and may be spoken.

### Optional wake-word service

`wake_word_server.py` listens for the `hey_jarvis` wake word and Silero VAD speech events, then uses a WebSocket to signal the frontend through the backend relay. The frontend can activate listening for a wake word, stop playback on detected speech, and resume listening after a spoken response.

Current voice limitations:

- Speech recognition is one shot and must be activated by the user or wake-word service.
- TTS is request/response only.
- The wake-word implementation is optional and has dependencies not included in `requirements-tts.txt`.
- No persistent streaming audio session or hosted TTS deployment is configured.

## Local Service Addresses

| Service | Default address |
| --- | --- |
| React/Vite frontend | `http://localhost:5173` |
| Express API and MCP | `http://localhost:4000` |
| Kokoro TTS | `http://127.0.0.1:5001` |
| PostgreSQL | `localhost:5432` |
| Amazon Bedrock | AWS region `ap-south-1` |

## Troubleshooting

### PostgreSQL connection fails

- Confirm PostgreSQL is running and `voxara` exists.
- Verify `DB_USER`, `DB_HOST`, `DB_NAME`, `DB_PASSWORD`, and `DB_PORT`.
- Ensure `users`, `tasks`, and `notifications` have been created.
- Run `node src/db-test.js` from `backend` to test connectivity.

### MCP secret or connection fails

- Set the same `MCP_SECRET` in `backend/.env`.
- Confirm `MCP_URL` includes `/mcp`.
- Restart the backend after changing the secret.

### Bedrock access fails

- Configure a valid AWS credential provider.
- Confirm that the identity can invoke the configured Nova 2 Lite model.
- Confirm AWS regional availability and `AWS_REGION`.

### Frontend cannot reach the backend

- Set `VITE_API_URL` to the backend origin.
- Confirm the frontend origin appears in the backend CORS allowlist.
- Restart Vite after changing `VITE_API_URL`.

### TTS does not play

- Start `kokoro_server.py`.
- Confirm `http://127.0.0.1:5001/tts` is reachable.
- Check that the browser origin is allowed by the Python CORS allowlist.
- Verify the packages in `requirements-tts.txt` are installed.

## Future Improvements

- Add database migrations and a tested seed/reset workflow.
- Remove the fixed `user123` value from the embedded MCP UI and bind it to the authenticated user.
- Add HTTP update and delete routes for direct dashboard operations.
- Add refresh tokens, CSRF protection, password reset, and optional MFA.
- Add rate limiting and stronger authentication abuse protection.
- Package wake-word dependencies in a dedicated Python requirements file.
- Make TTS, wake-word, MCP, and backend URLs configurable for deployment.
- Add automated unit, integration, and end-to-end tests.
- Improve multi-day, timezone, and recurring-reminder handling.
- Add production deployment manifests and CI/CD configuration.

## Contributing

Contributions are welcome. Before submitting a change:

1. Create a focused branch from `main`.
2. Follow the existing frontend and backend patterns.
3. Keep database operations scoped to the authenticated user.
4. Update this README when interfaces or environment variables change.
5. Run the relevant frontend lint/build and backend startup or connectivity checks.
6. Open a pull request with a concise description and reproduction or test steps.

## License

This project is licensed under the [MIT License](LICENSE).
