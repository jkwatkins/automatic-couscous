# Agency Operations Room

Standalone AI agent operations platform. This repository is separate from the Betting Agency.

## Architecture
- Node.js API bridge with authenticated admin and per-agent credentials.
- PostgreSQL persistence for agents, tasks, and events.
- OpenAI-powered Commander endpoint (requires OPENAI_API_KEY).
- Agent statuses are derived from authenticated heartbeats; stale agents become offline.

## Ten roles
COMMANDER, ARCHITECT, FRONTEND, BACKEND, CONNECTOR, AGENT_ENGINEER, SECURITY, QA_BREAKER, DEPLOYMENT, BRIDGE_ENGINEER.

## Required Railway variables
- DATABASE_URL: reference the Postgres service's DATABASE_URL.
- ADMIN_TOKEN: a new high-entropy secret, generated and stored in Railway only.
- AGENT_TOKENS_JSON: JSON object mapping each agent ID to a unique high-entropy token, stored in Railway only.
- OPENAI_API_KEY: OpenAI API key stored in Railway only.

Never commit secrets or paste them into chat. Rotate any credential previously exposed in a conversation.

## API
GET /api/health (public), GET /api/agents, GET /api/tasks, GET /api/events (admin-authenticated).
POST /api/tasks, POST /api/agents/heartbeat, POST /api/tasks/:id/progress, POST /api/tasks/:id/complete, POST /api/tasks/:id/fail, POST /api/commander/plan.
Admin routes require Authorization: Bearer ADMIN_TOKEN. Agent heartbeat/task updates require the agent's own bearer token. The x-agent-id header is never accepted as authentication.

Agents are NOT online until they authenticate and send a heartbeat. Heartbeats expire after 60 seconds.

## Local development
npm install
npm start

## ChatGPT task intake (free Operations Room)

The bridge exposes a dedicated server-to-server task intake route:
- `POST /api/integrations/chat/tasks`
- Authentication: `Authorization: Bearer <CHATGPT_TASK_TOKEN>`
- JSON body: `{ "title": "...", "description": "...", "assignedTo": "BETTING_HATTER" }`
- `assignedTo` is optional; when omitted, the task enters the shared queue for an eligible worker.
- The endpoint uses a separate `CHATGPT_TASK_TOKEN`; it does not expose or reuse the admin token.
- Store the token only as a Railway service variable. Never put it in browser code, GitHub source, or a chat message.

Example request (run only from a trusted server-side integration):
```sh
curl -X POST "$BRIDGE_URL/api/integrations/chat/tasks" \
  -H "Authorization: Bearer $CHATGPT_TASK_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"Research selected NBA props","description":"Collect evidence and report sources."}'
```

This route queues work; it does not place bets or guarantee a worker has completed the task. Completion and results remain visible in the Operations Room.
