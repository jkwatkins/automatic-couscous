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
const OPS_BRIDGE_TOKEN = process.env.OPS_BRIDGE_TOKEN || '';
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
function requireBridge(req, res, next) {
  if (!safeEqual(bearer(req), OPS_BRIDGE_TOKEN)) return res.status(401).json({ error: 'Unauthorized integration' });
  next();
}
function requireAgent(req, res, next) {
  const id = String(req.params.agentId || req.body.agentId || '');
  const expected = AGENT_TOKENS[id];
  if (!expected || !safeEqual(bearer(req), expected)) return res.status(401).json({ error: 'Unauthorized agent' });
  req.agentId = id;
  next();
}
async function recoverInterruptedTasks() {
  const { rows } = await pool.query("UPDATE tasks SET status='queued', progress=0, updated_at=NOW() WHERE status='running' RETURNING id,title,assigned_to");
  if (!rows.length) return;
  await pool.query("UPDATE agents SET status='standby', current_task_id=NULL, last_error=NULL, updated_at=NOW() WHERE current_task_id IS NOT NULL");
  for (const task of rows) {
    await event('task.requeued', 'Requeued after Operations Room worker restart: ' + task.title, 'OPS_COMMANDER', task.id);
  }
  console.log('Requeued ' + rows.length + ' interrupted task(s) after bridge restart.');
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
  await pool.query('ALTER TABLE tasks ADD COLUMN IF NOT EXISTS source_app TEXT');
  await pool.query('ALTER TABLE tasks ADD COLUMN IF NOT EXISTS source_run_id TEXT');
  await pool.query('CREATE UNIQUE INDEX IF NOT EXISTS tasks_source_run_agent_unique ON tasks(source_run_id, assigned_to) WHERE source_run_id IS NOT NULL');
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
  ["OPS_BUG_HUNTER_FRONTEND","Operations Room 3D camera frontend audit","Audit the Operations Room 3D Camera view only: camera switching, room grouping, canvas rendering, live refresh, mobile layout, and accurate working/standby/error display."],
  ["OPS_BUG_HUNTER_BACKEND","Operations Room heartbeat and task API audit","Audit the Operations Room bridge API only: agent heartbeats, current_task_id, task claim/progress/complete/fail routes, status SQL, and stale/error handling."],
  ["OPS_BUG_HUNTER_INTEGRATION","Operations Room Cloudflare integration audit","Audit the Operations Room supervisor, worker loops, Cloudflare Workers AI endpoint/model configuration, token handling, rate limits, and provider failures."],
  ["OPS_BUG_HUNTER_SECURITY","Operations Room security audit","Audit Operations Room authentication, public status data exposure, agent token isolation, admin routes, and secret handling. Never print secret values."],
  ["OPS_BUG_HUNTER_REGRESSION","Operations Room deployment and regression audit","Audit the Operations Room deployment, startup scheduler, worker startup, task queue, camera status flow, and tests for regressions."]
];

const OPS_ROOM_FOLLOWUP_JOBS = [
  ["EDGE","Operations Room Cloudflare inference smoke test","Verify that the currently configured Cloudflare model returns a real chat completion after the model change. Report the exact successful/failed runtime evidence and free-tier quota caveats; never expose token values."],
  ["QA_BREAKER","Operations Room 3D camera end-to-end retest","Retest the updated Operations-default 3D camera, live agent status count, task transitions, and mobile interaction. Separate source checks from live tests and report evidence."],
  ["OPS_BUG_HUNTER_FRONTEND","Operations Room camera post-fix regression audit","Re-audit the updated 3D Camera Room after the default-camera and working-count changes. Verify rendering logic and accurate working/standby/error states from source."],
  ["OPS_BUG_HUNTER_INTEGRATION","Operations Room agent swarm integration retest","Verify the latest deployment starts all registered agent loops, requeues interrupted work, and feeds current task heartbeats into the public camera status endpoint."],
  ["OPS_BUG_HUNTER_SECURITY","Operations Room recovery security retest","Review the latest task-recovery and status changes for auth boundaries, task ownership, and accidental exposure of secrets or admin-only task data."],
  ["NOVA","Operations Room recovery second-pass triage","Reconcile the latest Operations agent statuses and shared findings. Identify any remaining idle or stale Operations identity and specify the exact blocker preventing it from appearing as working."],
  ["AGENT_ENGINEER","Operations worker restart and heartbeat retest","Retest supervisor worker startup, task requeue after restart, heartbeat freshness, and completion cleanup for the Operations agents. Report verified live evidence."],
  ["BACKEND","Operations public status payload retest","Verify the backend status payload accurately reflects the current task id, running status, heartbeat age, and error state for each Operations identity."],
  ["BRIDGE_ENGINEER","Operations task queue second-pass validation","Retest queue claiming and exclusive ownership after the latest restart. Check that every registered Operations identity can reclaim its own interrupted task and publish events."],
  ["FRONTEND","Operations camera live-count second-pass test","Verify the Operations camera is selected by default and its live count matches working, standby, and inactive/error agent states. Report any UI/data mismatch."],
  ["OPS_BUG_HUNTER_REGRESSION","Operations Room full recovery regression retest","Run a final source/runtime regression audit of all Operations agents, Cloudflare inference, task recovery, heartbeat updates, and 3D camera working counts. Report only evidence-backed results."],

  ["CONNECTOR","Operations bridge identity and heartbeat final retest","Verify the CONNECTOR identity has a fresh heartbeat and a distinct task, and retest token-to-agent mapping, task claim ownership, and bridge connectivity after the latest restart."],
  ["OPS_BUG_HUNTER_FRONTEND","Operations 3D camera final live-status regression","Perform a final regression check of the Operations camera default, live status counts, agent-to-room mapping, and working/standby/error presentation."],
  ["OPS_BUG_HUNTER_REGRESSION","Operations full-swarm final regression pass","Verify every Operations identity is either actively working or has a completed task, and that task restart recovery does not strand work or create duplicate ownership."],
  ["SECURITY","Operations live-status access-control final retest","Verify public camera status reveals only safe agent presence and task titles, while admin-only task details, findings, and secrets remain protected."],

  ["FRONTEND","Operations camera final display verification","Perform a final live UI pass on the Operations camera: verify it opens by default, live counts update, and each agent's workstation reflects actual task and heartbeat state."],
  ["OPS_BUG_HUNTER_FRONTEND","Operations 3D room final visual defect sweep","Run a final focused visual defect sweep of the Operations 3D room after all task-queue and status-count changes. Report only reproducible defects with source evidence."],

];

