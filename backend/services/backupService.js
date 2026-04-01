/**
 * backupService.js — Sauvegarde (mysqldump) et restauration
 */

const { exec, spawn } = require('child_process');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

function getDbConfig() {
  return {
    host:     process.env.DB_HOST     || 'localhost',
    port:     process.env.DB_PORT     || '3306',
    user:     process.env.DB_USER     || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME     || 'pharmacie',
    dumpPath: process.env.MYSQL_DUMP_PATH || 'mysqldump',
    cliPath:  process.env.MYSQL_CLI_PATH  || 'mysql',
  };
}

/**
 * Génère un dump SQL et le stream vers la réponse HTTP
 */
exports.generateDump = (res) => {
  return new Promise((resolve, reject) => {
    const cfg = getDbConfig();

    const date     = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const filename = `pharmacie_backup_${date}.sql`;

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    // Construire la commande mysqldump sans passer le mot de passe via shell string
    const args = [
      `-h${cfg.host}`,
      `-P${cfg.port}`,
      `-u${cfg.user}`,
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
        res.status(500).json({ error: 'mysqldump introuvable. Vérifiez MYSQL_DUMP_PATH dans .env' });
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

    const fs = require('fs');
    const input = fs.createReadStream(filePath);
    input.pipe(child.stdin);

    let stderr = '';
    child.stderr.on('data', (d) => { stderr += d.toString(); });

    child.on('error', (err) => {
      reject(new Error('mysql CLI introuvable. Vérifiez MYSQL_CLI_PATH dans .env'));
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
