'use strict';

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

async function runAgent(agentId, token, config = {}) {
  const bridgeUrl = (config.bridgeUrl || process.env.BRIDGE_URL || 'http://127.0.0.1:8080').replace(/\/$/, '');
  const apiKey = config.apiKey || process.env.OPENAI_API_KEY || '';
  const model = config.model || process.env.AGENT_MODEL || process.env.COMMANDER_MODEL || '';
  if (!agentId || !token || !bridgeUrl || !apiKey || !model) {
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

  async function execute(task) {
    const coordination = await bridge('/api/agents/' + agentId + '/coordination?taskId=' + encodeURIComponent(task.id), {}, 'GET').catch(() => ({ activeTasks: [], events: [] }));
    await bridge('/api/agents/' + agentId + '/coordination', { kind: 'status', taskId: task.id, message: agentId + ' is the sole owner working on: ' + task.title });
    await bridge('/api/agents/' + agentId + '/tasks/' + task.id + '/progress', { progress: 10 });
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        input: [
          { role: 'system', content: 'You are the ' + agentId + ' specialist in the Agency Operations Room. ' + (ROLE_GUIDANCE[agentId] || 'Handle work appropriate to your registered specialist identity. Collaborate across projects, provide evidence-based findings, and clearly report blockers.') + ' OPERATING RULES: every agent has independent responsibilities. This task has ONE owner: you. Do not duplicate another agent work or edit the same issue in parallel. Read the shared coordination context. If you detect overlap, report it instead of making a competing change. If you need help, retain ownership and end your response with: COORDINATION_ACTION: {"kind":"help","message":"specific help needed"}. You may also publish finding or handoff messages. Never claim another agent was notified unless the action is published. State uncertainties and provide actionable results.' },
          { role: 'user', content: 'Task: ' + task.title + '\n\nDescription: ' + task.description + '\n\nActive work and shared agent communications: ' + JSON.stringify(coordination) + '\n\nReturn findings, completed work, blockers, and next action. If you need help or detect overlap, include the COORDINATION_ACTION line.' }
        ]
      })
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error?.message || ('OpenAI HTTP ' + response.status));
    const result = (payload.output || []).flatMap(item => item.content || []).filter(item => item.type === 'output_text').map(item => item.text).join('\n').trim();
    if (!result) throw new Error('OpenAI returned an empty result');
    const actionLine = result.match(/COORDINATION_ACTION:\\s*(\\{[^\\n]+\\})/);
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
    await bridge('/api/agents/' + agentId + '/tasks/' + task.id + '/complete', { result: { text: result } });
    await bridge('/api/agents/' + agentId + '/coordination', { kind: 'status', taskId: task.id, message: agentId + ' completed: ' + task.title });
  }

  console.log(agentId + ' worker loop started in shared supervisor.');
  let lastHeartbeat = 0;
  while (true) {
    try {
      if (Date.now() - lastHeartbeat >= 25000) {
        await bridge('/api/agents/' + agentId + '/heartbeat', {});
        lastHeartbeat = Date.now();
      }
      const claimed = await bridge('/api/agents/' + agentId + '/tasks/claim', {});
      if (claimed.task) {
        try {
          await execute(claimed.task);
        } catch (error) {
          await bridge('/api/agents/' + agentId + '/tasks/' + claimed.task.id + '/fail', { reason: error.message.slice(0, 1800) }).catch(() => {});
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
