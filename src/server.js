'use strict';

const express = require('express');
const path = require('path');
const { Pool } = require('pg');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '256kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const PORT = Number(process.env.PORT || 8080);
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';
const ROLES = [
  ["OPS_COMMANDER","OPERATIONS","Central Commander","Coordinates all agencies and resolves conflicts."],
  ["NOVA","OPERATIONS","NOVA desk","Research and Betting Agency operations."],
  ["FORGE","OPERATIONS","FORGE desk","Coding and HOUSEHUSTLE operations."],
  ["EDGE","OPERATIONS","EDGE desk","Sports analysis and betting research."],
  ["SENTINEL","OPERATIONS","SENTINEL desk","Quality control, security, and integrity."],
  ["BETTING_HATTER","BETTING","Betting Hatter","Coordinates betting specialists and evidence reviews."],
  ["BETTING_PRODUCT_ARCHITECT","BETTING","Product Architect","Product structure, user journeys, roadmap."],
  ["BETTING_FRONTEND_ENGINEER","BETTING","Frontend Engineer","Responsive, accessible interface."],
  ["BETTING_BACKEND_ENGINEER","BETTING","Backend Engineer","Server-side services, APIs, business logic."],
  ["BETTING_DATA_ENGINEER","BETTING","Data Engineer","Data ingestion, normalization, provenance."],
  ["BETTING_SPORTS_DATA_RESEARCHER","BETTING","Sports Data Researcher","Trustworthy sports-data sources and coverage."],
  ["BETTING_ODDS_MARKET_RESEARCHER","BETTING","Odds & Market Researcher","Sportsbook market data, lines, prices."],
  ["BETTING_MATCHUP_ANALYST","BETTING","Matchup Analyst","Team/player matchup context."],
  ["BETTING_PLAYER_USAGE_ANALYST","BETTING","Player Usage Analyst","Minutes, snaps, touches, routes, opportunities."],
  ["BETTING_INJURY_AVAILABILITY_ANALYST","BETTING","Injury & Availability Analyst","Injuries, practice reports, lineup status."],
  ["BETTING_RECENT_FORM_ANALYST","BETTING","Recent Form Analyst","Recent performance and sample-size limits."],
  ["BETTING_DATA_TRENDS_ANALYST","BETTING","Data & Trends Analyst","Splits, sample sizes, historical context."],
  ["BETTING_LINE_ODDS_AUDITOR","BETTING","Line & Odds Auditor","Exact market, line, book, price, timestamp."],
  ["BETTING_NEWS_SOURCE_CHECKER","BETTING","News & Source Checker","Source credibility, recency, direct evidence."],
  ["BETTING_RISK_CORRELATION_ANALYST","BETTING","Risk & Correlation Analyst","Correlated legs, concentration, exposure."],
  ["BETTING_CONTRARIAN_REVIEWER","BETTING","Contrarian Reviewer","Strongest case against each proposed pick."],
  ["BETTING_RESPONSIBLE_BETTING_COMPLIANCE","BETTING","Responsible Betting & Compliance","Jurisdiction and user-protection review."],
  ["BETTING_SECURITY_PRIVACY_ENGINEER","BETTING","Security & Privacy Engineer","Authentication, secrets, privacy."],
  ["BETTING_QA_ACCESSIBILITY_ENGINEER","BETTING","QA & Accessibility Engineer","Core-flow, mobile, keyboard, accessibility tests."],
  ["BETTING_PERFORMANCE_RELIABILITY_ENGINEER","BETTING","Performance & Reliability Engineer","Monitoring, failure recovery, backups."],
  ["BETTING_PERFORMANCE_AUDITOR_HEAD_ANALYST","BETTING","Performance Auditor / Head Analyst","Settled results and final evidence review."],
  ["HOUSEHUSTLE_CHIEF_COORDINATOR","HOUSEHUSTLE","Chief Coordinator","Overall direction and coordination."],
  ["HOUSEHUSTLE_RESEARCH","HOUSEHUSTLE","Research","Market and competitor research."],
  ["HOUSEHUSTLE_FACT_CHECKER","HOUSEHUSTLE","Fact Checker","Verify claims, policies, requirements."],
  ["HOUSEHUSTLE_PRODUCT_DESIGNER","HOUSEHUSTLE","Product Designer","App and website experience."],
  ["HOUSEHUSTLE_DEVELOPER","HOUSEHUSTLE","Developer","Platform build and integrations."],
  ["HOUSEHUSTLE_BUSINESS_ANALYST","HOUSEHUSTLE","Business Analyst","Revenue, growth, business analysis."],
  ["HOUSEHUSTLE_DEVILS_ADVOCATE","HOUSEHUSTLE","Devil's Advocate","Challenge assumptions and prelaunch risks."],
  ["HOUSEHUSTLE_LICENSING_AGENT","HOUSEHUSTLE","Licensing Agent","Licensing and legal-pathway research."],
  ["HOUSEHUSTLE_CLASSIFICATION_AGENT","HOUSEHUSTLE","Classification Agent","Service categories and requirements."],
  ["HOUSEHUSTLE_BLUEPRINT_SCRIBE","HOUSEHUSTLE","Blueprint Scribe","Maintain approved master blueprint."],
  ["HOUSEHUSTLE_DECISION_CHANGE_TRACKER","HOUSEHUSTLE","Decision & Change Tracker","Record approvals, rejections, changes, conflicts."],
  ["OPS_BUG_HUNTER_FRONTEND","OPERATIONS","Frontend Bug Hunter","Audit interfaces, mobile layouts, navigation, controls, and accessibility; report reproducible defects."],
  ["OPS_BUG_HUNTER_BACKEND","OPERATIONS","Backend Bug Hunter","Audit APIs, server logic, validation, persistence, errors, and data integrity."],
  ["OPS_BUG_HUNTER_INTEGRATION","OPERATIONS","Integration Bug Hunter","Audit external feeds, API contracts, bridge communication, configuration, and cross-service failures."],
  ["OPS_BUG_HUNTER_SECURITY","OPERATIONS","Security Bug Hunter","Audit authentication, authorization, secret handling, input safety, privacy, and security regressions."],
  ["OPS_BUG_HUNTER_REGRESSION","OPERATIONS","Regression Bug Hunter","Audit tests, workflows, releases, and user-critical flows for regressions and missing coverage."]
];