const OPS_ROOM_WORK_JOBS = [
  ["OPS_COMMANDER","Coordinate Operations Room recovery","Coordinate all Operations specialists on the 3D Camera Room showing no active workers. Read shared findings, identify the verified root cause, prevent duplicate work, and publish a concise owner-by-owner recovery plan. Do not claim a fix without live evidence."],
  ["NOVA","Operations Room live-status triage","Trace the end-to-end status path from agent token registration to heartbeat, running task, public status endpoint, and 3D Camera Room. Report exactly where a worker can appear online but not working."],
  ["FORGE","Operations Room code-path review","Inspect supplied Operations Room source excerpts and map the concrete code changes needed to make all Operations bots receive distinct work and show truthful live activity. Do not edit files; report file/line evidence."],
  ["EDGE","Cloudflare model and inference verification","Verify the configured Workers AI model identifier against current Cloudflare documentation, confirm the OpenAI-compatible chat-completions contract, and explain any rate/quota constraints. Use runtime error evidence."],
  ["SENTINEL","Operations Room status integrity review","Verify that working/standby/error labels are truthful, heartbeat freshness is respected, and no registered bot is falsely shown as working without a running task. Identify any misleading states."],
  ["ARCHITECT","3D Camera Room architecture audit","Trace the mapping from agent agency to camera room, live agent payload to 3D workstation state, and camera refresh lifecycle. Recommend the smallest reliable architecture correction."],
  ["FRONTEND","3D Camera Room frontend audit","Inspect the camera-room rendering and refresh source. Identify concrete reasons the Operations room can show agents standing by or no activity, and propose a minimal UI fix with source evidence."],
  ["BACKEND","Bridge heartbeat and task-state audit","Inspect server routes and SQL for agent heartbeat, task claim, progress, completion, failure, and public status. Report why Operations bots may not transition to working."],
  ["CONNECTOR","Bridge-to-worker connectivity audit","Trace each Operations agent token identity, bridge URL, auth headers, claim endpoint, and heartbeat calls. Identify any missing or mismatched connection."],
  ["AGENT_ENGINEER","Operations worker execution audit","Inspect supervisor startup and each worker loop. Verify all Operations identities start, claim only their own tasks, call Cloudflare, publish progress, and clear task state after completion/failure."],
  ["SECURITY","Operations status endpoint security review","Review public heartbeat endpoint and authenticated task/coordination routes. Confirm the camera can read status without leaking admin-only task details or provider credentials."],
  ["QA_BREAKER","Operations Room end-to-end reproduction","Define and run what can be verified from source/runtime: worker online, task queued, task claimed, heartbeat marked working, 3D camera updated, task completed, and return to standby. Report each untestable step."],
  ["DEPLOYMENT","Operations Room release verification","Check the latest Railway deployment, runtime startup, model variables by name only, replica health, and post-deploy logs. Report whether the deployed version is actually running the repaired model."],
  ["BRIDGE_ENGINEER","Operations task queue and heartbeat repair review","Inspect queue claiming, exclusive ownership, heartbeat timing, task status transitions, and event creation. Identify queue starvation or stale current_task_id conditions."],
  ["COMMANDER","Independent Operations recovery review","Independently review the Operations Room recovery work and identify missing dependencies, conflicting assignments, or a simpler way to get every Operations identity visibly active without fabricating activity."]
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
    const exists = await pool.query("SELECT 1 FROM tasks WHERE assigned_to=$1 AND (status IN ('queued','running') OR ((status='completed' OR status='failed') AND created_at > NOW() - INTERVAL '6 hours')) LIMIT 1", [agentId]);
    if (exists.rows.length) continue;
    const description = scope + "\n\nAudit only the Agency Operations Room repository: https://github.com/jkwatkins/automatic-couscous (master). Inspect the supplied source excerpts. Do not modify code. Publish every verified finding to the shared coordination feed using kind=finding. Include severity, file and line, evidence/reproduction, expected vs actual behavior, confidence, and recommended fix owner. Mark uncertain issues as suspected, not confirmed. If no defect is found, report reviewed files and checks that could not be run.";
    const { rows } = await pool.query("INSERT INTO tasks(title,description,assigned_to) VALUES($1,$2,$3) RETURNING id", [title, description, agentId]);
    await event('task.created', 'Scheduled Operations Room bug audit: ' + title, 'OPS_COMMANDER', rows[0].id);
  }
}

