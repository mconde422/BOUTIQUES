/**
 * backupService.js — Sauvegarde (mysqldump) et restauration
 */

const { spawn } = require('child_process');
const fs   = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

// Emplacements standards d'une installation MySQL sous Windows, utilisés en
// dernier recours si MYSQL_DUMP_PATH/MYSQL_CLIENT_PATH/MYSQL_BIN_DIR sont absents.
const WINDOWS_GLOB_DIRS = [
  'C:\\Program Files\\MySQL',
  'C:\\Program Files (x86)\\MySQL',
];
const XAMPP_BIN_DIR = 'C:\\xampp\\mysql\\bin';

function findInGlobDirs(baseDirs, exeName) {
  for (const base of baseDirs) {
    try {
      if (!fs.existsSync(base)) continue;
      for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const candidate = path.join(base, entry.name, 'bin', exeName);
        if (fs.existsSync(candidate)) return candidate;
      }
    } catch (_) { /* ignoré : on tente les autres emplacements */ }
  }
  const xampp = path.join(XAMPP_BIN_DIR, exeName);
  if (fs.existsSync(xampp)) return xampp;
  return null;
}

function resolveDumpPath() {
  if (process.env.MYSQL_DUMP_PATH) return process.env.MYSQL_DUMP_PATH;
  if (process.env.MYSQL_BIN_DIR)   return path.join(process.env.MYSQL_BIN_DIR, 'mysqldump.exe');
  return findInGlobDirs(WINDOWS_GLOB_DIRS, 'mysqldump.exe') || 'mysqldump';
}

function resolveCliPath() {
  // MYSQL_CLIENT_PATH est le nom actuel ; MYSQL_CLI_PATH reste supporté pour compatibilité
  // avec les installations existantes.
  if (process.env.MYSQL_CLIENT_PATH) return process.env.MYSQL_CLIENT_PATH;
  if (process.env.MYSQL_CLI_PATH)    return process.env.MYSQL_CLI_PATH;
  if (process.env.MYSQL_BIN_DIR)     return path.join(process.env.MYSQL_BIN_DIR, 'mysql.exe');
  return findInGlobDirs(WINDOWS_GLOB_DIRS, 'mysql.exe') || 'mysql';
}

function getDbConfig() {
  return {
    host:     process.env.DB_HOST     || 'localhost',
    port:     process.env.DB_PORT     || '3306',
    user:     process.env.DB_USER     || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME     || 'boutique',
    dumpPath: resolveDumpPath(),
    cliPath:  resolveCliPath(),
  };
}

/**
 * Génère un dump SQL et le stream vers la réponse HTTP
 */
exports.generateDump = (res) => {
  return new Promise((resolve, reject) => {
    const cfg = getDbConfig();

    const date     = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const filename = `boutique_backup_${date}.sql`;

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    // Construire la commande mysqldump sans passer le mot de passe via shell string
    const args = [
      `-h${cfg.host}`,
      `-P${cfg.port}`,
      `-u${cfg.user}`,
      `--single-transaction`,
      `--databases`,
      cfg.database,
      '--add-drop-database',
      '--routines',
      '--triggers',
    ];

    if (cfg.password) {
      args.unshift(`-p${cfg.password}`);
    }

    const child = spawn(cfg.dumpPath, args);

    child.stdout.pipe(res);

    let stderr = '';
    child.stderr.on('data', (data) => { stderr += data.toString(); });

    child.on('error', (err) => {
      console.error('mysqldump erreur:', err.message);
      if (!res.headersSent) {
        res.status(500).json({ error: `mysqldump introuvable (${cfg.dumpPath}). Vérifiez MYSQL_DUMP_PATH ou MYSQL_BIN_DIR dans .env` });
      }
      reject(err);
    });

    child.on('close', (code) => {
      if (code !== 0) {
        console.error('mysqldump stderr:', stderr);
        if (!res.headersSent) {
          res.status(500).json({ error: 'Échec de la sauvegarde. ' + stderr });
        }
        reject(new Error(stderr));
      } else {
        resolve();
      }
    });
  });
};

/**
 * Restaure la base depuis un fichier .sql
 */
exports.restoreFromFile = (filePath) => {
  return new Promise((resolve, reject) => {
    const cfg = getDbConfig();

    const args = [
      `-h${cfg.host}`,
      `-P${cfg.port}`,
      `-u${cfg.user}`,
    ];

    if (cfg.password) {
      args.push(`-p${cfg.password}`);
    }

    // Pas de database ici car le dump contient CREATE DATABASE + USE
    const child = spawn(cfg.cliPath, args, { stdio: ['pipe', 'pipe', 'pipe'] });

    const input = fs.createReadStream(filePath);
    input.pipe(child.stdin);

    let stderr = '';
    child.stderr.on('data', (d) => { stderr += d.toString(); });

    child.on('error', (err) => {
      reject(new Error(`mysql CLI introuvable (${cfg.cliPath}). Vérifiez MYSQL_CLIENT_PATH ou MYSQL_BIN_DIR dans .env`));
    });

    child.on('close', (code) => {
      if (code !== 0) {
        reject(new Error('Restauration échouée : ' + stderr));
      } else {
        resolve();
      }
    });
  });
};
