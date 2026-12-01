const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '../..');
const KB_UPLOAD_DIR = path.join(ROOT_DIR, 'backend', 'uploads', 'knowledge-base');
const META_FILE = path.join(KB_UPLOAD_DIR, 'metadata.json');
const TPL_FILE = path.join(KB_UPLOAD_DIR, 'templates.json');

function readJsonArraySafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return [];
    const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function mergeByKey(primaryList, backupList, keyField) {
  const seen = new Set();
  const merged = [];
  for (const item of [...primaryList, ...backupList]) {
    if (!item || typeof item !== 'object') continue;
    const key = item[keyField];
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }
  return merged;
}

function runSafePull() {
  console.log('[SafePull] Backing up local Knowledge Base runtime metadata...');
  const localMetaBackup = readJsonArraySafe(META_FILE);
  const localTplBackup = readJsonArraySafe(TPL_FILE);

  console.log('[SafePull] Fetching latest commits from origin/main...');
  execSync('git fetch origin main', { cwd: ROOT_DIR, stdio: 'inherit' });

  // Remove potentially untracked runtime JSONs before reset (already backed up in memory above)
  if (fs.existsSync(TPL_FILE)) {
    try { fs.unlinkSync(TPL_FILE); } catch {}
  }

  console.log('[SafePull] Aligning working tree to origin/main (preserving untracked uploads & .env)...');
  execSync('git reset --hard origin/main', { cwd: ROOT_DIR, stdio: 'inherit' });

  // Merge back any custom KB entries created on the deployment server whose files still exist
  if (!fs.existsSync(KB_UPLOAD_DIR)) {
    fs.mkdirSync(KB_UPLOAD_DIR, { recursive: true });
  }

  const repoMeta = readJsonArraySafe(META_FILE);
  const validLocalMeta = localMetaBackup.filter((m) => {
    if (!m || !m.storedFileName) return false;
    return fs.existsSync(path.join(KB_UPLOAD_DIR, m.storedFileName));
  });
  const mergedMeta = mergeByKey(repoMeta, validLocalMeta, 'id');
  fs.writeFileSync(META_FILE, JSON.stringify(mergedMeta, null, 2), 'utf8');

  const repoTpls = readJsonArraySafe(TPL_FILE);
  const mergedTpls = mergeByKey(repoTpls, localTplBackup, 'id');
  fs.writeFileSync(TPL_FILE, JSON.stringify(mergedTpls, null, 2), 'utf8');

  const headHash = execSync('git rev-parse --short HEAD', { cwd: ROOT_DIR, encoding: 'utf8' }).trim();
  console.log(`[SafePull] Successfully synced to origin/main (#${headHash}). KB entries: ${mergedMeta.length}, templates: ${mergedTpls.length}`);
  return headHash;
}

if (require.main === module) {
  try {
    runSafePull();
  } catch (err) {
    console.error('[SafePull] ERROR during git sync:', err.message || err);
    process.exit(1);
  }
}

module.exports = { runSafePull };
