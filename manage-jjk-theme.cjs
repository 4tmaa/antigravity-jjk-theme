'use strict';

if (process.versions && process.versions.electron) process.noAsar = true;

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const vm = require('vm');
const os = require('os');

const MARKER = ';void "AGY_JJK_THEME_v1";';
const FUSE_SENTINEL = Buffer.from('dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX');

const isFile = (p) => {
  try {
    return fs.existsSync(p) && fs.statSync(p).isFile();
  } catch {
    return false;
  }
};

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function resolveArchive(customArg) {
  const custom = customArg || process.argv[3] || process.env.ANTIGRAVITY_ASAR || process.env.ANTIGRAVITY_APP_PATH;
  if (custom) {
    const resolved = path.resolve(custom);
    if (isFile(resolved)) return resolved;
    const nested = [
      path.join(resolved, 'Contents', 'Resources', 'app.asar'),
      path.join(resolved, 'resources', 'app.asar'),
      path.join(resolved, 'app.asar')
    ].find(isFile);
    if (nested) return nested;
    return resolved;
  }
  const candidates = process.platform === 'darwin'
    ? [
        '/Applications/Antigravity.app/Contents/Resources/app.asar',
        path.join(os.homedir(), 'Applications', 'Antigravity.app', 'Contents', 'Resources', 'app.asar')
      ]
    : process.platform === 'win32'
    ? [
        ...(process.env.LOCALAPPDATA ? [
          path.join(process.env.LOCALAPPDATA, 'Programs', 'antigravity', 'resources', 'app.asar'),
          path.join(process.env.LOCALAPPDATA, 'Programs', 'Antigravity', 'resources', 'app.asar')
        ] : []),
        ...(process.env.ProgramFiles ? [
          path.join(process.env.ProgramFiles, 'Antigravity', 'resources', 'app.asar'),
          path.join(process.env.ProgramFiles, 'antigravity', 'resources', 'app.asar')
        ] : [])
      ]
    : process.platform === 'linux'
    ? [
        '/opt/Antigravity/resources/app.asar',
        '/opt/antigravity/resources/app.asar',
        '/usr/lib/antigravity/resources/app.asar',
        '/usr/lib/Antigravity/resources/app.asar',
        path.join(os.homedir(), '.local', 'share', 'antigravity', 'resources', 'app.asar'),
        path.join(os.homedir(), '.local', 'share', 'Antigravity', 'resources', 'app.asar')
      ]
    : [];
  return candidates.find(isFile) || candidates[0] || '';
}

function appDirOf(archivePath) {
  return path.dirname(path.dirname(archivePath || ''));
}

function isSignedMacBundle(archivePath) {
  if (process.platform !== 'darwin') return false;
  const resources = path.dirname(archivePath);
  const contents = path.dirname(resources);
  const bundle = path.dirname(contents);
  if (path.basename(archivePath) !== 'app.asar' || path.basename(resources) !== 'Resources' || path.basename(contents) !== 'Contents' || !bundle.endsWith('.app')) {
    return false;
  }
  return isFile(path.join(contents, '_CodeSignature', 'CodeResources'));
}

function parseAsar(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 16 || bytes.readUInt32LE(0) !== 4) {
    throw new Error('Unexpected ASAR format');
  }
  const dataStart = 8 + bytes.readUInt32LE(4);
  const headerLen = bytes.readUInt32LE(12);
  if (dataStart < 16 || dataStart > bytes.length || 16 + headerLen > dataStart) {
    throw new Error('Unexpected ASAR format');
  }
  const header = JSON.parse(bytes.subarray(16, 16 + headerLen).toString('utf8'));
  return { header, dataStart };
}

function listEntries(header) {
  const map = new Map();
  (function walk(tree, prefix) {
    for (const [name, item] of Object.entries(tree.files || {})) {
      const p = prefix ? `${prefix}/${name}` : name;
      if (item.files) walk(item, p);
      else map.set(p, item);
    }
  })(header, '');
  return map;
}

