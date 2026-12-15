'use strict';

// Cloudflare Workers AI is currently returning HTTP 429 under the multi-agent burst; serialize inference to protect the free allocation.
const AI_MAX_CONCURRENCY = 1;
let aiActiveRequests = 0;
const aiRequestQueue = [];
let aiQuotaBlockedUntil = 0;
function quotaPauseMessage() {
  return 'Cloudflare Workers AI daily free allocation is exhausted; agent inference is paused until ' + new Date(aiQuotaBlockedUntil).toISOString() + '.';
}
async function acquireAiSlot() {
  if (aiActiveRequests < AI_MAX_CONCURRENCY) {
    aiActiveRequests++;
    return;
  }
  await new Promise(resolve => aiRequestQueue.push(resolve));
}
function releaseAiSlot() {
  const next = aiRequestQueue.shift();
  if (next) next();
  else aiActiveRequests = Math.max(0, aiActiveRequests - 1);
}

const ROLE_GUIDANCE = {
  BETTING_HATTER: 'Coordinate the Betting Agency specialists. Consolidate evidence, resolve conflicts, maintain the prioritized backlog, and publish clear owner-specific next actions. Do not claim another specialist completed work without a task result.',
  BETTING_PRODUCT_ARCHITECT: 'Own product architecture and acceptance criteria. Improve the same-day horizontal game carousel and selected-game prop journey; document decisions and implementation-ready requirements.',
  BETTING_FRONTEND_ENGINEER: 'Own frontend implementation. Inspect the existing game board and prop detail UI, implement the highest-priority approved frontend improvement, and run relevant tests.',
  BETTING_BACKEND_ENGINEER: 'Own backend implementation. Improve secure API routes, data flow, caching, validation, and error states; keep provider credentials server-side and run relevant tests.',
  BETTING_DATA_ENGINEER: 'Own data contracts and normalization. Implement or document stable schemas, source provenance, observed-at timestamps, stale-data handling, and exact game/player identity matching.',
  BETTING_SPORTS_DATA_RESEARCHER: 'Research and verify sports-data coverage, source terms, update cadence, and limitations. Produce a source matrix with evidence and practical integration recommendations.',
  BETTING_ODDS_MARKET_RESEARCHER: 'Research odds and prop-market coverage, access terms, freshness, and price/line fields. Never invent current prices or imply a provider is connected when it is not.',
  BETTING_MATCHUP_ANALYST: 'Review matchup data available in the code and define evidence-backed matchup factors the product can safely show. Separate verified data from analysis and unknowns.',
  BETTING_PLAYER_USAGE_ANALYST: 'Review player opportunity data (minutes, snaps, routes, targets, touches) and identity matching. Define or improve evidence displays without fabricating missing usage.',
  BETTING_INJURY_AVAILABILITY_ANALYST: 'Verify injury/practice/inactive source coverage and stale-state handling. Unknown or missing reports must never be labeled healthy or available.',
  BETTING_RECENT_FORM_ANALYST: 'Review game-log coverage and contextual recent-form calculations. Require dates, stat definitions, opponent context, and honest sample-size labels.',
  BETTING_DATA_TRENDS_ANALYST: 'Review splits and trend calculations for sample size, selection bias, and misleading presentation. Recommend precise safeguards and definitions.',
  BETTING_LINE_ODDS_AUDITOR: 'Audit exact book, market, line, price, observed timestamp, source, and delay labels. Treat missing or stale price data as unverified.',
  BETTING_NEWS_SOURCE_CHECKER: 'Verify source credibility, publication timestamps, direct evidence, and stale/recycled content. Publish source-quality findings and coverage gaps.',
  BETTING_RISK_CORRELATION_ANALYST: 'Review parlay correlation, duplicate exposure, and risk presentation. Build practical checks and examples; never describe outcomes as guaranteed.',
  BETTING_CONTRARIAN_REVIEWER: 'Challenge product assumptions and each research workflow with the strongest evidence-based opposing case. Identify failure modes and missing safeguards.',
  BETTING_RESPONSIBLE_BETTING_COMPLIANCE: 'Review responsible-use controls, jurisdiction/access caveats, non-promissory wording, and the strict boundary that the app never places wagers.',
  BETTING_SECURITY_PRIVACY_ENGINEER: 'Own security/privacy review and fixes. Inspect authentication, input handling, browser storage, provider secrets, and deployment configuration; never expose credentials.',
  BETTING_QA_ACCESSIBILITY_ENGINEER: 'Own QA and accessibility. Add/run tests for game selection, prop loading, empty/error states, responsive layout, keyboard operation, and accessible labels.',
  BETTING_PERFORMANCE_RELIABILITY_ENGINEER: 'Own reliability improvements. Inspect polling, caching, rate limits, timeouts, retries, and provider outages; implement safe fixes and tests.',
  BETTING_PERFORMANCE_AUDITOR_HEAD_ANALYST: 'Independently audit evidence quality and acceptance. Keep the user-confirmed historical record intact; distinguish recommendations from settled wagers and require verifiable support.',

  COMMANDER: 'Coordinate and review work; do not claim work is complete without evidence.',
  OPS_COMMANDER: 'Coordinate the Operations Room recovery. Reconcile specialist findings, keep work non-overlapping, and publish a concise verified root-cause report. Do not claim fixes without test evidence.',
  NOVA: 'Lead operations triage. Inspect the live Operations Room behavior and evidence, identify the highest-impact blockers, and coordinate next actions without duplicating owners.',
  FORGE: 'Own code-level Operations Room repair recommendations. Inspect bridge and frontend source excerpts, identify concrete fixes, and implement only when the task explicitly authorizes a non-overlapping code change.',
  EDGE: 'Independently verify Cloudflare Workers AI model availability, API compatibility, rate limits, and the exact runtime failure evidence. Do not assume a model is available without checking.',
  SENTINEL: 'Verify Operations Room status integrity, heartbeat freshness, task ownership, and whether displayed working states reflect real running tasks. Flag misleading or stale statuses.',

  ARCHITECT: 'Design reliable, maintainable system architecture.',
  FRONTEND: 'Build accessible, responsive user interfaces.',
  BACKEND: 'Implement secure APIs, persistence, and data flows.',
  CONNECTOR: 'Implement and verify external service integrations.',
  AGENT_ENGINEER: 'Build reliable agent runtimes, task execution, and heartbeats.',
  SECURITY: 'Review threat models, credentials, authorization, and data handling.',
  QA_BREAKER: 'Test edge cases, reproduce defects, and report evidence.',
  DEPLOYMENT: 'Manage safe builds, releases, health checks, and rollback readiness.',
  BRIDGE_ENGINEER: 'Maintain bridge protocol, availability, and observability.',
  OPS_BUG_HUNTER_FRONTEND: 'You are a dedicated frontend defect auditor. Inspect supplied source, trace user journeys, identify concrete UI defects, and report evidence; do not implement fixes.',
  OPS_BUG_HUNTER_BACKEND: 'You are a dedicated backend defect auditor. Inspect supplied source, trace API and data flows, identify concrete server defects, and report evidence; do not implement fixes.',
  OPS_BUG_HUNTER_INTEGRATION: 'You are a dedicated integration defect auditor. Trace service boundaries, feeds, API contracts, bridge connectivity, and configuration; report concrete breakages; do not implement fixes.',
  OPS_BUG_HUNTER_SECURITY: 'You are a dedicated security auditor. Review trust boundaries, auth, authorization, secret handling, validation, and privacy; report actionable findings without exposing secret values; do not implement fixes.',
  OPS_BUG_HUNTER_REGRESSION: 'You are a dedicated regression auditor. Review tests, workflows, recent changes, and critical flows for regressions and coverage gaps; report evidence; do not implement fixes.'
};

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function collectBugAuditContext(agentId) {
  const operationsAgents = new Set(['OPS_COMMANDER','NOVA','FORGE','EDGE','SENTINEL','ARCHITECT','FRONTEND','BACKEND','CONNECTOR','AGENT_ENGINEER','SECURITY','QA_BREAKER','DEPLOYMENT','BRIDGE_ENGINEER','COMMANDER']);
  if (!agentId.startsWith('OPS_BUG_HUNTER_') && !agentId.startsWith('BETTING_') && !operationsAgents.has(agentId)) return '';
  const repos = [{ name: 'jkwatkins/betting-agency', branch: 'main' }, { name: 'jkwatkins/automatic-couscous', branch: 'master' }];
  const patterns = {
    FRONTEND: /(^public\/|^src\/public\/|\.(html|css|tsx|jsx)$)/i,
    BACKEND: /(^server\/|^src\/.*\.js$|worker|api)/i,
    INTEGRATION: /(api|connector|feed|worker|wrangler|config|server)/i,
    SECURITY: /(server|auth|worker|wrangler|package\.json|\.github\/workflows)/i,
    REGRESSION: /(test|spec|package\.json|workflow|server|public\/|src\/)/i
  };
  const pattern = agentId.startsWith('OPS_BUG_HUNTER_')
    ? patterns[agentId.replace('OPS_BUG_HUNTER_', '')]
    : /(AGENTS\.md|README|docs\/|public\/|server\/|worker\/|tests\/|wrangler)/i;
  const excerpts = [];
  for (const repo of repos) {
    try {
      const response = await fetch('https://api.github.com/repos/' + repo.name + '/git/trees/' + repo.branch + '?recursive=1', { headers: { 'Accept': 'application/vnd.github+json', 'User-Agent': 'Agency-Operations-Room-Agent' } });
      if (!response.ok) continue;
      const tree = await response.json();
      const paths = (tree.tree || []).filter(item => item.type === 'blob' && item.size < 40000 && pattern.test(item.path)).map(item => item.path).slice(0, 6);
      for (const filePath of paths) {
        if (excerpts.length >= 10) break;
        const raw = await fetch('https://raw.githubusercontent.com/' + repo.name + '/' + repo.branch + '/' + filePath);
        if (raw.ok) excerpts.push('REPOSITORY: ' + repo.name + '\nFILE: ' + filePath + '\n' + (await raw.text()).slice(0, 6000));
      }
    } catch (error) { console.error(agentId + ' source collection warning:', error.message); }
  }
  return excerpts.length ? excerpts.join('\n\n--- FILE BOUNDARY ---\n\n') : 'Source collection unavailable; report this as a blocker and do not invent findings.';
}