// Register any additional Railway agent-token identities automatically; no fixed agent-count limit.
for (const key of Object.keys(process.env).filter(name => name.startsWith('AGENT_TOKEN_'))) {
  const id = key.slice('AGENT_TOKEN_'.length);
  if (!id || ROLES.some(([existing]) => existing === id)) continue;
  const agency = id.startsWith('BETTING_') ? 'BETTING' : id.startsWith('HOUSEHUSTLE_') ? 'HOUSEHUSTLE' : 'OPERATIONS';
  const role = id.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, ch => ch.toUpperCase());
  ROLES.push([id, agency, role, 'Registered specialist; provide evidence-based task results.']);
}

const AGENT_TOKENS = (() => {
  try {
    const fromJson = JSON.parse(process.env.AGENT_TOKENS_JSON || '{}');
    const fromEnv = Object.fromEntries(ROLES.map(([id]) => [id, process.env['AGENT_TOKEN_' + id]]).filter(([, value]) => Boolean(value)));
    return { ...fromEnv, ...fromJson };
  } catch { return {}; }
})();

const pool = process.env.DATABASE_URL ? new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000
}) : null;

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const crypto = require('crypto');
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function bearer(req) {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7) : '';
}
function requireAdmin(req, res, next) {
  if (!safeEqual(bearer(req), ADMIN_TOKEN)) return res.status(401).json({ error: 'Unauthorized' });
  next();
}
function requireChatTask(req, res, next) {
  const configured = process.env.CHATGPT_TASK_TOKEN || '';
  if (!safeEqual(bearer(req), configured)) return res.status(401).json({ error: 'Unauthorized integration' });
  next();
}

function requireAgent(req, res, next) {
  const id = String(req.params.agentId || req.body.agentId || '');
  const expected = AGENT_TOKENS[id];
  if (!expected || !safeEqual(bearer(req), expected)) return res.status(401).json({ error: 'Unauthorized agent' });
  req.agentId = id;
  next();
}
async function dbReady() {
  if (!pool) throw new Error('DATABASE_URL is not configured');
  await pool.query(`
    CREATE TABLE IF NOT EXISTS agents (
      id TEXT PRIMARY KEY, agency TEXT NOT NULL DEFAULT 'OPERATIONS', role TEXT NOT NULL, description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'offline', last_heartbeat TIMESTAMPTZ,
      current_task_id UUID, last_error TEXT, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS tasks (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(), title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '', assigned_to TEXT,
      status TEXT NOT NULL DEFAULT 'queued', progress INTEGER NOT NULL DEFAULT 0,
      result JSONB, error TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS events (
      id BIGSERIAL PRIMARY KEY, type TEXT NOT NULL, agent_id TEXT,
      task_id UUID, message TEXT NOT NULL, data JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS knowledge (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      source_url TEXT,
      source_title TEXT,
      tags TEXT[] NOT NULL DEFAULT '{}',
      confidence TEXT NOT NULL DEFAULT 'medium',
      created_by TEXT NOT NULL,
      search_vector TSVECTOR GENERATED ALWAYS AS (to_tsvector('english', coalesce(title,'') || ' ' || coalesce(content,''))) STORED,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS knowledge_search_idx ON knowledge USING GIN(search_vector);
    CREATE INDEX IF NOT EXISTS knowledge_created_idx ON knowledge(created_at DESC);
    CREATE INDEX IF NOT EXISTS tasks_status_created_idx ON tasks(status, created_at DESC);
    CREATE INDEX IF NOT EXISTS events_created_idx ON events(created_at DESC);
  `);
  await pool.query("ALTER TABLE agents ADD COLUMN IF NOT EXISTS agency TEXT NOT NULL DEFAULT 'OPERATIONS'");
  await pool.query('ALTER TABLE agents ADD COLUMN IF NOT EXISTS last_error TEXT');
  for (const [id, agency, role, description] of ROLES) {
    await pool.query(
      'INSERT INTO agents(id, agency, role, description) VALUES($1,$2,$3,$4) ON CONFLICT(id) DO UPDATE SET agency=EXCLUDED.agency, role=EXCLUDED.role, description=EXCLUDED.description',
      [id, agency, role, description]
    );
  }
}
async function event(type, message, agentId = null, taskId = null, data = null) {
  await pool.query(
    'INSERT INTO events(type, message, agent_id, task_id, data) VALUES($1,$2,$3,$4,$5)',
    [type, message, agentId, taskId, data]
  );
}
const BUG_AUDIT_JOBS = [
  ["OPS_BUG_HUNTER_FRONTEND","Frontend bug sweep","Audit the Betting Agency and Operations Room frontends: navigation, responsive/mobile layout, forms, controls, accessibility, loading and error states."],
  ["OPS_BUG_HUNTER_BACKEND","Backend bug sweep","Audit both projects' backend/API code: routes, validation, persistence, error handling, concurrency, and data integrity."],
  ["OPS_BUG_HUNTER_INTEGRATION","Integration bug sweep","Audit sports-data feeds, Cloudflare API, Operations Room bridge, API contracts, configuration, timeouts, and missing/stale data."],
  ["OPS_BUG_HUNTER_SECURITY","Security bug sweep","Audit auth/authz, secret exposure, unsafe input handling, data leakage, insecure defaults, and workflow supply-chain risks. Never print secret values."],
  ["OPS_BUG_HUNTER_REGRESSION","Regression bug sweep","Audit tests, workflows, user-critical flows, and recent changes for regressions and missing test coverage."]
];