function readPackedText(bytes, filePath) {
  const { header, dataStart } = parseAsar(bytes);
  const item = listEntries(header).get(filePath);
  if (!item || item.unpacked || item.link) return null;
  const off = Number(item.offset);
  const size = Number(item.size);
  if (!Number.isFinite(off) || !Number.isFinite(size) || off < 0 || size < 0 || dataStart + off + size > bytes.length) {
    throw new Error('Unexpected ASAR entry bounds');
  }
  return bytes.subarray(dataStart + off, dataStart + off + size).toString('utf8');
}

function scanFuseBuffer(buf, limit, state) {
  let pos = 0;
  while ((pos = buf.indexOf(FUSE_SENTINEL, pos)) >= 0 && pos < limit) {
    const wire = pos + FUSE_SENTINEL.length;
    pos++;
    if (wire + 2 > buf.length || buf[wire] !== 1) {
      state.seenUnknown = true;
      continue;
    }
    const len = buf[wire + 1];
    if (len <= 4 || wire + 2 + len > buf.length) {
      state.seenUnknown = true;
      continue;
    }
    const flag = buf.subarray(wire + 2, wire + 2 + len).toString('latin1')[4];
    if (flag === '1') return 'on';
    if (flag === '0') state.seenOff = true;
    else state.seenUnknown = true;
  }
  return null;
}

function checkAsarIntegrityFuse(targetDir) {
  const exe = process.platform === 'darwin'
    ? path.join(targetDir, 'Frameworks', 'Electron Framework.framework', 'Electron Framework')
    : process.platform === 'win32'
    ? path.join(targetDir, 'Antigravity.exe')
    : [path.join(targetDir, 'antigravity'), path.join(targetDir, 'Antigravity')].find(isFile) || path.join(targetDir, 'antigravity');

  if (!isFile(exe)) return 'unknown';
  const state = { seenOff: false, seenUnknown: false };
  let fd;
  try {
    fd = fs.openSync(exe, 'r');
    const CHUNK = 4 * 1024 * 1024;
    const TAIL = 512;
    const buf = Buffer.allocUnsafe(CHUNK + TAIL);
    let pos = 0;
    for (;;) {
      const n = fs.readSync(fd, buf, 0, buf.length, pos);
      if (n <= 0) break;
      const eof = n < buf.length;
      const limit = eof ? n : n - TAIL;
      const hit = scanFuseBuffer(buf.subarray(0, n), limit, state);
      if (hit === 'on') return 'on';
      if (eof) break;
      pos += limit;
    }
    return !state.seenUnknown && state.seenOff ? 'off' : 'unknown';
  } catch {
    return 'unknown';
  } finally {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch {}
    }
  }
}

function compiles(source, filename) {
  try {
    new vm.Script(`(function (exports, require, module, __filename, __dirname) {${source}\n})`, { filename });
    return true;
  } catch {
    return false;
  }
}

function inspectArchive(originalBytes, bundleScript, targetDir) {
  const errors = [];
  const warnings = [];
  let pkg = {};
  try {
    pkg = JSON.parse(readPackedText(originalBytes, 'package.json') || '{}');
  } catch {}
  const preload = readPackedText(originalBytes, 'dist/preload.js');
  if (pkg.productName !== 'Antigravity') {
    errors.push('package.json does not describe Antigravity');
  }
  if (preload === null) {
    errors.push('dist/preload.js is missing or not packed in app.asar');
  }
  if (preload && preload.includes(MARKER)) {
    errors.push('app.asar already contains JJK theme without a matching backup');
  }
  if (preload !== null && !compiles(`${preload}\n\n${MARKER}\n${bundleScript}`, 'dist/preload.js')) {
    errors.push('patched dist/preload.js failed syntax check');
  }
  const fuse = checkAsarIntegrityFuse(targetDir);
  if (fuse === 'on') {
    errors.push('Electron ASAR integrity validation fuse is enabled; refusing to patch');
  } else if (fuse === 'unknown') {
    warnings.push('could not read Electron integrity fuse from executable');
  }
  return { version: pkg.version || 'unknown', errors, warnings };
}