async function enqueueOperationsRoomTasks() {
  for (const [agentId, title, scope] of OPS_ROOM_WORK_JOBS) {
    if (!AGENT_TOKENS[agentId]) continue;
    const exists = await pool.query("SELECT 1 FROM tasks WHERE assigned_to=$1 AND (status IN ('queued','running') OR ((status='completed' OR status='failed') AND created_at > NOW() - INTERVAL '6 hours')) LIMIT 1", [agentId]);
    if (exists.rows.length) continue;
    const description = scope + "\n\nThis task is specifically about the Agency Operations Room 3D Camera Room and its real agent activity. Inspect the supplied source excerpts and the live runtime evidence. Do not edit code or duplicate another owner's work. Publish findings, blockers, and next actions to the shared coordination feed. Cite exact repository file paths and line numbers where possible. Distinguish source-verified facts from assumptions. Do not claim a test passed unless it was actually run.";
    const { rows } = await pool.query("INSERT INTO tasks(title,description,assigned_to) VALUES($1,$2,$3) RETURNING id", [title, description, agentId]);
    await event('task.created', 'Assigned Operations Room recovery work: ' + title, 'OPS_COMMANDER', rows[0].id);
  }
}
async function enqueueOperationsRoomFollowups() {
  for (const [agentId, title, scope] of OPS_ROOM_FOLLOWUP_JOBS) {
    if (!AGENT_TOKENS[agentId]) continue;
    const active = await pool.query("SELECT 1 FROM tasks WHERE assigned_to=$1 AND status IN ('queued','running') LIMIT 1", [agentId]);
    if (active.rows.length) continue;
    const recent = await pool.query("SELECT 1 FROM tasks WHERE assigned_to=$1 AND title=$2 AND (status IN ('queued','running') OR ((status='completed' OR status='failed') AND created_at > NOW() - INTERVAL '6 hours')) LIMIT 1", [agentId, title]);
    if (recent.rows.length) continue;
    const description = scope + "\n\nThis is a second-pass recovery task for the Agency Operations Room. Inspect current source excerpts and runtime evidence. Publish findings to the shared coordination feed. Do not modify code or expose credentials. State clearly whether the task was actually executed against the live deployment or only reviewed from source.";
    const { rows } = await pool.query("INSERT INTO tasks(title,description,assigned_to) VALUES($1,$2,$3) RETURNING id", [title, description, agentId]);
    await event('task.created', 'Scheduled Operations Room follow-up: ' + title, 'OPS_COMMANDER', rows[0].id);
  }
}


// Focused cross-team swarm: every Operations specialist audits the Betting agents' heartbeat path.
const BETTING_HEARTBEAT_SWARM_JOBS = [
  ...OPS_ROOM_WORK_JOBS.map(([agentId, , scope]) => [agentId, "Betting heartbeat swarm: " + agentId, scope]),
  ...BUG_AUDIT_JOBS.map(([agentId, , scope]) => [agentId, "Betting heartbeat swarm: " + agentId, scope])
];