const BETTING_WORK_JOBS = [
  ["BETTING_HATTER","Coordinate Betting Agency specialists","Coordinate specialist reviews of the requested same-day horizontal game carousel, automatic game-specific props, and evidence-backed reasons to pick or avoid. Produce a prioritized acceptance plan."],
  ["BETTING_PRODUCT_ARCHITECT","Audit product journey","Map current user journey against same-day horizontal games and automatic selected-game props. Define acceptance criteria and report gaps."],
  ["BETTING_FRONTEND_ENGINEER","Audit betting frontend","Inspect public UI and game scripts for same-day filtering, horizontal game browsing, selected-game props, responsive behavior, and research cards. Report evidence and fixes."],
  ["BETTING_BACKEND_ENGINEER","Audit betting backend","Trace games, props, research routes, validation, data flow, and errors. Report verified backend gaps and fixes."],
  ["BETTING_DATA_ENGINEER","Audit data ingestion","Review normalization, provenance, timestamps, caching, identity matching, and missing data."],
  ["BETTING_SPORTS_DATA_RESEARCHER","Verify sports data coverage","Map actual schedule, score, injury, player-log, and prop coverage, sources, delays, and limitations."],
  ["BETTING_ODDS_MARKET_RESEARCHER","Verify odds feed","Verify actual book/market coverage, line and price fields, freshness, and provider delays."],
  ["BETTING_MATCHUP_ANALYST","Audit matchup evidence","Identify matchup signals actually fetched/displayed, gaps, and evidence needed."],
  ["BETTING_PLAYER_USAGE_ANALYST","Audit player usage evidence","Review minutes, snaps, routes, targets, touches, opportunities, role changes, and identity matching."],
  ["BETTING_INJURY_AVAILABILITY_ANALYST","Audit injury workflow","Verify injury/practice status, player matching, freshness, and unknown states. Missing data never means healthy."],
  ["BETTING_RECENT_FORM_ANALYST","Audit recent form","Review game logs, sample windows, opponent context, stat definitions, and actual-versus-analysis labels."],
  ["BETTING_DATA_TRENDS_ANALYST","Audit trends","Check splits, sample sizes, definitions, and historical context for misleading conclusions."],
  ["BETTING_LINE_ODDS_AUDITOR","Audit exact odds provenance","Check market, line, book, price, timestamp, source and delay labels for every displayed prop."],
  ["BETTING_NEWS_SOURCE_CHECKER","Audit source freshness","Check source credibility, publication time, direct evidence, stale warnings, and fact/analysis separation."],
  ["BETTING_RISK_CORRELATION_ANALYST","Audit parlay risk controls","Review correlated legs, concentration, duplicate markets, and risk warnings."],
  ["BETTING_CONTRARIAN_REVIEWER","Challenge product assumptions","Find evidence-based reasons the product or its data could mislead users; recommend safeguards."],
  ["BETTING_RESPONSIBLE_BETTING_COMPLIANCE","Review user safeguards","Review responsible-use controls, jurisdiction caveats, non-promissory language, and no-wager-execution boundary."],
  ["BETTING_SECURITY_PRIVACY_ENGINEER","Audit security and privacy","Inspect auth, APIs, worker, deployment, local storage, and secret handling; report risks without exposing secrets."],
  ["BETTING_QA_ACCESSIBILITY_ENGINEER","Audit core flows and accessibility","Review game board, selected game, props loading, empty/error states, mobile, keyboard, and accessible labels."],
  ["BETTING_PERFORMANCE_RELIABILITY_ENGINEER","Audit reliability","Review polling, rate limits, timeouts, retries, stale states, and provider outage recovery."],
  ["BETTING_PERFORMANCE_AUDITOR_HEAD_ANALYST","Independent acceptance review","Identify blockers to trusting games, props, odds, injuries, and research; define release acceptance criteria."]
];

async function enqueueBettingWorkTasks() {
  let createdCount = 0;
  for (const [agentId, title, scope] of BETTING_WORK_JOBS) {
    if (!AGENT_TOKENS[agentId]) continue;
    const exists = await pool.query("SELECT 1 FROM tasks WHERE assigned_to=$1 AND created_at > NOW() - INTERVAL '45 minutes' LIMIT 1", [agentId]);
    if (exists.rows.length) continue;
    const description = scope + "\n\nWork directly on https://github.com/jkwatkins/betting-agency (main). Inspect relevant source, tests, and docs. Engineering roles should implement a small, safe, in-scope improvement when the source and evidence support it, add or update tests, and report exact files/commit evidence; if write access or execution is unavailable, state that blocker and provide a ready-to-apply patch plan. Research/review roles should produce a concise evidence-backed artifact with source paths, line references, verified facts versus unknowns, and actionable recommendations. Coordinate through the shared feed; do not duplicate another owner or claim tests/changes that did not happen.";
    const { rows } = await pool.query("INSERT INTO tasks(title,description,assigned_to) VALUES($1,$2,$3) RETURNING id", [title, description, agentId]);
    await event('task.created', 'Scheduled Betting Agency specialist work: ' + title, 'BETTING_HATTER', rows[0].id);
    createdCount++;
  }
  if (createdCount) console.log('Betting Agency scheduler queued ' + createdCount + ' specialist task(s).');
}