function repackArchive(originalBytes, bundleScript) {
  const { header, dataStart } = parseAsar(originalBytes);
  const chunks = [];
  let offset = 0;

  function walk(tree, prefix = '') {
    for (const [name, item] of Object.entries(tree.files || {})) {
      const p = prefix ? `${prefix}/${name}` : name;
      if (item.files) {
        walk(item, p);
        continue;
      }
      if (item.unpacked || item.link) continue;
      const off = Number(item.offset);
      const sz = Number(item.size);
      if (!Number.isFinite(off) || !Number.isFinite(sz) || off < 0 || sz < 0 || dataStart + off + sz > originalBytes.length) {
        throw new Error('Unexpected ASAR format during repack');
      }
      let content = originalBytes.subarray(dataStart + off, dataStart + off + sz);
      if (p === 'dist/preload.js') {
        content = Buffer.concat([content, Buffer.from(`\n\n${MARKER}\n`, 'utf8'), Buffer.from(bundleScript, 'utf8')]);
        const blockSize = (item.integrity && item.integrity.blockSize) || 4194304;
        const blocks = [];
        for (let i = 0; i < content.length; i += blockSize) {
          blocks.push(sha256(content.subarray(i, i + blockSize)));
        }
        item.integrity = { algorithm: 'SHA256', hash: sha256(content), blockSize, blocks };
      }
      item.offset = String(offset);
      item.size = content.length;
      offset += content.length;
      chunks.push(content);
    }
  }

  walk(header);
  const jsonBuf = Buffer.from(JSON.stringify(header), 'utf8');
  const padded = Math.ceil((4 + jsonBuf.length) / 4) * 4;
  const head = Buffer.alloc(4 + padded);
  head.writeUInt32LE(padded, 0);
  head.writeUInt32LE(jsonBuf.length, 4);
  jsonBuf.copy(head, 8);
  const sizeBuf = Buffer.alloc(8);
  sizeBuf.writeUInt32LE(4, 0);
  sizeBuf.writeUInt32LE(head.length, 4);
  const output = Buffer.concat([sizeBuf, head, ...chunks]);

  const decoded = parseAsar(output);
  function verify(tree) {
    for (const item of Object.values(tree.files || {})) {
      if (item.files) {
        verify(item);
        continue;
      }
      if (item.unpacked || item.link) continue;
      const data = output.subarray(decoded.dataStart + Number(item.offset), decoded.dataStart + Number(item.offset) + item.size);
      if (data.length !== item.size) throw new Error('Repacked ASAR size verification failed');
      if (item.integrity) {
        if (sha256(data) !== item.integrity.hash) throw new Error('Repacked ASAR hash verification failed');
        if (Array.isArray(item.integrity.blocks)) {
          const bs = item.integrity.blockSize || 4194304;
          for (let i = 0, bi = 0; i < data.length; i += bs, bi++) {
            if (sha256(data.subarray(i, i + bs)) !== item.integrity.blocks[bi]) {
              throw new Error('Repacked ASAR block hash verification failed');
            }
          }
        }
      }
    }
  }
  verify(decoded.header);
  return output;
}

function replaceAtomic(bytes, targetPath) {
  const tempPath = `${targetPath}.jjk-theme.tmp.${process.pid}.${Date.now()}`;
  try {
    fs.writeFileSync(tempPath, bytes);
    fs.renameSync(tempPath, targetPath);
  } catch (e) {
    try { fs.unlinkSync(tempPath); } catch {}
    if (e.code === 'EBUSY') {
      throw new Error('app.asar is currently in use. Close Antigravity completely (including system tray) and retry.');
    }
    if (e.code === 'EACCES' || e.code === 'EPERM') {
      throw new Error(`Permission denied writing to ${targetPath}. Close Antigravity or run terminal as Administrator.`);
    }
    throw e;
  }
}

