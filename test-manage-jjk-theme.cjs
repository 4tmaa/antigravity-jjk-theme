'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const mgr = require('./manage-jjk-theme.cjs');

const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');

function buildMockAsar(filesMap) {
  const header = { files: {} };
  const chunks = [];
  let offset = 0;

  for (const [relPath, text] of Object.entries(filesMap)) {
    const parts = relPath.split('/');
    let node = header.files;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!node[parts[i]]) node[parts[i]] = { files: {} };
      node = node[parts[i]].files;
    }
    const content = Buffer.from(text, 'utf8');
    node[parts[parts.length - 1]] = {
      size: content.length,
      offset: String(offset),
      integrity: {
        algorithm: 'SHA256',
        hash: sha256(content),
        blockSize: 4194304,
        blocks: [sha256(content)]
      }
    };
    offset += content.length;
    chunks.push(content);
  }

  const jsonBuf = Buffer.from(JSON.stringify(header), 'utf8');
  const padded = Math.ceil((4 + jsonBuf.length) / 4) * 4;
  const head = Buffer.alloc(4 + padded);
  head.writeUInt32LE(padded, 0);
  head.writeUInt32LE(jsonBuf.length, 4);
  jsonBuf.copy(head, 8);
  const sizeBuf = Buffer.alloc(8);
  sizeBuf.writeUInt32LE(4, 0);
  sizeBuf.writeUInt32LE(head.length, 4);
  return Buffer.concat([sizeBuf, head, ...chunks]);
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-jjk-test-'));
try {
  const resourcesDir = path.join(tmpDir, 'resources');
  fs.mkdirSync(resourcesDir, { recursive: true });
  const asarPath = path.join(resourcesDir, 'app.asar');
  const mockBytes = buildMockAsar({
    'package.json': JSON.stringify({ productName: 'Antigravity', version: '2.29.0', main: 'dist/main.js' }),
    'dist/preload.js': 'const electron_1 = require("electron");\nmodule.exports = {};\n',
    'dist/main.js': 'module.exports = {};\n'
  });
  const originalHash = sha256(mockBytes);
  fs.writeFileSync(asarPath, mockBytes);

  mgr.main(['node', 'manage-jjk-theme.cjs', 'status', asarPath], __dirname);
  mgr.main(['node', 'manage-jjk-theme.cjs', 'verify', asarPath], __dirname);
  assert.strictEqual(sha256(fs.readFileSync(asarPath)), originalHash);

  mgr.main(['node', 'manage-jjk-theme.cjs', 'install', asarPath], __dirname);
  const patchedBytes = fs.readFileSync(asarPath);
  const patchedHash = sha256(patchedBytes);
  assert.notStrictEqual(patchedHash, originalHash);

  const patchedPreload = mgr.readPackedText(patchedBytes, 'dist/preload.js');
  const patchedMain = mgr.readPackedText(patchedBytes, 'dist/main.js');
  assert.ok(patchedPreload.includes(mgr.MARKER));
  assert.ok(patchedPreload.includes('__AGY_JJK_THEMES'));
  assert.strictEqual(patchedMain, 'module.exports = {};\n');

  mgr.main(['node', 'manage-jjk-theme.cjs', 'install', asarPath], __dirname);
  assert.strictEqual(sha256(fs.readFileSync(asarPath)), patchedHash);

  mgr.main(['node', 'manage-jjk-theme.cjs', 'uninstall', asarPath], __dirname);
  assert.strictEqual(sha256(fs.readFileSync(asarPath)), originalHash);

  console.log('ALL TESTS PASSED');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