async function enqueueBettingHeartbeatSwarmTasks() {
  let created = 0;
  for (const [agentId, title, roleScope] of BETTING_HEARTBEAT_SWARM_JOBS) {
    if (!AGENT_TOKENS[agentId]) continue;
    const recent = await pool.query(
      "SELECT 1 FROM tasks WHERE assigned_to=$1 AND title=$2 AND created_at > NOW() - INTERVAL '24 hours' LIMIT 1",
      [agentId, title]
    );
    if (recent.rows.length) continue;
    const description = roleScope +
      "\\n\\nMEGA-SWARM OBJECTIVE: Diagnose and repair the Betting Agency agents' live heartbeat reporting into the Agency Operations Room. Trace the full lifecycle across jkwatkins/automatic-couscous (master) and jkwatkins/betting-agency (main): supervisor start, task claim, immediate heartbeat, long-running work, progress, completion/failure, public status payload, and BETTING 3D camera rendering. The key acceptance rule is that an agent must appear WORKING promptly after its task is claimed and remain WORKING while it is genuinely processing, including slow source collection, queued model inference, retries, and long API calls; it must return to standby only after completion. Audit the current implementation and the new heartbeat ticker. Do not fake activity or weaken stale-heartbeat detection. Coordinate findings through the shared feed; do not edit files in this audit swarm. Provide exact file/line evidence, reproduction, severity, and one recommended owner for any defect. Distinguish verified runtime evidence from source-only analysis.";
    const { rows } = await pool.query(
      "INSERT INTO tasks(title,description,assigned_to) VALUES($1,$2,$3) RETURNING id",
      [title, description, agentId]
    );
    await event('task.created', 'Started Betting heartbeat mega-swarm: ' + title, 'OPS_COMMANDER', rows[0].id);
    created++;
  }
  if (created) console.log('Betting heartbeat mega-swarm queued ' + created + ' Operations specialist task(s).');
}


// Focused debugger assignments for the newly deployed cross-site agent bridge.
const BETTING_BRIDGE_AUDIT_JOBS = [
  ["OPS_BUG_HUNTER_FRONTEND", "Betting bridge frontend regression audit", "Audit the Betting Agency on-demand validator results panel and Operations Room status display. Verify the UI reports bridge success versus local-only checks accurately, does not imply autonomous AI work, and remains usable on mobile."],
  ["OPS_BUG_HUNTER_BACKEND", "Betting bridge database and lifecycle audit", "Audit the Operations Room integration endpoints and PostgreSQL migrations for task start/completion, result persistence, event history, idempotency, transaction safety, and truthful agent status transitions."],
  ["OPS_BUG_HUNTER_INTEGRATION", "Betting bridge cross-service integration audit", "Trace the Betting Agency Cloudflare Worker POST /api/agents/run flow into the Operations Room bridge. Verify request/response shapes, IDs, run correlation, auth configuration, timeout/failure handling, and deployed source versions."],
  ["OPS_BUG_HUNTER_SECURITY", "Betting bridge authentication and data security audit", "Review the shared bridge token boundary, bearer validation, input bounds, JSON result storage, public status exposure, and secret-handling. Never print or request secret values; report concrete vulnerabilities only."],
  ["OPS_BUG_HUNTER_REGRESSION", "Betting bridge deployment and regression audit", "Review both repositories' latest commits and deployment workflows. Verify Cloudflare tests/deployment and Railway bridge deployment, identify missing integration tests, and propose a minimal end-to-end regression test." ]
];
async function enqueueBettingBridgeAuditTasks() {
  let created = 0;
  for (const [agentId, title, scope] of BETTING_BRIDGE_AUDIT_JOBS) {
    if (!AGENT_TOKENS[agentId]) continue;
    const recent = await pool.query("SELECT 1 FROM tasks WHERE assigned_to=$1 AND title=$2 AND created_at > NOW() - INTERVAL '24 hours' LIMIT 1", [agentId, title]);
    if (recent.rows.length) continue;
    const description = scope + "\\n\\nInspect https://github.com/jkwatkins/automatic-couscous (master) and https://github.com/jkwatkins/betting-agency (main). This is a focused independent audit of the shared Betting bridge integration. Do not edit code. Publish only reproducible, source-backed findings to the shared coordination feed; separate deployed/runtime evidence from source inspection. If no defect is found, report what was checked and what could not be tested.";
    const { rows } = await pool.query("INSERT INTO tasks(title,description,assigned_to) VALUES($1,$2,$3) RETURNING id", [title, description, agentId]);
    await event('task.created', 'Queued focused Betting bridge debugger audit: ' + title, 'OPS_COMMANDER', rows[0].id);
    created++;
  }
  if (created) console.log('Betting bridge debugger swarm queued ' + created + ' focused audit task(s).');
}

