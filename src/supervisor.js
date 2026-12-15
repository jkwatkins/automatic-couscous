'use strict';

const { runAgent } = require('./worker');

const bridgeUrl = (process.env.BRIDGE_URL || 'http://127.0.0.1:8080').replace(/\/$/, '');
const apiKey = process.env.OPENAI_API_KEY || '';
const model = process.env.AGENT_MODEL || process.env.COMMANDER_MODEL || '';
const tokenEntries = Object.entries(process.env)
  .filter(([name, value]) => name.startsWith('AGENT_TOKEN_') && value)
  .map(([name, value]) => [name.slice('AGENT_TOKEN_'.length), value]);

if (!apiKey || !model) {
  console.error('Agent supervisor disabled: OPENAI_API_KEY and AGENT_MODEL (or COMMANDER_MODEL) must be configured.');
  process.exit(0);
}
if (!tokenEntries.length) {
  console.error('Agent supervisor disabled: no AGENT_TOKEN_* credentials are configured.');
  process.exit(0);
}

console.log('Starting shared in-process agent loops:', tokenEntries.length);
for (const [agentId, token] of tokenEntries) {
  runAgent(agentId, token, { bridgeUrl, apiKey, model }).catch(error => {
    console.error('Agent loop could not start:', agentId, error.message);
  });
}
