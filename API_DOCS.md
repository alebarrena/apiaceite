# API Aceite — Documentación

**Base URL:** `https://apiaceite.prismasoluciones.cl`

---

## Descripción general

API REST que entrega información de aceite de motor recomendado para vehículos, consultando la base de datos de Autodata. El flujo normal es: obtener fabricantes → obtener modelos → obtener motores → consultar aceite.

---

## Respuestas

Todas las respuestas retornan JSON con el campo `ok: true` en caso de éxito, o `ok: false` con un campo `error` descriptivo en caso de fallo.

```json
// Éxito
{ "ok": true, "data": { ... } }

// Error
{ "ok": false, "error": "Descripción del error" }
```

**Códigos HTTP:**
| Código | Significado |
|--------|-------------|
| `200` | OK |
| `400` | Parámetro faltante o inválido |
| `500` | Error interno (credenciales, vehículo no encontrado, etc.) |

---

## Endpoints

### 1. Listar fabricantes

```
GET /api/fabricantes
```

Retorna la lista completa de fabricantes disponibles en Autodata.

**Parámetros:** ninguno

**Respuesta:**
```json
{
  "ok": true,
  "total": 87,
  "data": [
    "Alfa Romeo",
    "Audi",
    "BMW",
    "Chevrolet",
    "Citroën",
    "Fiat",
    "Ford",
    "Honda",
    "Hyundai",
    "Kia",
    "Mazda",
    "Mercedes-Benz",
    "Nissan",
    "Peugeot",
    "Renault",
    "Suzuki",
    "Toyota",
    "Volkswagen",
    "..."
  ]
}
```

> ⚠️ La primera llamada del día puede tardar 5–10 segundos porque la API inicia sesión en Autodata. Las siguientes son inmediatas.

---

### 2. Listar modelos

```
GET /api/modelos?fabricante={fabricante}
```

Retorna los modelos disponibles para un fabricante. El nombre del fabricante debe coincidir exactamente con los valores retornados por `/api/fabricantes`.

**Parámetros:**
| Parámetro | Tipo | Requerido | Descripción |
|-----------|------|-----------|-------------|
| `fabricante` | string | ✅ | Nombre del fabricante (exacto, case-insensitive) |

**Ejemplo:**
```
GET /api/modelos?fabricante=Toyota
```

**Respuesta:**
```json
{
  "ok": true,
  "fabricante": "Toyota",
  "total": 42,
  "data": [
    "Auris (07-12)",
    "Auris (13-19)",
    "Camry (02-06)",
    "Corolla (02-07)",
    "Corolla (07-13)",
    "Corolla (13-18)",
    "Hilux (05-11)",
    "Hilux (11-15)",
    "Yaris (06-11)",
    "..."
  ]
}
```

---

### 3. Listar motores

```
GET /api/motores?fabricante={fabricante}&modelo={modelo}
```

Retorna los motores disponibles para un fabricante y modelo. El modelo debe coincidir con los valores retornados por `/api/modelos`.

**Parámetros:**
| Parámetro | Tipo | Requerido | Descripción |
|-----------|------|-----------|-------------|
| `fabricante` | string | ✅ | Nombre del fabricante |
| `modelo` | string | ✅ | Nombre del modelo (exacto) |

**Ejemplo:**
```
GET /api/motores?fabricante=Toyota&modelo=Corolla%20(07-13)
```

**Respuesta:**
```json
{
  "ok": true,
  "fabricante": "Toyota",
  "modelo": "Corolla (07-13)",
  "total": 5,
  "data": [
    {
      "motor": "1.4 D-4D",
      "codigo_motor": "1ND-TV",
      "kw": 66,
      "hp": 90,
      "combustible": "Diesel",
      "anios": "2004-2009",
      "mid": "TOY17359"
    },
    {
      "motor": "1.6",
      "codigo_motor": "3ZZ-FE",
      "kw": 81,
      "hp": 110,
      "combustible": "Gasolina",
      "anios": "2007-2013",
      "mid": "TOY17360"
    },
    {
      "motor": "1.8",
      "codigo_motor": "2ZR-FE",
      "kw": 100,
      "hp": 136,
      "combustible": "Gasolina",
      "anios": "2007-2013",
      "mid": "TOY17361"
    }
  ]
}
```

**Campos del motor:**
| Campo | Descripción |
|-------|-------------|
| `motor` | Descripción legible (litros + extra info) |
| `codigo_motor` | Código oficial del motor |
| `kw` | Potencia en kilovatios |
| `hp` | Potencia en caballos de fuerza (DIN) |
| `combustible` | `Gasolina`, `Diesel` u otro |
| `anios` | Rango de años del vehículo |
| `mid` | Identificador interno Autodata (útil para `/api/aceite/:codigo`) |

