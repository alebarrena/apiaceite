const express = require('express');
const router = express.Router();
const scraper = require('./scraper');

// GET /api/fabricantes
// Lista todos los fabricantes disponibles
router.get('/fabricantes', async (req, res) => {
  try {
    const data = await scraper.getManufacturers();
    res.json({ ok: true, total: data.length, data });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// GET /api/modelos?fabricante=Toyota
// Lista los modelos de un fabricante
router.get('/modelos', async (req, res) => {
  const { fabricante } = req.query;
  if (!fabricante) return res.status(400).json({ ok: false, error: 'Parámetro fabricante requerido' });

  try {
    const data = await scraper.getModels(fabricante);
    res.json({ ok: true, fabricante, total: data.length, data });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// GET /api/motores?fabricante=Toyota&modelo=Corolla%20(07-13)
// Lista los motores disponibles para el fabricante y modelo
router.get('/motores', async (req, res) => {
  const { fabricante, modelo } = req.query;
  if (!fabricante || !modelo)
    return res.status(400).json({ ok: false, error: 'Parámetros fabricante y modelo requeridos' });

  try {
    const data = await scraper.getEngines(fabricante, modelo);
    res.json({ ok: true, fabricante, modelo, total: data.length, data });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// GET /api/aceite?fabricante=Toyota&modelo=Corolla%20(07-13)&motor=1.6
// Obtiene información de aceite para el vehículo especificado
router.get('/aceite', async (req, res) => {
  const { fabricante, modelo, motor } = req.query;
  if (!fabricante || !modelo || !motor)
    return res.status(400).json({ ok: false, error: 'Parámetros fabricante, modelo y motor requeridos' });

  try {
    const data = await scraper.getOilInfo(fabricante, modelo, motor);
    res.json({ ok: true, data });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/aceite  { "fabricante": "Toyota", "modelo": "Corolla (07-13)", "motor": "1.6" }
router.post('/aceite', async (req, res) => {
  const { fabricante, modelo, motor } = req.body;
  if (!fabricante || !modelo || !motor)
    return res.status(400).json({ ok: false, error: 'Body debe incluir fabricante, modelo y motor' });

  try {
    const data = await scraper.getOilInfo(fabricante, modelo, motor);
    res.json({ ok: true, data });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// GET /api/aceite/:codigo  (acceso directo por código de vehículo Autodata, ej: CHE17359)
router.get('/aceite/:codigo', async (req, res) => {
  const { codigo } = req.params;
  try {
    const data = await scraper.getOilInfoByCode(codigo);
    res.json({ ok: true, data });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

module.exports = router;
