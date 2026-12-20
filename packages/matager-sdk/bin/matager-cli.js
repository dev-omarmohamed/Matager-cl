#!/usr/bin/env node
/**
 * Matager Developer CLI
 * Usage:
 *   node bin/matager-cli.js init <app-name>
 *   node bin/matager-cli.js pkce
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const [, , cmd, arg] = process.argv;

if (cmd === 'pkce') {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  console.log(JSON.stringify({ codeVerifier: verifier, codeChallenge: challenge, method: 'S256' }, null, 2));
  process.exit(0);
}

if (cmd === 'init') {
  const name = (arg || 'my-matager-app').replace(/[^a-zA-Z0-9-_]/g, '-');
  const manifest = {
    name,
    version: '1.0.0',
    platform: 'matager-eg',
    apiVersion: '2026-01',
    scopes: ['products:read', 'orders:read'],
    webhooks: ['order.created', 'inventory.updated'],
  };
  const outPath = path.join(process.cwd(), `${name}.matager.json`);
  fs.writeFileSync(outPath, JSON.stringify(manifest, null, 2));
  console.log(`Initialized Matager app manifest at ${outPath}`);
  process.exit(0);
}

console.log('Matager Developer CLI\nCommands:\n  init <app-name>  Create a matager app manifest\n  pkce             Generate OAuth 2.0 PKCE S256 verifier & challenge');