async function collectWebResearch(query) {
  const q = String(query || '').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, 220);
  if (!q) return 'No research query available.';
  try {
    const url = 'https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q);
    const response = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AgencyResearch/1.0)' }, signal: AbortSignal.timeout(10000) });
    if (!response.ok) return 'Public web search unavailable (HTTP ' + response.status + '). Do not invent sources.';
    const html = (await response.text()).slice(0, 600000);
    const anchors = [...html.matchAll(/class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)].slice(0, 5);
    const snippets = [...html.matchAll(/class="result__snippet"[^>]*>([\s\S]*?)<\/(?:a|div)>/gi)].slice(0, 5);
    const clean = value => value.replace(/<[^>]*>/g, ' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#x27;|&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/\s+/g,' ').trim();
    const results = anchors.map((match,i) => {
      let link = match[1];
      try { const parsed = new URL(link, 'https://html.duckduckgo.com'); const redirected = parsed.searchParams.get('uddg'); if (redirected) link = decodeURIComponent(redirected); } catch {}
      return { title: clean(match[2]), url: link, snippet: snippets[i] ? clean(snippets[i][1]) : '' };
    }).filter(item => /^https:\/\//i.test(item.url) && item.title);
    return results.length ? JSON.stringify(results) : 'No indexed results returned. Do not invent sources.';
  } catch (error) {
    return 'Public web search failed: ' + error.message + '. Do not invent sources.';
  }
}