function readReceipt(receiptPath) {
  if (!isFile(receiptPath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(receiptPath, 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    throw new Error(`Corrupt receipt file at ${receiptPath}`);
  }
}

function loadBundleScript(baseDir) {
  const art = fs.readFileSync(path.join(baseDir, 'jjk-art-data.js'), 'utf8');
  const scenes = fs.readFileSync(path.join(baseDir, 'jjk-scenes.js'), 'utf8');
  const theme = fs.readFileSync(path.join(baseDir, 'jjk-theme.js'), 'utf8');
  return `${art}\n${scenes}\n${theme}`;
}

function main(argv = process.argv, baseDir = __dirname) {
  let action = argv[2];
  if (action === 'uninstall') action = 'restore';
  if (!['install', 'restore', 'verify', 'status'].includes(action)) {
    throw new Error('Usage: node manage-jjk-theme.cjs <install|verify|status|uninstall|restore> [app-or-asar-path]');
  }

  const archive = resolveArchive(argv[3]);
  if (!archive || !isFile(archive)) {
    throw new Error(`Antigravity app.asar not found at: ${archive || '(empty)'}`);
  }

  if (action === 'install' && isSignedMacBundle(archive)) {
    throw new Error('Refusing to patch a signed macOS app bundle because modifying app.asar breaks its code signature.');
  }

  const appDir = appDirOf(archive);
  const backupPath = `${archive}.jjk-theme.backup`;
  const receiptPath = `${archive}.jjk-theme.json`;
  const current = fs.readFileSync(archive);
  const digest = sha256(current);
  const receipt = readReceipt(receiptPath);

  if (action === 'restore') {
    if (!receipt || !isFile(backupPath)) {
      throw new Error('No JJK theme backup found to restore.');
    }
    if (digest === receipt.original) {
      console.log('Original Antigravity archive is already restored.');
      return;
    }
    if (digest !== receipt.patched) {
      throw new Error('app.asar changed since installation (likely an Antigravity update already removed the theme). Nothing to restore.');
    }
    const backupBytes = fs.readFileSync(backupPath);
    if (sha256(backupBytes) !== receipt.original) {
      throw new Error('Backup checksum mismatch; refusing to restore.');
    }
    replaceAtomic(backupBytes, archive);
    console.log(`Original Antigravity ${receipt.version || ''} restored successfully.`);
    return;
  }

  let original = current;
  let state = 'not installed';
  if (receipt && digest === receipt.patched) {
    if (!isFile(backupPath)) throw new Error('Theme is installed but backup file is missing.');
    original = fs.readFileSync(backupPath);
    if (sha256(original) !== receipt.original) throw new Error('Original backup checksum mismatch.');
    state = 'installed';
  } else if (receipt && digest !== receipt.original) {
    state = 'removed by app update';
  }

  const bundleScript = loadBundleScript(baseDir);
  const report = inspectArchive(original, bundleScript, appDir);
  const label = `Antigravity ${report.version}`;
  for (const w of report.warnings) console.warn(`Note: ${w}`);

  if (action === 'status') {
    console.log(`${label}: JJK theme ${state}.`);
    console.log(report.errors.length ? `Cannot patch:\n - ${report.errors.join('\n - ')}` : 'Ready to patch.');
    return;
  }

  if (report.errors.length) {
    throw new Error(`Cannot patch ${label}:\n - ${report.errors.join('\n - ')}`);
  }

  const patched = repackArchive(original, bundleScript);
  if (action === 'verify') {
    console.log(`${label}: dry-run repack verified with intact SHA-256 hashes. No files changed.`);
    return;
  }

  if (digest === sha256(patched)) {
    console.log(`Latest JJK theme is already installed for ${label}.`);
    return;
  }

  let createdBackup = false;
  let swapped = false;
  try {
    if (!isFile(backupPath)) {
      fs.writeFileSync(backupPath, original, { flag: 'wx' });
      createdBackup = true;
    }
    const nextReceipt = {
      version: report.version,
      original: sha256(original),
      patched: sha256(patched),
      installedAt: new Date().toISOString(),
      backup: backupPath
    };
    replaceAtomic(patched, archive);
    swapped = true;
    replaceAtomic(Buffer.from(JSON.stringify(nextReceipt, null, 2), 'utf8'), receiptPath);
    console.log(`Installed JJK theme for ${label}. Backup saved at: ${backupPath}`);
  } catch (e) {
    if (swapped) {
      try { replaceAtomic(original, archive); } catch {}
    }
    if (createdBackup) {
      try { fs.unlinkSync(backupPath); } catch {}
    }
    throw e;
  }
}

if (require.main === module) {
  try {
    main();
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}

module.exports = {
  parseAsar,
  readPackedText,
  inspectArchive,
  repackArchive,
  main,
  MARKER
};