// Competitor-review research assignments use existing authenticated Betting specialists; no fake identities or extra paid services.
const BETTING_COMPETITOR_REVIEW_JOBS = [
  ["BETTING_HATTER", "Coordinate betting AI competitor review", "Coordinate a five-agent review of competing sports-betting research products. Ensure each specialist uses distinct evidence, source URLs, publication dates, and a consistent comparison framework. Consolidate verified findings, unknowns, and product opportunities for Betting Agency."],
  ["BETTING_PRODUCT_ARCHITECT", "Benchmark competitor betting AI features", "Research public feature documentation for competing sports-betting AI products. Compare live/upcoming game discovery, player-prop breadth, odds/book coverage, injury/news context, evidence explanations, saved picks, mobile UX, and transparency. Record direct source URLs and dates; distinguish advertised features from independently verified behavior."],
  ["BETTING_NEWS_SOURCE_CHECKER", "Analyze competitor betting AI user reviews", "Research public user reviews and community discussions about competing betting AI products. Summarize recurring positive and negative themes, review dates, sample limitations, possible incentives, and source credibility. Prefer original review pages and Reddit discussions; do not present anecdotes as verified product facts."],
  ["BETTING_CONTRARIAN_REVIEWER", "Find competitor betting AI failure patterns", "Independently investigate critical reviews and complaints about competing betting AI products: stale odds, missing props, inaccurate injury data, opaque reasoning, subscription traps, poor support, and misleading performance claims. Verify each theme with multiple independent sources where possible and include counterevidence."],
  ["BETTING_PERFORMANCE_AUDITOR_HEAD_ANALYST", "Build evidence-backed betting AI competitor matrix", "Produce a source-backed comparison matrix of competing betting AI products using the other specialist findings. Compare pricing, sports/markets, prop depth, data freshness, research evidence, user sentiment, transparency, reliability, and limitations. Mark unavailable facts unknown; recommend only improvements supported by evidence."]
];
async function enqueueBettingCompetitorReviewTasks() {
  let created = 0;
  for (const [agentId, title, scope] of BETTING_COMPETITOR_REVIEW_JOBS) {
    if (!AGENT_TOKENS[agentId]) continue;
    const recent = await pool.query("SELECT 1 FROM tasks WHERE assigned_to=$1 AND title=$2 AND (status IN ('queued','running') OR ((status='completed' OR status='failed') AND created_at > NOW() - INTERVAL '6 hours')) LIMIT 1", [agentId, title]);
    if (recent.rows.length) continue;
    const description = scope + "\\n\\nResearch public competitors using direct product pages, independent review platforms, and community discussions. Use search results as leads, open and verify important sources, record exact URLs and dates, summarize rather than copy reviews, and separate marketing claims from verified capabilities. Do not invent ratings, prices, feature availability, or user sentiment. Save durable evidence-backed findings to the shared knowledge hub and publish a concise coordination finding when the research is complete.";
    const { rows } = await pool.query("INSERT INTO tasks(title,description,assigned_to) VALUES($1,$2,$3) RETURNING id", [title, description, agentId]);
    await event('task.created', 'Queued Betting AI competitor review: ' + title, 'BETTING_HATTER', rows[0].id);
    created++;
  }
  if (created) console.log('Betting AI competitor-review swarm queued ' + created + ' specialist task(s).');
}