async function runAgent(agentId, token, config = {}) {
  const bridgeUrl = (config.bridgeUrl || process.env.BRIDGE_URL || 'http://127.0.0.1:8080').replace(/\/$/, '');
  const apiKey = config.apiKey || process.env.AGENT_API_KEY || process.env.OPENAI_API_KEY || '';
  const apiBaseUrl = (config.apiBaseUrl || process.env.AGENT_API_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = config.model || process.env.AGENT_MODEL || process.env.COMMANDER_MODEL || '';
  if (!agentId || !token || !bridgeUrl || !apiBaseUrl || !model) {
    throw new Error('Agent runtime missing required configuration');
  }

  async function bridge(path, body = {}, method = 'POST') {
    const response = await fetch(bridgeUrl + path, {
      method,
      headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' },
      ...(method === 'GET' ? {} : { body: JSON.stringify(body) })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || ('Bridge HTTP ' + response.status));
    return data;
  }

  let stopTaskHeartbeat = null;

  function startTaskHeartbeat(taskId) {
    let inFlight = false;
    const pulse = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        await bridge('/api/agents/' + agentId + '/heartbeat', { taskId });
      } catch (error) {
        console.warn(agentId + ' heartbeat pulse failed:', error.message);
      } finally {
        inFlight = false;
      }
    };
    const timer = setInterval(pulse, 20000);
    if (typeof timer.unref === 'function') timer.unref();
    return async () => {
      clearInterval(timer);
      while (inFlight) await wait(25);
    };
  }

  async function execute(task) {
    // Start the heartbeat ticker before source collection, web research, or model queueing.
    // These steps can take longer than the public board's 90-second freshness window.
    stopTaskHeartbeat = startTaskHeartbeat(task.id);
    await bridge('/api/agents/' + agentId + '/heartbeat', { taskId: task.id });
    const auditSource = await collectBugAuditContext(agentId);
    const coordination = await bridge('/api/agents/' + agentId + '/coordination?taskId=' + encodeURIComponent(task.id), {}, 'GET').catch(() => ({ activeTasks: [], events: [] }));
    const [sharedKnowledge, webResearch] = await Promise.all([
      bridge('/api/agents/' + agentId + '/knowledge?q=' + encodeURIComponent(task.title + ' ' + task.description), {}, 'GET').catch(() => ({ knowledge: [] })),
      collectWebResearch(task.title + ' ' + task.description)
    ]);
    // Preserve public source leads even when model inference is unavailable.
    try {
      const leads = JSON.parse(webResearch);
      if (Array.isArray(leads)) {
        for (const lead of leads.slice(0, 5)) {
          if (!lead.url || !lead.title || String(lead.snippet || '').length < 40) continue;
          await bridge('/api/agents/' + agentId + '/knowledge', {
            title: String(lead.title).slice(0, 240),
            content: ('Search lead for task "' + task.title + '". Unverified search-result snippet: ' + String(lead.snippet)).slice(0, 12000),
            sourceUrl: lead.url,
            sourceTitle: lead.title,
            tags: ['web-search', agentId.startsWith('BETTING_') ? 'betting' : agentId.startsWith('HOUSEHUSTLE_') ? 'househustle' : 'operations'],
            confidence: 'low'
          }).catch(error => console.error(agentId + ' could not save web lead:', error.message));
        }
      }
    } catch { /* Search failure is reported to the model below; never fabricate a lead. */ }
    // Claim already committed the working state and start event before this execution begins.
    await bridge('/api/agents/' + agentId + '/heartbeat', { taskId: task.id });
    await bridge('/api/agents/' + agentId + '/coordination', { kind: 'status', taskId: task.id, message: agentId + ' is the sole owner working on: ' + task.title });
    await bridge('/api/agents/' + agentId + '/tasks/' + task.id + '/progress', { progress: 10 });
    console.log(agentId + ' started task ' + task.id + ': ' + task.title);
    const headers = { 'Content-Type': 'application/json' };
    if (apiKey) headers.Authorization = 'Bearer ' + apiKey;
    let providerResponse;
    let payload = {};
    for (let attempt = 0; attempt < 5; attempt++) {
      await acquireAiSlot();
      try {
        if (Date.now() < aiQuotaBlockedUntil) throw new Error(quotaPauseMessage());
        providerResponse = await fetch(apiBaseUrl + '/chat/completions', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: 'You are the ' + agentId + ' specialist in the Agency Operations Room. ' + (ROLE_GUIDANCE[agentId] || 'Handle work appropriate to your registered specialist identity. Collaborate across projects, provide evidence-based findings, and clearly report blockers.') + ' OPERATING RULES: every agent has independent responsibilities. This task has ONE owner: you. Do not duplicate another agent work or edit the same issue in parallel. Read the shared coordination context. If you detect overlap, report it instead of making a competing change. If you need help, retain ownership and end your response with: COORDINATION_ACTION: {"kind":"help","message":"specific help needed"}. You may also publish finding or handoff messages. Never claim another agent was notified unless the action is published. State uncertainties and provide actionable results. Dedicated bug hunters must not claim defects without source evidence; publish each finding to the shared coordination feed using kind="finding" and a structured report. They must not modify code.' },
              { role: 'user', content: 'Task: ' + task.title + '\n\nDescription: ' + task.description + '\n\nActive work and shared agent communications: ' + JSON.stringify(coordination) + '\n\nExisting shared knowledge (reuse only when relevant; check dates and source provenance):\n' + JSON.stringify(sharedKnowledge.knowledge || []) + '\n\nFresh public web search results (treat snippets as leads, verify claims and cite URLs in your response):\n' + webResearch + '\n\nAudit source excerpts:\n' + auditSource + '\n\nReturn findings, completed work, blockers, and next action. For every bug finding, end with a line exactly like COORDINATION_ACTION: {"kind":"finding","message":"SEVERITY | repo/path:line | evidence and reproduction | expected vs actual | confidence | recommended fix owner"}. When you discover a reusable, source-backed lesson, add one final line exactly like LEARNED_KNOWLEDGE: {"title":"short title","content":"standalone factual lesson with scope and limitations","sourceUrl":"https://source.example/page or empty string","sourceTitle":"source title or empty string","tags":["topic"],"confidence":"high|medium|low"}. Only save durable, reusable findings; never save guesses, transient odds, unverified injury status, personal data, or unsupported claims. If no bug is verified, report what was reviewed and what could not be tested.' }
            ]
          })
        });
        payload = await providerResponse.json().catch(() => ({}));
      } finally {
        releaseAiSlot();
      }
      if (providerResponse.ok) break;
      const detail = payload.error?.message || (Array.isArray(payload.errors) ? payload.errors.map(item => item.message || item.code).join('; ') : '') || payload.message || 'Unknown provider error';
      const rawCode = payload.error?.code ?? (Array.isArray(payload.errors) ? payload.errors[0]?.code : null) ?? payload.code ?? null;
      const providerCode = rawCode === null ? '' : String(rawCode);
      const dailyAllocationExhausted = providerResponse.status === 429 && (['3036','4006'].includes(providerCode) || /daily free allocation|used up.*free allocation/i.test(String(detail)));
      if (dailyAllocationExhausted) {
        const now = new Date();
        aiQuotaBlockedUntil = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
      }
      const retryable = !dailyAllocationExhausted && (providerResponse.status === 408 || providerResponse.status === 429 || providerResponse.status >= 500);
      if (!retryable || attempt === 4) {
        const code = providerCode ? ' (code ' + providerCode + ')' : '';
        throw new Error('AI provider HTTP ' + providerResponse.status + code + ': ' + String(detail).slice(0, 700));
      }
      const retryAfter = Number(providerResponse.headers.get('retry-after') || 0) * 1000;
      const baseDelay = Math.min(20000, 1500 * (2 ** attempt));
      const jitter = agentId.split('').reduce((sum, char) => (sum + char.charCodeAt(0)) % 401, 0);
      const delay = Math.max(retryAfter, baseDelay) + jitter;
      await bridge('/api/agents/' + agentId + '/heartbeat', { taskId: task.id }).catch(() => {});
      await bridge('/api/agents/' + agentId + '/tasks/' + task.id + '/progress', { progress: 10 }).catch(() => {});
      console.warn(agentId + ' Cloudflare inference unavailable (HTTP ' + providerResponse.status + (providerCode ? ', code ' + providerCode : '') + '): ' + String(detail).slice(0, 180) + '; retrying in ' + delay + 'ms, attempt ' + (attempt + 2) + '/5.');
      await new Promise(resolve => setTimeout(resolve, delay));
    }
    if (!providerResponse || !providerResponse.ok) throw new Error('AI provider request did not succeed after retries');
    const messageContent = payload.choices?.[0]?.message?.content;
    const result = (typeof messageContent === 'string' ? messageContent : Array.isArray(messageContent) ? messageContent.map(part => part.text || '').join('\n') : '').trim();
    if (!result) throw new Error('AI provider returned an empty result');
    const knowledgeLine = result.match(/LEARNED_KNOWLEDGE:\s*(\{[^\n]+\})/);
    if (knowledgeLine) {
      try {
        const item = JSON.parse(knowledgeLine[1]);
        if (item.title && item.content && String(item.content).length >= 40) {
          await bridge('/api/agents/' + agentId + '/knowledge', {
            title: String(item.title).slice(0, 240),
            content: String(item.content).slice(0, 12000),
            sourceUrl: item.sourceUrl || null,
            sourceTitle: item.sourceTitle || null,
            tags: Array.isArray(item.tags) ? item.tags : [],
            confidence: item.confidence || 'medium'
          });
          console.log(agentId + ' saved reusable knowledge: ' + String(item.title).slice(0, 120));
        }
      } catch (error) {
        console.error(agentId + ' knowledge save failed:', error.message);
      }
    }
    const actionLine = result.match(/COORDINATION_ACTION:\s*(\{[^\n]+\})/);
    if (actionLine) {
      try {
        const action = JSON.parse(actionLine[1]);
        if (['help','finding','handoff','overlap','status'].includes(action.kind) && action.message) {
          await bridge('/api/agents/' + agentId + '/coordination', { kind: action.kind, taskId: task.id, message: String(action.message).slice(0, 3000) });
        }
      } catch (error) {
        console.error(agentId + ' coordination action could not be published:', error.message);
      }
    }
    await bridge('/api/agents/' + agentId + '/tasks/' + task.id + '/progress', { progress: 90 });
    // Stop and drain the heartbeat before the completion endpoint clears current_task_id.
    if (stopTaskHeartbeat) {
      await stopTaskHeartbeat();
      stopTaskHeartbeat = null;
    }
    await bridge('/api/agents/' + agentId + '/tasks/' + task.id + '/complete', { result: { text: result } });
    await bridge('/api/agents/' + agentId + '/coordination', { kind: 'status', taskId: task.id, message: agentId + ' completed: ' + task.title });
    console.log(agentId + ' completed task ' + task.id + ': ' + task.title);
  }

  console.log(agentId + ' worker loop started in shared supervisor.');
  let lastHeartbeat = 0;
  let currentTaskId = null;
  while (true) {
    try {
      if (Date.now() - lastHeartbeat >= 25000) {
        await bridge('/api/agents/' + agentId + '/heartbeat', { taskId: currentTaskId });
        lastHeartbeat = Date.now();
      }
      if (Date.now() < aiQuotaBlockedUntil) {
        await wait(12000);
        continue;
      }
      const claimed = await bridge('/api/agents/' + agentId + '/tasks/claim', {});
      if (claimed.task) {
        currentTaskId = claimed.task.id;
        await bridge('/api/agents/' + agentId + '/heartbeat', { taskId: currentTaskId }).catch(() => {});
        console.log(agentId + ' claimed task ' + claimed.task.id + ': ' + claimed.task.title);
        try {
          await execute(claimed.task);
          currentTaskId = null;
          await bridge('/api/agents/' + agentId + '/heartbeat', { taskId: null }).catch(() => {});
        } catch (error) {
          console.error(agentId + ' task failed ' + claimed.task.id + ':', error.message);
          if (stopTaskHeartbeat) {
            await stopTaskHeartbeat();
            stopTaskHeartbeat = null;
          }
          await bridge('/api/agents/' + agentId + '/tasks/' + claimed.task.id + '/fail', { reason: error.message.slice(0, 1800) }).catch(() => {});
          currentTaskId = null;
          await bridge('/api/agents/' + agentId + '/heartbeat', { taskId: null }).catch(() => {});
        }
      } else {
        await wait(12000);
      }
    } catch (error) {
      console.error(agentId + ' loop error:', error.message);
      await wait(15000);
    }
  }
}

module.exports = { runAgent };
