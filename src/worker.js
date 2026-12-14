'use strict';

const AGENT_ID = process.env.AGENT_ID;
const BRIDGE_URL = (process.env.BRIDGE_URL || '').replace(/\/$/, '');
const TOKEN = process.env.AGENT_TOKEN || '';
const API_KEY = process.env.OPENAI_API_KEY || '';
const MODEL = process.env.AGENT_MODEL || process.env.COMMANDER_MODEL || '';
const ROLE_GUIDANCE = {
  COMMANDER: 'Coordinate and review work; do not claim work is complete without evidence.',
  ARCHITECT: 'Design reliable, maintainable system architecture.',
  FRONTEND: 'Build accessible, responsive user interfaces.',
  BACKEND: 'Implement secure APIs, persistence, and data flows.',
  CONNECTOR: 'Implement and verify external service integrations.',
  AGENT_ENGINEER: 'Build reliable agent runtimes, task execution, and heartbeats.',
  SECURITY: 'Review threat models, credentials, authorization, and data handling.',
  QA_BREAKER: 'Test edge cases, reproduce defects, and report evidence.',
  DEPLOYMENT: 'Manage safe builds, releases, health checks, and rollback readiness.',
  BRIDGE_ENGINEER: 'Maintain bridge protocol, availability, and observability.'
};
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

if (!AGENT_ID || !BRIDGE_URL || !TOKEN || !API_KEY || !MODEL) {
  console.error('Agent runtime missing required configuration; refusing to start or report online.');
  process.exit(1);
}

async function bridge(path, body = {}) {
  const response = await fetch(BRIDGE_URL + path, {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || ('Bridge HTTP ' + response.status));
  return data;
}
async function execute(task) {
  await bridge('/api/agents/' + AGENT_ID + '/tasks/' + task.id + '/progress', { progress: 10 });
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      input: [
        { role: 'system', content: 'You are the ' + AGENT_ID + ' specialist in the Agency Operations Room. ' + (ROLE_GUIDANCE[AGENT_ID] || 'Handle work appropriate to your registered specialist identity. Collaborate across projects, provide evidence-based findings, and clearly report blockers.') + ' Provide a concise, actionable result. State uncertainties; never claim to have changed external systems unless a tool actually did so.' },
        { role: 'user', content: 'Task: ' + task.title + '\n\nDescription: ' + task.description + '\n\nReturn your findings, completed work, blockers, and recommended next action.' }
      ]
    })
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error?.message || ('OpenAI HTTP ' + response.status));
  const result = (payload.output || []).flatMap(item => item.content || []).filter(item => item.type === 'output_text').map(item => item.text).join('\n').trim();
  if (!result) throw new Error('OpenAI returned an empty result');
  await bridge('/api/agents/' + AGENT_ID + '/tasks/' + task.id + '/progress', { progress: 90 });
  await bridge('/api/agents/' + AGENT_ID + '/tasks/' + task.id + '/complete', { result: { text: result } });
}
async function main() {
  console.log(AGENT_ID + ' worker started; authenticated heartbeat loop active.');
  while (true) {
    try {
      await bridge('/api/agents/' + AGENT_ID + '/heartbeat', {});
      const claimed = await bridge('/api/agents/' + AGENT_ID + '/tasks/claim', {});
      if (claimed.task) {
        try { await execute(claimed.task); }
        catch (error) {
          await bridge('/api/agents/' + AGENT_ID + '/tasks/' + claimed.task.id + '/fail', { reason: error.message.slice(0, 1800) }).catch(() => {});
        }
      } else {
        await wait(5000);
      }
    } catch (error) {
      console.error('Agent loop error:', error.message);
      await wait(10000);
    }
  }
}
main().catch(error => { console.error('Agent stopped:', error.message); process.exit(1); });