---

### 4. Consultar aceite recomendado (GET)

```
GET /api/aceite?fabricante={fabricante}&modelo={modelo}&motor={motor}
```

Retorna la especificación de aceite recomendado para el vehículo. El `motor` puede ser la descripción parcial (ej: `"1.6"`) o el nombre completo (ej: `"1.6 3ZZ-FE"`).

**Parámetros:**
| Parámetro | Tipo | Requerido | Descripción |
|-----------|------|-----------|-------------|
| `fabricante` | string | ✅ | Nombre del fabricante |
| `modelo` | string | ✅ | Nombre del modelo |
| `motor` | string | ✅ | Descripción o litros del motor |

**Ejemplo:**
```
GET /api/aceite?fabricante=Toyota&modelo=Corolla%20(07-13)&motor=1.6
```

**Respuesta:**
```json
{
  "ok": true,
  "data": {
    "vehiculo": {
      "codigo_vehiculo": "TOY17360",
      "descripcion": "Toyota Corolla 1.6 (07-13)"
    },
    "capacidad_llenado": "4.2 litros",
    "nota_capacidad": "Motor con filtro",
    "aceites": [
      {
        "Viscosidad": "5W-30",
        "Especificación": "ACEA C2",
        "Aprobación OEM": "Toyota 08880-80846"
      },
      {
        "Viscosidad": "0W-20",
        "Especificación": "ACEA C2",
        "Aprobación OEM": "Toyota 08880-80846"
      }
    ],
    "url": "https://workshop.autodata-group.com/w2/engine-oil/TOY17360"
  }
}
```

---

### 5. Consultar aceite recomendado (POST)

```
POST /api/aceite
Content-Type: application/json
```

Mismo resultado que el GET pero enviando los parámetros en el body. Útil cuando los nombres tienen caracteres especiales.

**Body:**
```json
{
  "fabricante": "Toyota",
  "modelo": "Corolla (07-13)",
  "motor": "1.6"
}
```

**Respuesta:** idéntica al GET `/api/aceite`.

---

### 6. Consultar aceite por código de vehículo

```
GET /api/aceite/:codigo
```

Acceso directo usando el `mid` obtenido en `/api/motores`. Es el endpoint más rápido porque omite los pasos de búsqueda.

**Parámetros:**
| Parámetro | Tipo | Requerido | Descripción |
|-----------|------|-----------|-------------|
| `codigo` | string | ✅ | Código `mid` de Autodata (ej: `TOY17360`) |

**Ejemplo:**
```
GET /api/aceite/TOY17360
```

**Respuesta:** idéntica al GET `/api/aceite` con nombre.

---

### 7. Health check

```
GET /health
```

Verifica que la API está operativa.

**Respuesta:**
```json
{ "ok": true, "service": "apiaceite" }
```

---

## Flujo recomendado

```
1. GET /api/fabricantes          → elegir fabricante de la lista
2. GET /api/modelos?fabricante=X → elegir modelo de la lista
3. GET /api/motores?fabricante=X&modelo=Y → elegir motor, guardar el campo "mid"
4. GET /api/aceite/:mid          → obtener aceite recomendado (más rápido)
```

---

## Ejemplos con curl

```bash
# Listar fabricantes
curl https://apiaceite.prismasoluciones.cl/api/fabricantes

# Modelos Toyota
curl "https://apiaceite.prismasoluciones.cl/api/modelos?fabricante=Toyota"

# Motores Corolla
curl "https://apiaceite.prismasoluciones.cl/api/motores?fabricante=Toyota&modelo=Corolla%20(07-13)"

# Aceite por nombre
curl "https://apiaceite.prismasoluciones.cl/api/aceite?fabricante=Toyota&modelo=Corolla%20(07-13)&motor=1.6"

# Aceite por código (más rápido)
curl "https://apiaceite.prismasoluciones.cl/api/aceite/TOY17360"

# Aceite vía POST
curl -X POST https://apiaceite.prismasoluciones.cl/api/aceite \
  -H "Content-Type: application/json" \
  -d '{"fabricante":"Toyota","modelo":"Corolla (07-13)","motor":"1.6"}'
```

---

## Consideraciones

- **Tiempo de respuesta:** La primera llamada del día puede tardar hasta 10 segundos (login en Autodata). Las siguientes son inmediatas gracias al pool de sesión.
- **Nombres exactos:** Los valores de `fabricante` y `modelo` deben ser exactamente los retornados por los endpoints de lista (la comparación es case-insensitive).
- **Codificación URL:** Los espacios y paréntesis en la URL deben ir codificados: espacio = `%20`, `(` = `%28`, `)` = `%29`. La mayoría de clientes HTTP lo hacen automáticamente.
- **Sin autenticación:** La API no requiere API key ni token.