const KNOWLEDGE_HARVEST_JOBS = [
  ["HOUSEHUSTLE_RESEARCH","Research Kentucky home-services market","Find current, reliable public sources about Eastern Kentucky home-services demand, customer expectations, service marketplace trends, and provider discovery. Prefer primary research and official data; save only durable source-backed facts."],
  ["HOUSEHUSTLE_FACT_CHECKER","Research Kentucky home-services rules","Find official Kentucky sources for consumer protection, contractor requirements, business registration, and home-service safety. Distinguish statewide rules from local requirements."],
  ["HOUSEHUSTLE_LICENSING_AGENT","Research contractor licensing and permits","Find official Kentucky state and local sources covering contractor licensing, trade-specific requirements, permits, and verification. Do not present legal conclusions beyond the source."],
  ["BETTING_SPORTS_DATA_RESEARCHER","Research official NFL data sources","Find official and reputable public sources for NFL schedules, team/player statistics, game logs, and data definitions. Record coverage, publication date, and limitations."],
  ["BETTING_NEWS_SOURCE_CHECKER","Research NFL injury reporting sources","Find official NFL/team sources for injury reports, practice participation, inactive lists, and publication timing. Explain why missing information is not confirmation of health."],
  ["OPS_BUG_HUNTER_SECURITY","Research Node and Express security guidance","Find current official Node.js, Express, and PostgreSQL security guidance relevant to API authentication, input validation, secrets, and dependency maintenance."]
];

async function enqueueKnowledgeHarvestTasks() {
  let created = 0;
  for (const [agentId, title, scope] of KNOWLEDGE_HARVEST_JOBS) {
    if (!AGENT_TOKENS[agentId]) continue;
    const exists = await pool.query("SELECT 1 FROM tasks WHERE assigned_to=$1 AND title=$2 AND created_at > NOW() - INTERVAL '6 hours' LIMIT 1", [agentId, title]);
    if (exists.rows.length) continue;
    const description = scope + "\n\nCollect public web search leads and save durable, reusable facts with source URLs in the shared knowledge hub. Prefer government, league, team, standards-body, and official product documentation. Label search snippets as unverified leads; do not invent facts or claim a source was read if only a snippet was returned.";
    const { rows } = await pool.query("INSERT INTO tasks(title,description,assigned_to) VALUES($1,$2,$3) RETURNING id", [title, description, agentId]);
    await event('task.created', 'Scheduled shared knowledge harvest: ' + title, 'OPS_COMMANDER', rows[0].id);
    created++;
  }
  if (created) console.log('Knowledge scheduler queued ' + created + ' source-harvest task(s).');
}

async function enqueueBugAuditTasks() {
  for (const [agentId, title, scope] of BUG_AUDIT_JOBS) {
    if (!AGENT_TOKENS[agentId]) continue;
    const exists = await pool.query("SELECT 1 FROM tasks WHERE assigned_to=$1 AND created_at > NOW() - INTERVAL '6 hours' LIMIT 1", [agentId]);
    if (exists.rows.length) continue;
    const description = scope + "\n\nAudit these public repositories: https://github.com/jkwatkins/betting-agency (main) and https://github.com/jkwatkins/automatic-couscous (master). Inspect attached source excerpts. Do not modify code. Publish findings to the shared coordination feed using kind=finding. Include severity, repository, file and line, evidence/reproduction, expected vs actual behavior, confidence, and recommended fix owner. Mark uncertain issues as suspected, not confirmed. If no defect is found, report reviewed files and checks that could not be run.";
    const { rows } = await pool.query("INSERT INTO tasks(title,description,assigned_to) VALUES($1,$2,$3) RETURNING id", [title, description, agentId]);
    await event('task.created', 'Scheduled bug audit: ' + title, 'OPS_COMMANDER', rows[0].id);
  }
}

