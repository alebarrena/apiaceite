require('dotenv').config();
const express = require('express');
const routes = require('./src/routes');
const scraper = require('./src/scraper');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

app.get('/health', (req, res) => res.json({ ok: true, service: 'apiaceite' }));

app.use('/api', routes);

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\nCerrando navegador...');
  await scraper.closeBrowser();
  process.exit(0);
});

app.listen(PORT, () => {
  console.log(`API Aceite corriendo en http://localhost:${PORT}`);
  console.log('Endpoints disponibles:');
  console.log('  GET /api/fabricantes');
  console.log('  GET /api/modelos?fabricante=<nombre>');
  console.log('  GET /api/motores?fabricante=<nombre>&modelo=<nombre>');
  console.log('  GET /api/aceite?fabricante=<nombre>&modelo=<nombre>&motor=<nombre>');
  console.log('  POST /api/aceite  { fabricante, modelo, motor }');
});
