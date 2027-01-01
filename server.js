'use strict';

const express = require('express');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const ROOT = __dirname;

const PUBLIC_FILES = new Set([
  '/index.html',
  '/app.js',
  '/futuro.js',
  '/gate.js',
  '/styles.css',
  '/sw.js',
  '/aviso-atualizacao.js',
  '/versao.json',
  '/manifest.webmanifest',
  '/icon.svg',
  '/icon-180.png',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-512-maskable.png'
]);

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

app.disable('x-powered-by');

app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return next();
  }
  const reqPath = req.path === '/' ? '/index.html' : req.path;
  if (!PUBLIC_FILES.has(reqPath)) {
    return next();
  }
  const ext = path.extname(reqPath);
  if (CONTENT_TYPES[ext]) {
    res.setHeader('Content-Type', CONTENT_TYPES[ext]);
  }
  if (reqPath === '/sw.js' || reqPath === '/index.html') {
    res.setHeader('Cache-Control', 'no-cache');
  }
  res.sendFile(path.join(ROOT, reqPath.slice(1)));
});

app.use((req, res) => {
  if (req.method === 'GET' && req.accepts('html')) {
    res.setHeader('Cache-Control', 'no-cache');
    return res.sendFile(path.join(ROOT, 'index.html'));
  }
  res.status(404).end();
});

app.listen(PORT, HOST, () => {
  process.stdout.write(`Meus Recibos JP running at http://${HOST}:${PORT}\n`);
});