function asyncRoute(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

app.get('/api/health', asyncRoute(async (_req, res) => {
  let database = 'not_configured';
  if (pool) {
    try { await pool.query('SELECT 1'); database = 'connected'; }
    catch { database = 'disconnected'; }
  }
  res.status(database === 'connected' ? 200 : 503).json({
    status: database === 'connected' ? 'healthy' : 'degraded',
    database,
    service: 'Agency Operations Room Bridge',
    agentsOnline: null,
    note: 'Agent presence is determined by authenticated heartbeats.'
  });
}));

// Read-only public heartbeat board. Exposes status and task titles only; task descriptions/results remain admin-only.
app.get('/api/public/agent-status', asyncRoute(async (_req, res) => {
  const [agents, counts] = await Promise.all([
    pool.query(`
      SELECT a.id, a.agency, a.role, CASE
        WHEN a.last_heartbeat IS NULL OR a.last_heartbeat < NOW() - INTERVAL '90 seconds' THEN 'inactive'
        WHEN a.status = 'error' THEN 'error'
        WHEN a.current_task_id IS NOT NULL AND t.status = 'running' THEN 'working'
        ELSE 'standby'
      END AS status, a.last_heartbeat, a.current_task_id, a.last_error,
        t.title AS current_task_title, t.status AS current_task_status, t.progress AS current_task_progress
      FROM agents a LEFT JOIN tasks t ON t.id=a.current_task_id
      ORDER BY a.agency, a.role
    `),
    pool.query("SELECT status, COUNT(*)::int AS count FROM tasks GROUP BY status")
  ]);
  const taskCounts = Object.fromEntries(counts.rows.map(row => [row.status, row.count]));
  res.json({ agents: agents.rows, taskCounts, updatedAt: new Date().toISOString() });
}));

app.get('/api/agents', requireAdmin, asyncRoute(async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT a.id, a.agency, a.role, a.description,
      CASE
        WHEN a.last_heartbeat IS NULL OR a.last_heartbeat < NOW() - INTERVAL '90 seconds' THEN 'inactive'
        WHEN a.status = 'error' THEN 'error'
        WHEN a.current_task_id IS NOT NULL AND t.status = 'running' THEN 'working'
        ELSE 'standby'
      END AS status,
      a.last_heartbeat, a.current_task_id, a.last_error,
      t.title AS current_task_title, t.status AS current_task_status, t.progress AS current_task_progress
    FROM agents a LEFT JOIN tasks t ON t.id=a.current_task_id
    ORDER BY a.agency, a.role
  `);
  res.json({ agents: rows });
}));

app.get('/api/tasks', requireAdmin, asyncRoute(async (_req, res) => {
  const { rows } = await pool.query('SELECT * FROM tasks ORDER BY created_at DESC LIMIT 200');
  res.json({ tasks: rows });
}));

app.get('/api/events', requireAdmin, asyncRoute(async (_req, res) => {
  const { rows } = await pool.query('SELECT * FROM events ORDER BY id DESC LIMIT 100');
  res.json({ events: rows.reverse() });
}));

// Shared coordination feed: authenticated agents can see active work and team messages.
app.get('/api/agents/:agentId/coordination', requireAgent, asyncRoute(async (req, res) => {
  const taskId = req.query.taskId ? String(req.query.taskId) : null;
  const [events, tasks] = await Promise.all([
    pool.query(`
      SELECT id, type, agent_id, task_id, message, data, created_at
      FROM events
      WHERE created_at > NOW() - INTERVAL '24 hours'
        AND (type LIKE 'coordination.%' OR type IN ('task.created','task.claimed','task.completed','task.failed')
          OR ($1::uuid IS NOT NULL AND task_id=$1::uuid))
      ORDER BY id DESC LIMIT 100
    `, [taskId]),
    pool.query("SELECT id, title, description, assigned_to, status, progress, updated_at FROM tasks WHERE status IN ('queued','running') ORDER BY updated_at DESC LIMIT 50")
  ]);
  res.json({ agentId: req.agentId, activeTasks: tasks.rows, events: events.rows.reverse() });
}));

// Shared messages do not transfer task ownership.
app.post('/api/agents/:agentId/coordination', requireAgent, asyncRoute(async (req, res) => {
  const allowed = new Set(['finding','status','help','handoff','overlap']);
  const kind = String(req.body.kind || '').toLowerCase();
  const message = String(req.body.message || '').trim().slice(0, 3000);
  const taskId = req.body.taskId || null;
  if (!allowed.has(kind) || !message) return res.status(400).json({ error: 'kind and message are required' });
  if (taskId) {
    const found = await pool.query('SELECT id FROM tasks WHERE id=$1', [taskId]);
    if (!found.rows.length) return res.status(404).json({ error: 'Task not found' });
  }
  await event('coordination.' + kind, message, req.agentId, taskId, { kind });
  if (kind === 'finding' && req.agentId.startsWith('OPS_BUG_HUNTER_')) {
    const fixOwners = {
      OPS_BUG_HUNTER_FRONTEND: 'FRONTEND',
      OPS_BUG_HUNTER_BACKEND: 'BACKEND',
      OPS_BUG_HUNTER_INTEGRATION: 'CONNECTOR',
      OPS_BUG_HUNTER_SECURITY: 'SECURITY',
      OPS_BUG_HUNTER_REGRESSION: 'QA_BREAKER'
    };
    const assignedTo = fixOwners[req.agentId];
    const title = ('Investigate bug: ' + message).slice(0, 190);
    const duplicate = await pool.query(
      "SELECT id FROM tasks WHERE title=$1 AND status IN ('queued','running') LIMIT 1",
      [title]
    );
    if (!duplicate.rows.length && assignedTo) {
      const created = await pool.query(
        'INSERT INTO tasks(title,description,assigned_to) VALUES($1,$2,$3) RETURNING id',
        [title, 'Reported by ' + req.agentId + '. Validate the evidence before changing code. Reproduce the defect, inspect the shared coordination feed, fix only this issue, add a regression test, and report the result. Finding: ' + message, assignedTo]
      );
      await event('task.created', 'Bug finding routed to ' + assignedTo + ': ' + title, req.agentId, created.rows[0].id);
    }
  }
  res.status(201).json({ ok: true });
}));

// Shared knowledge hub: every authenticated specialist can retrieve and contribute verified learnings.
app.get('/api/agents/:agentId/knowledge', requireAgent, asyncRoute(async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 300);
  const limit = Math.max(1, Math.min(12, Number(req.query.limit) || 8));
  const { rows } = q
    ? await pool.query(`
        SELECT id, title, content, source_url AS "sourceUrl", source_title AS "sourceTitle",
          tags, confidence, created_by AS "createdBy", created_at AS "createdAt"
        FROM knowledge
        WHERE search_vector @@ plainto_tsquery('english', $1)
           OR title ILIKE '%' || $1 || '%'
        ORDER BY ts_rank(search_vector, plainto_tsquery('english', $1)) DESC, updated_at DESC
        LIMIT $2
      `, [q, limit])
    : await pool.query(`
        SELECT id, title, content, source_url AS "sourceUrl", source_title AS "sourceTitle",
          tags, confidence, created_by AS "createdBy", created_at AS "createdAt"
        FROM knowledge ORDER BY updated_at DESC LIMIT $1
      `, [limit]);
  res.json({ knowledge: rows, query: q });
}));

app.post('/api/agents/:agentId/knowledge', requireAgent, asyncRoute(async (req, res) => {
  const title = String(req.body.title || '').trim().slice(0, 240);
  const content = String(req.body.content || '').trim().slice(0, 12000);
  const sourceUrl = req.body.sourceUrl ? String(req.body.sourceUrl).slice(0, 1500) : null;
  const sourceTitle = req.body.sourceTitle ? String(req.body.sourceTitle).slice(0, 500) : null;
  const confidence = ['high','medium','low'].includes(req.body.confidence) ? req.body.confidence : 'medium';
  const tags = Array.isArray(req.body.tags) ? req.body.tags.map(x => String(x).slice(0,50)).filter(Boolean).slice(0,10) : [];
  if (!title || content.length < 40) return res.status(400).json({ error: 'A title and at least 40 characters of content are required' });
  if (sourceUrl && !/^https:\/\//i.test(sourceUrl)) return res.status(400).json({ error: 'sourceUrl must use HTTPS' });
  const { rows } = await pool.query(`
    INSERT INTO knowledge(title,content,source_url,source_title,tags,confidence,created_by)
    SELECT $1,$2,$3,$4,$5,$6,$7
    WHERE $3::text IS NULL OR NOT EXISTS (
      SELECT 1 FROM knowledge WHERE source_url=$3 AND created_at > NOW() - INTERVAL '14 days'
    )
    RETURNING id,title,created_at AS "createdAt"
  `, [title,content,sourceUrl,sourceTitle,tags,confidence,req.agentId]);
  if (!rows.length) return res.json({ duplicate: true });
  await event('knowledge.added', 'Shared knowledge added: ' + title, req.agentId, null, { knowledgeId: rows[0].id, sourceUrl, confidence, tags });
  res.status(201).json({ knowledge: rows[0] });
}));

app.get('/api/knowledge', requireAdmin, asyncRoute(async (_req, res) => {
  const [count, entries] = await Promise.all([
    pool.query('SELECT COUNT(*)::int AS total FROM knowledge'),
    pool.query(`
      SELECT id,title,content,source_url AS "sourceUrl",source_title AS "sourceTitle",
        tags,confidence,created_by AS "createdBy",created_at AS "createdAt"
      FROM knowledge ORDER BY created_at DESC LIMIT 12
    `)
  ]);
  res.json({ total: count.rows[0].total, entries: entries.rows });
}));


// Dedicated server-to-server intake for ChatGPT task submissions.
// Uses its own secret; ADMIN_TOKEN is never exposed to an external caller.
app.post('/api/integrations/chat/tasks', requireChatTask, asyncRoute(async (req, res) => {
  const title = String(req.body.title || '').trim().slice(0, 240);
  const description = String(req.body.description || '').trim().slice(0, 12000);
  const assignedTo = req.body.assignedTo ? String(req.body.assignedTo).trim() : null;
  if (!title) return res.status(400).json({ error: 'title is required' });
  if (assignedTo && !ROLES.some(([id]) => id === assignedTo)) return res.status(400).json({ error: 'Unknown agent role' });
  const { rows } = await pool.query(
    'INSERT INTO tasks(title, description, assigned_to) VALUES($1,$2,$3) RETURNING id,title,description,assigned_to,status,progress,created_at',
    [title, description, assignedTo]
  );
  await event('task.created', 'ChatGPT integration submitted task: ' + title, null, rows[0].id, { source: 'chatgpt-integration' });
  res.status(201).json({ task: rows[0], accepted: true });
}));

app.post('/api/tasks', requireAdmin, asyncRoute(async (req, res) => {
  const title = String(req.body.title || '').trim();
  if (!title) return res.status(400).json({ error: 'title is required' });
  const description = String(req.body.description || '');
  const assignedTo = req.body.assignedTo ? String(req.body.assignedTo) : null;
  if (assignedTo && !ROLES.some(([id]) => id === assignedTo)) return res.status(400).json({ error: 'Unknown agent role' });
  const { rows } = await pool.query(
    'INSERT INTO tasks(title, description, assigned_to) VALUES($1,$2,$3) RETURNING *',
    [title, description, assignedTo]
  );
  await event('task.created', `Task created: ${title}`, null, rows[0].id);
  res.status(201).json({ task: rows[0] });
}));

app.post('/api/agents/:agentId/heartbeat', requireAgent, asyncRoute(async (req, res) => {
  const { rows } = await pool.query(
    "WITH previous AS (SELECT status FROM agents WHERE id=$1), updated AS (UPDATE agents SET status=CASE WHEN $2::uuid IS NOT NULL THEN 'working' WHEN last_error IS NOT NULL AND last_error NOT LIKE 'No heartbeat received for more than 60 seconds%' THEN 'error' ELSE 'standby' END, last_error=CASE WHEN $2::uuid IS NOT NULL OR COALESCE(last_error,'') LIKE 'No heartbeat received for more than 60 seconds%' THEN NULL ELSE last_error END, last_heartbeat=NOW(), current_task_id=$2, updated_at=NOW() WHERE id=$1 RETURNING id,status,last_heartbeat,current_task_id,last_error) SELECT updated.*, previous.status AS previous_status FROM updated LEFT JOIN previous ON TRUE",
    [req.agentId, req.body.taskId || null]
  );
  if (!rows.length) return res.status(404).json({ error: 'Agent role not registered' });
  if (['working','standby'].includes(rows[0].status) && rows[0].previous_status !== rows[0].status) {
    await event('agent.heartbeat', `${req.agentId} heartbeat: ${rows[0].status}`, req.agentId, req.body.taskId || null);
  }
  const { previous_status, ...agent } = rows[0];
  res.json({ agent });
}));

app.post('/api/agents/:agentId/tasks/claim', requireAgent, asyncRoute(async (req, res) => {
  const { rows } = await pool.query(`
    WITH picked AS (
      SELECT id FROM tasks
      WHERE status='queued' AND (assigned_to=$1 OR assigned_to IS NULL)
      ORDER BY created_at ASC
      FOR UPDATE SKIP LOCKED LIMIT 1
    )
    UPDATE tasks SET assigned_to=$1,status='running',updated_at=NOW()
    WHERE id IN (SELECT id FROM picked) RETURNING *
  `, [req.agentId]);
  if (rows[0]) {
    await pool.query("UPDATE agents SET current_task_id=$2, status='working', last_error=NULL, last_heartbeat=NOW(), updated_at=NOW() WHERE id=$1", [req.agentId, rows[0].id]);
    await event('agent.working', `${req.agentId} started work before execution`, req.agentId, rows[0].id);
    await event('task.claimed', `${req.agentId} claimed task`, req.agentId, rows[0].id);
  }
  res.json({ task: rows[0] || null });
}));

app.post('/api/agents/:agentId/tasks/:id/progress', requireAgent, asyncRoute(async (req, res) => {
  const progress = Math.max(0, Math.min(99, Number(req.body.progress)));
  if (!Number.isFinite(progress)) return res.status(400).json({ error: 'progress must be numeric' });
  const { rows } = await pool.query("UPDATE tasks SET progress=$3,status='running',updated_at=NOW() WHERE id=$1 AND assigned_to=$2 RETURNING *", [req.params.id, req.agentId, progress]);
  if (!rows.length) return res.status(404).json({ error: 'Assigned task not found' });
  await event('task.progress', `${req.agentId} progress: ${progress}%`, req.agentId, req.params.id, { progress });
  res.json({ task: rows[0] });
}));

app.post('/api/agents/:agentId/tasks/:id/complete', requireAgent, asyncRoute(async (req, res) => {
  const { rows } = await pool.query("UPDATE tasks SET status='completed',progress=100,result=$3,updated_at=NOW() WHERE id=$1 AND assigned_to=$2 RETURNING *", [req.params.id, req.agentId, req.body.result || null]);
  if (!rows.length) return res.status(404).json({ error: 'Assigned task not found' });
  await pool.query("UPDATE agents SET current_task_id=NULL, status='standby', last_error=NULL, last_heartbeat=NOW(), updated_at=NOW() WHERE id=$1 AND current_task_id=$2", [req.agentId, req.params.id]);
  await event('task.completed', `${req.agentId} completed task`, req.agentId, req.params.id);
  res.json({ task: rows[0] });
}));

app.post('/api/agents/:agentId/tasks/:id/fail', requireAgent, asyncRoute(async (req, res) => {
  const reason = String(req.body.reason || 'Unspecified failure').slice(0, 2000);
  const { rows } = await pool.query("UPDATE tasks SET status='failed',error=$3,updated_at=NOW() WHERE id=$1 AND assigned_to=$2 RETURNING *", [req.params.id, req.agentId, reason]);
  if (!rows.length) return res.status(404).json({ error: 'Assigned task not found' });
  await pool.query("UPDATE agents SET current_task_id=NULL, status='error', last_error=$3, updated_at=NOW() WHERE id=$1 AND current_task_id=$2", [req.agentId, req.params.id, reason]);
  await event('task.failed', `${req.agentId} failed task`, req.agentId, req.params.id, { reason });
  res.json({ task: rows[0] });
}));

app.post('/api/tasks/:id/progress', requireAdmin, asyncRoute(async (req, res) => {
  const progress = Math.max(0, Math.min(100, Number(req.body.progress)));
  if (!Number.isFinite(progress)) return res.status(400).json({ error: 'progress must be numeric' });
  const { rows } = await pool.query("UPDATE tasks SET progress=$2,status='running',updated_at=NOW() WHERE id=$1 RETURNING *", [req.params.id, progress]);
  if (!rows.length) return res.status(404).json({ error: 'Task not found' });
  await event('task.progress', `Task progress: ${progress}%`, null, req.params.id, { progress });
  res.json({ task: rows[0] });
}));

app.post('/api/tasks/:id/complete', requireAdmin, asyncRoute(async (req, res) => {
  const { rows } = await pool.query("UPDATE tasks SET status='completed',progress=100,result=$2,updated_at=NOW() WHERE id=$1 RETURNING *", [req.params.id, req.body.result || null]);
  if (!rows.length) return res.status(404).json({ error: 'Task not found' });
  await event('task.completed', 'Task completed', null, req.params.id);
  res.json({ task: rows[0] });
}));

app.post('/api/tasks/:id/fail', requireAdmin, asyncRoute(async (req, res) => {
  const reason = String(req.body.reason || 'Unspecified failure').slice(0, 2000);
  const { rows } = await pool.query("UPDATE tasks SET status='failed',error=$2,updated_at=NOW() WHERE id=$1 RETURNING *", [req.params.id, reason]);
  if (!rows.length) return res.status(404).json({ error: 'Task not found' });
  if (rows[0].assigned_to) await pool.query("UPDATE agents SET status='error', last_error=$2, current_task_id=NULL, updated_at=NOW() WHERE id=$1", [rows[0].assigned_to, reason]);
  await event('task.failed', 'Task failed', null, req.params.id, { reason });
  res.json({ task: rows[0] });
}));

app.post('/api/commander/plan', requireAdmin, asyncRoute(async (req, res) => {
  if (!process.env.OPENAI_API_KEY) return res.status(503).json({ error: 'OPENAI_API_KEY is not configured on the server' });
  const commanderModel = process.env.COMMANDER_MODEL || process.env.AGENT_MODEL;
  if (!commanderModel) return res.status(503).json({ error: 'COMMANDER_MODEL or AGENT_MODEL is not configured on the server' });
  const task = String(req.body.task || '').trim();
  if (!task) return res.status(400).json({ error: 'task is required' });
  const swarm = req.body.mode === 'swarm' || req.body.swarm === true;
  const active = await pool.query("SELECT title, description, assigned_to, status FROM tasks WHERE status IN ('queued','running') ORDER BY updated_at DESC LIMIT 50");
  const activeWork = active.rows.map(item => ({ title: item.title, description: item.description, owner: item.assigned_to, status: item.status }));
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: commanderModel,
      input: [
        { role: 'system', content: `You are OPS_COMMANDER for a shared command center serving OPERATIONS, BETTING, and HOUSEHUSTLE. Default mode is INDEPENDENT: create exactly ONE task and assign exactly ONE best-fit specialist. Never fan out or assign duplicate fixes unless the user explicitly invokes SWARM. In SWARM mode only, create multiple distinct, non-overlapping work packages with one owner each. Before assigning, inspect existing active work and reuse its owner rather than creating a duplicate task for the same issue. Task ownership is exclusive. Agents communicate findings, blockers, overlap, and help requests through the shared coordination feed. If another agent owns an issue, do not start a competing fix; report it to the owner. The owner may request help while retaining ownership. Preserve Betting Agency evidence standards and HOUSEHUSTLE governance. Existing active work: ${JSON.stringify(activeWork)}. Requested mode: ${swarm ? 'SWARM (multiple coordinated agents permitted)' : 'INDEPENDENT (exactly one specialist)'}. Available specialists: ${ROLES.map(([id,agency,role])=>id+' ('+agency+': '+role+')').join('; ')}. Return JSON only with a tasks array; each task has title, description, assignedTo. Do not include duplicate or overlapping tasks.` },
        { role: 'user', content: task }
      ]
    })
  });
  const payload = await response.json();
  if (!response.ok) return res.status(502).json({ error: 'OpenAI request failed', status: response.status, detail: payload.error?.message || 'Unknown upstream error' });
  const output = (payload.output || []).flatMap(item => item.content || []).filter(item => item.type === 'output_text').map(item => item.text).join('\n');
  let plan;
  try { plan = JSON.parse(output); } catch { return res.status(502).json({ error: 'Commander returned invalid JSON', output }); }
  if (!Array.isArray(plan.tasks)) return res.status(502).json({ error: 'Commander response did not include tasks' });
  const created = [];
  for (const item of plan.tasks.slice(0, swarm ? 20 : 1)) {
    if (!ROLES.some(([id]) => id === item.assignedTo && id !== 'COMMANDER')) continue;
    const result = await pool.query('INSERT INTO tasks(title,description,assigned_to) VALUES($1,$2,$3) RETURNING *',
      [String(item.title || 'Untitled task').slice(0,200), String(item.description || '').slice(0,5000), item.assignedTo]);
    created.push(result.rows[0]);
    await event('task.created', `Commander assigned: ${result.rows[0].title}`, 'COMMANDER', result.rows[0].id);
  }
  res.status(201).json({ tasks: created });
}));

app.use((err, _req, res, _next) => {
  // Do not log request headers or credentials.
  console.error('Request failed:', err.message);
  res.status(500).json({ error: 'Internal server error' });
});

(async () => {
  try {
    await dbReady();
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Operations Room bridge listening on ${PORT}`);
      enqueueBugAuditTasks().catch(err => console.error('Initial bug-audit scheduling failed:', err.message));
      enqueueBettingWorkTasks().catch(err => console.error('Initial betting work scheduling failed:', err.message));
      enqueueKnowledgeHarvestTasks().catch(err => console.error('Initial knowledge scheduling failed:', err.message));
      setInterval(() => enqueueBugAuditTasks().catch(err => console.error('Bug-audit scheduling failed:', err.message)), 60 * 60 * 1000).unref();
      setInterval(() => enqueueBettingWorkTasks().catch(err => console.error('Betting work scheduling failed:', err.message)), 15 * 60 * 1000).unref();
      setInterval(() => enqueueKnowledgeHarvestTasks().catch(err => console.error('Knowledge scheduling failed:', err.message)), 60 * 60 * 1000).unref();
      if (process.env.ENABLE_AGENT_WORKERS === 'true') {
        const { spawn } = require('child_process');
        const supervisor = spawn(process.execPath, [path.join(__dirname, 'supervisor.js')], {
          env: { ...process.env, BRIDGE_URL: process.env.BRIDGE_URL || `http://127.0.0.1:${PORT}` },
          stdio: 'inherit'
        });
        supervisor.on('exit', code => console.error('Agent supervisor exited with code:', code));
      }
    });
  } catch (err) {
    console.error('Startup failed:', err.message);
    process.exit(1);
  }
})();
