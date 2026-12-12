// Solo arranque: configuración, conexión a MongoDB y datos de ejemplo.
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { crearApp } = require('./src/app');
const repositorio = require('./src/repositorio-mongo');
const { sembrar } = require('./src/semilla');

const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
const semilla = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed.json'), 'utf8'));

const PORT = process.env.PORT || config.puerto;
const MONGODB_URI = process.env.MONGODB_URI || `mongodb://localhost:27017/${config.baseDeDatos}`;
const JWT_SECRET = process.env.JWT_SECRET || 'secreto-de-desarrollo-cambiar';
if (!process.env.JWT_SECRET) console.warn('AVISO: JWT_SECRET no definido, se usa el secreto de desarrollo');

const app = crearApp({
  repositorio,
  jwtSecret: JWT_SECRET,
  jwtExpira: process.env.JWT_EXPIRA || '8h',
  claveInterna: process.env.CLAVE_INTERNA || '',
  nombre: config.nombre,
});

async function conectar() {
  for (let intento = 1; intento <= 30; intento++) {
    try {
      await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
      return;
    } catch (error) {
      console.log(`Esperando la base de datos (${intento}/30)`);
      await new Promise((resolver) => setTimeout(resolver, 2000));
    }
  }
  throw new Error('No se pudo conectar a la base de datos');
}

app.listen(PORT, () => console.log(`${config.nombre} escuchando en el puerto ${PORT}`));

conectar()
  .then(() => sembrar(repositorio, semilla))
  .then((creados) => creados && console.log(`Usuarios de ejemplo cargados: ${creados}`))
  .catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
