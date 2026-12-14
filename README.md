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
