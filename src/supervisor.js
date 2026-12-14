'use strict';

const { spawn } = require('child_process');
const path = require('path');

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

console.log('Starting authenticated agent workers:', tokenEntries.length);
for (const [agentId, token] of tokenEntries) {
  const child = spawn(process.execPath, [path.join(__dirname, 'worker.js')], {
    env: { ...process.env, AGENT_ID: agentId, AGENT_TOKEN: token, BRIDGE_URL: bridgeUrl },
    stdio: 'inherit'
  });
  child.on('exit', code => {
    console.error('Worker exited:', agentId, 'code:', code);
    setTimeout(() => {
      const restarted = spawn(process.execPath, [path.join(__dirname, 'worker.js')], {
        env: { ...process.env, AGENT_ID: agentId, AGENT_TOKEN: token, BRIDGE_URL: bridgeUrl },
        stdio: 'inherit'
      });
      restarted.on('exit', nextCode => console.error('Worker exited:', agentId, 'code:', nextCode));
    }, 5000).unref();
  });
}