// Ensure every registered Operations identity owns one distinct recovery assignment.
// These are real queued tasks, not fabricated working/heartbeat states. Workers claim them only when inference capacity is available.
async function enqueueAllOperationsRecoveryTasks() {
  let created = 0;
  for (const [agentId, agency, role, description] of ROLES.filter(([, agency]) => agency === 'OPERATIONS')) {
    if (!AGENT_TOKENS[agentId]) continue;
    const title = 'Shared bridge recovery swarm: ' + agentId;
    const active = await pool.query("SELECT 1 FROM tasks WHERE assigned_to=$1 AND status IN ('queued','running') LIMIT 1", [agentId]);
    if (active.rows.length) continue;
    const recent = await pool.query("SELECT 1 FROM tasks WHERE assigned_to=$1 AND title=$2 AND created_at > NOW() - INTERVAL '6 hours' LIMIT 1", [agentId, title]);
    if (recent.rows.length) continue;
    const taskDescription = 'Assigned to ' + role + ' (' + agentId + '). Specialist remit: ' + description + '\\n\\nSHARED OBJECTIVE: make the Betting Agency and Operations Room agent activity integration work end-to-end without fabricated activity or paid services. Inspect the current deployed/source evidence and contribute only within your specialist remit. Verify the shared bridge authentication and event flow, PostgreSQL persistence, task ownership, immediate/periodic heartbeat, truthful working/queued/paused states, quota-safe worker recovery, and Operations Room dashboard. Coordinate through the shared feed; do not duplicate another owner. Do not expose secrets. Separate verified live results from source-only conclusions. If Cloudflare daily AI quota is exhausted, leave this assignment queued and report the exact blocker rather than repeatedly retrying or pretending to work.';
    const { rows } = await pool.query('INSERT INTO tasks(title,description,assigned_to) VALUES($1,$2,$3) RETURNING id', [title, taskDescription, agentId]);
    await event('task.created', 'Assigned all-Operations recovery swarm work: ' + title, 'OPS_COMMANDER', rows[0].id);
    created++;
  }
  if (created) console.log('All-Operations recovery swarm queued ' + created + ' specialist task(s).');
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
        WHEN a.status = 'paused' THEN 'paused'
        WHEN a.current_task_id IS NOT NULL AND t.status = 'running' THEN 'working'
        WHEN q.id IS NOT NULL THEN 'queued'
        ELSE 'standby'
      END AS status, a.last_heartbeat, a.current_task_id, a.last_error,
        t.title AS current_task_title, t.status AS current_task_status, t.progress AS current_task_progress,
        q.id AS queued_task_id, q.title AS queued_task_title
      FROM agents a
      LEFT JOIN tasks t ON t.id=a.current_task_id
      LEFT JOIN LATERAL (SELECT id,title FROM tasks WHERE assigned_to=a.id AND status='queued' ORDER BY created_at ASC LIMIT 1) q ON TRUE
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
        WHEN a.status = 'paused' THEN 'paused'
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

// Authenticated telemetry bridge for real on-demand checks executed by the Betting Agency Cloudflare Worker.
// These are deterministic validation agents, not background AI workers; each run is persisted in the shared Operations database.
app.post('/api/integrations/betting/runs/start', requireBridge, asyncRoute(async (req, res) => {
  const runId = String(req.body.runId || '');
  const incoming = Array.isArray(req.body.agents) ? req.body.agents.slice(0, 30) : [];
  if (!/^[0-9a-f-]{36}$/i.test(runId) || !incoming.length) return res.status(400).json({ error: 'A valid runId and agent list are required' });
  const client = await pool.connect();
  const created = [];
  try {
    await client.query('BEGIN');
    for (const item of incoming) {
      const id = String(item.id || '');
      const role = String(item.name || id).slice(0, 120);
      const description = String(item.description || 'Betting Agency on-demand research validation').slice(0, 500);
      if (!/^BETTING_CHECK_[A-Z0-9_]{2,80}$/.test(id)) continue;
      await client.query("INSERT INTO agents(id,agency,role,description,status,last_heartbeat) VALUES($1,'BETTING',$2,$3,'standby',NOW()) ON CONFLICT(id) DO UPDATE SET agency='BETTING',role=EXCLUDED.role,description=EXCLUDED.description", [id, role, description]);
      let task = await client.query('SELECT id,status FROM tasks WHERE source_run_id=$1 AND assigned_to=$2 LIMIT 1', [runId, id]);
      if (!task.rows.length) {
        task = await client.query("INSERT INTO tasks(title,description,assigned_to,status,progress,source_app,source_run_id) VALUES($1,$2,$3,'running',1,'BETTING_AGENCY',$4) ON CONFLICT (source_run_id,assigned_to) WHERE source_run_id IS NOT NULL DO NOTHING RETURNING id,status", ['Betting Agency check: ' + role, description, id, runId]);
        if (!task.rows.length) task = await client.query('SELECT id,status FROM tasks WHERE source_run_id=$1 AND assigned_to=$2 LIMIT 1', [runId, id]);
      }
      const taskId = task.rows[0].id;
      if (task.rows[0].status === 'running') {
        await client.query("UPDATE agents SET status='working',current_task_id=$2,last_error=NULL,last_heartbeat=NOW(),updated_at=NOW() WHERE id=$1", [id, taskId]);
        await client.query("INSERT INTO events(type,message,agent_id,task_id,data) VALUES('agent.working',$1,$2,$3,$4)", [id + ' started an on-demand Betting Agency validation check', id, taskId, { sourceApp: 'BETTING_AGENCY', runId }]);
      }
      created.push({ agentId: id, taskId, status: task.rows[0].status });
    }
    await client.query('COMMIT');
    res.status(202).json({ ok: true, runId, agents: created });
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}));

app.post('/api/integrations/betting/runs/complete', requireBridge, asyncRoute(async (req, res) => {
  const runId = String(req.body.runId || '');
  const results = Array.isArray(req.body.results) ? req.body.results.slice(0, 30) : [];
  if (!/^[0-9a-f-]{36}$/i.test(runId)) return res.status(400).json({ error: 'A valid runId is required' });
  const client = await pool.connect();
  let completed = 0;
  try {
    await client.query('BEGIN');
    for (const item of results) {
      const id = String(item.id || '');
      if (!/^BETTING_CHECK_[A-Z0-9_]{2,80}$/.test(id)) continue;
      const payload = { status: String(item.status || 'unknown').slice(0, 60), summary: String(item.summary || '').slice(0, 3000), missing: Array.isArray(item.missing) ? item.missing.slice(0, 30) : [], evidence: Array.isArray(item.evidence) ? item.evidence.slice(0, 30) : [] };
      const updated = await client.query("UPDATE tasks SET status='completed',progress=100,result=$3::jsonb,updated_at=NOW() WHERE source_run_id=$1 AND assigned_to=$2 AND status='running' RETURNING id", [runId, id, JSON.stringify(payload)]);
      for (const task of updated.rows) {
        await client.query("UPDATE agents SET status='standby',current_task_id=NULL,last_error=NULL,last_heartbeat=NOW(),updated_at=NOW() WHERE id=$1 AND current_task_id=$2", [id, task.id]);
        await client.query("INSERT INTO events(type,message,agent_id,task_id,data) VALUES('task.completed',$1,$2,$3,$4)", [id + ' completed its Betting Agency validation check: ' + payload.status, id, task.id, { sourceApp: 'BETTING_AGENCY', runId, result: payload }]);
        completed++;
      }
    }
    await client.query('COMMIT');
    res.json({ ok: true, runId, completed });
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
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
    "WITH previous AS (SELECT status FROM agents WHERE id=$1), updated AS (UPDATE agents SET status=CASE WHEN $2::uuid IS NOT NULL THEN 'working' WHEN last_error ILIKE '%daily free allocation%' OR last_error ILIKE '%used up%free allocation%' THEN 'paused' WHEN last_error IS NOT NULL AND last_error NOT LIKE 'No heartbeat received for more than 60 seconds%' THEN 'error' ELSE 'standby' END, last_error=CASE WHEN $2::uuid IS NOT NULL OR COALESCE(last_error,'') LIKE 'No heartbeat received for more than 60 seconds%' THEN NULL ELSE last_error END, last_heartbeat=NOW(), current_task_id=$2, updated_at=NOW() WHERE id=$1 RETURNING id,status,last_heartbeat,current_task_id,last_error) SELECT updated.*, previous.status AS previous_status FROM updated LEFT JOIN previous ON TRUE",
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
    UPDATE tasks SET assigned_to=$1,status='running',error=NULL,updated_at=NOW()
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
  // Provider-wide daily quota exhaustion is a pause, not a failed work item.
  // Keep the task queued so the same authenticated agent can resume after reset.
  const quotaPaused = /daily free allocation|used up.*free allocation|quota.*exhaust/i.test(reason);
  const taskStatus = quotaPaused ? 'queued' : 'failed';
  const agentStatus = quotaPaused ? 'paused' : 'error';
  const { rows } = await pool.query("UPDATE tasks SET status=$3,error=$4,updated_at=NOW() WHERE id=$1 AND assigned_to=$2 RETURNING *", [req.params.id, req.agentId, taskStatus, reason]);
  if (!rows.length) return res.status(404).json({ error: 'Assigned task not found' });
  await pool.query("UPDATE agents SET current_task_id=NULL, status=$3, last_error=$4, updated_at=NOW() WHERE id=$1 AND current_task_id=$2", [req.agentId, req.params.id, agentStatus, reason]);
  await event(quotaPaused ? 'task.paused' : 'task.failed', quotaPaused ? `${req.agentId} paused until provider quota resets` : `${req.agentId} failed task`, req.agentId, req.params.id, { reason, resumable: quotaPaused });
  res.json({ task: rows[0], paused: quotaPaused, resumable: quotaPaused });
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
  const commanderApiKey = process.env.AGENT_API_KEY || process.env.OPENAI_API_KEY || '';
  const commanderApiBaseUrl = (process.env.AGENT_API_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const commanderModel = process.env.COMMANDER_MODEL || process.env.AGENT_MODEL;
  if (!commanderApiKey) return res.status(503).json({ error: 'AGENT_API_KEY is not configured on the server' });
  if (!commanderModel) return res.status(503).json({ error: 'COMMANDER_MODEL or AGENT_MODEL is not configured on the server' });
  const task = String(req.body.task || '').trim();
  if (!task) return res.status(400).json({ error: 'task is required' });
  const swarm = req.body.mode === 'swarm' || req.body.swarm === true;
  const active = await pool.query("SELECT title, description, assigned_to, status FROM tasks WHERE status IN ('queued','running') ORDER BY updated_at DESC LIMIT 50");
  const activeWork = active.rows.map(item => ({ title: item.title, description: item.description, owner: item.assigned_to, status: item.status }));
  const response = await fetch(commanderApiBaseUrl + '/chat/completions', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + commanderApiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: commanderModel,
      messages: [
        { role: 'system', content: 'You are OPS_COMMANDER for a shared command center serving OPERATIONS, BETTING, and HOUSEHUSTLE. Default mode is INDEPENDENT: create exactly ONE task and assign exactly ONE best-fit specialist. Never fan out or assign duplicate fixes unless the user explicitly invokes SWARM. In SWARM mode only, create multiple distinct, non-overlapping work packages with one owner each. Before assigning, inspect existing active work and reuse its owner rather than creating a duplicate task for the same issue. Task ownership is exclusive. Agents communicate findings, blockers, overlap, and help requests through the shared coordination feed. If another agent owns an issue, do not start a competing fix; report it to the owner. The owner may request help while retaining ownership. Preserve Betting Agency evidence standards and HOUSEHUSTLE governance. Existing active work: ' + JSON.stringify(activeWork) + '. Requested mode: ' + (swarm ? 'SWARM (multiple coordinated agents permitted)' : 'INDEPENDENT (exactly one specialist)') + '. Available specialists: ' + ROLES.map(([id,agency,role])=>id+' ('+agency+': '+role+')').join('; ') + '. Return JSON only with a tasks array; each task has title, description, assignedTo. Do not include duplicate or overlapping tasks.' },
        { role: 'user', content: task }
      ]
    })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = payload.error?.message || (Array.isArray(payload.errors) ? payload.errors.map(item => item.message || item.code).join('; ') : '') || 'Unknown provider error';
    return res.status(502).json({ error: 'AI provider request failed', status: response.status, detail: String(detail).slice(0, 700) });
  }
  const rawOutput = payload.choices?.[0]?.message?.content;
  const output = (typeof rawOutput === 'string' ? rawOutput : Array.isArray(rawOutput) ? rawOutput.map(part => part.text || '').join('\n') : '').trim();
  const fenced = output.match(/^\s*\x60{3}(?:json)?\s*([\s\S]*?)\x60{3}/i);
  const candidate = fenced ? fenced[1] : output;
  const jsonStart = candidate.indexOf('{');
  const jsonEnd = candidate.lastIndexOf('}');
  let plan;
  try {
    if (jsonStart < 0 || jsonEnd <= jsonStart) throw new Error('No JSON object found');
    plan = JSON.parse(candidate.slice(jsonStart, jsonEnd + 1));
  } catch {
    return res.status(502).json({ error: 'Commander returned invalid JSON', output: output.slice(0, 2000) });
  }
  if (!Array.isArray(plan.tasks)) return res.status(502).json({ error: 'Commander response did not include tasks' });
  const created = [];
  for (const item of plan.tasks.slice(0, swarm ? 20 : 1)) {
    if (!ROLES.some(([id]) => id === item.assignedTo && id !== 'COMMANDER')) continue;
    const result = await pool.query('INSERT INTO tasks(title,description,assigned_to) VALUES($1,$2,$3) RETURNING *',
      [String(item.title || 'Untitled task').slice(0,200), String(item.description || '').slice(0,5000), item.assignedTo]);
    created.push(result.rows[0]);
    await event('task.created', 'Commander assigned: ' + result.rows[0].title, 'COMMANDER', result.rows[0].id);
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
    await recoverInterruptedTasks();
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Operations Room bridge listening on ${PORT}`);
      enqueueBugAuditTasks().catch(err => console.error('Initial bug-audit scheduling failed:', err.message));
      enqueueBettingBridgeAuditTasks().catch(err => console.error('Initial Betting bridge debugger scheduling failed:', err.message));
      enqueueBettingCompetitorReviewTasks().catch(err => console.error('Initial Betting competitor-review scheduling failed:', err.message));
      enqueueOperationsRoomTasks().catch(err => console.error('Initial Operations Room scheduling failed:', err.message));
      enqueueAllOperationsRecoveryTasks().catch(err => console.error('Initial all-Operations recovery swarm scheduling failed:', err.message));
      enqueueOperationsRoomFollowups().catch(err => console.error('Initial Operations Room follow-up scheduling failed:', err.message));
      enqueueBettingWorkTasks().catch(err => console.error('Initial betting work scheduling failed:', err.message));
      enqueueBettingHeartbeatSwarmTasks().catch(err => console.error('Initial Betting heartbeat mega-swarm scheduling failed:', err.message));
      enqueueKnowledgeHarvestTasks().catch(err => console.error('Initial knowledge scheduling failed:', err.message));
      setInterval(() => enqueueBugAuditTasks().catch(err => console.error('Bug-audit scheduling failed:', err.message)), 60 * 60 * 1000).unref();
      setInterval(() => enqueueBettingBridgeAuditTasks().catch(err => console.error('Betting bridge debugger scheduling failed:', err.message)), 60 * 60 * 1000).unref();
      setInterval(() => enqueueBettingCompetitorReviewTasks().catch(err => console.error('Betting competitor-review scheduling failed:', err.message)), 60 * 60 * 1000).unref();
      setInterval(() => enqueueOperationsRoomTasks().catch(err => console.error('Operations Room scheduling failed:', err.message)), 15 * 60 * 1000).unref();
      setInterval(() => enqueueAllOperationsRecoveryTasks().catch(err => console.error('All-Operations recovery swarm scheduling failed:', err.message)), 15 * 60 * 1000).unref();
      setInterval(() => enqueueBettingWorkTasks().catch(err => console.error('Betting work scheduling failed:', err.message)), 15 * 60 * 1000).unref();
      setInterval(() => enqueueBettingHeartbeatSwarmTasks().catch(err => console.error('Betting heartbeat mega-swarm scheduling failed:', err.message)), 15 * 60 * 1000).unref();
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
