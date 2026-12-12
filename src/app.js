// Rutas y reglas del servicio. Recibe el repositorio para poder probarlo sin MongoDB.
const express = require('express');
const { cifrar, coincide, firmarToken } = require('./seguridad');
const {
  esTexto, esIdValido, normalizarCorreo, validarNuevoUsuario, validarCambios, validarFiltros,
} = require('./validaciones');

// Lo único que sale del servicio: nunca el hash de la contraseña.
const publico = ({ usuario_id, nombre, correo, rol, activo }) => ({ usuario_id, nombre, correo, rol, activo });

// Express 4 no captura los errores de funciones async: esto los manda al manejador final.
const asincrona = (manejador) => (req, res, next) => manejador(req, res, next).catch(next);

const invalidos = (res, campos) => res.status(400).json({ error: 'Datos inválidos o faltantes', campos });
const noEncontrado = (res) => res.status(404).json({ error: 'Usuario no encontrado' });

function crearApp({ repositorio, jwtSecret, jwtExpira = '8h', claveInterna = '', nombre = 'ms-usuarios' }) {
  const app = express();
  app.use(express.json());

  app.get('/ping', (req, res) => res.json({ servicio: nombre, estado: 'ok' }));

  app.get('/health', asincrona(async (req, res) => {
    try {
      await repositorio.ping();
      res.json({ servicio: nombre, estado: 'ok', baseDeDatos: 'ok', fecha: new Date().toISOString() });
    } catch (error) {
      res.status(503).json({ servicio: nombre, estado: 'error', baseDeDatos: 'sin conexion' });
    }
  }));

  // Si se define CLAVE_INTERNA, solo se atienden peticiones que la envíen (ADR-0013).
  app.use((req, res, next) => {
    if (!claveInterna || req.get('x-clave-interna') === claveInterna) return next();
    res.status(401).json({ error: 'Clave interna inválida' });
  });

  app.use((req, res, next) => {
    if (repositorio.lista()) return next();
    res.status(503).json({ error: 'Base de datos no disponible todavía' });
  });

  // Se compara contra este hash cuando el correo no existe, para que la respuesta tarde parecido.
  const hashDeRelleno = cifrar('relleno-sin-uso');

  app.post('/usuarios/login', asincrona(async (req, res) => {
    const { correo, contrasena } = req.body || {};
    const faltan = [];
    if (!esTexto(correo)) faltan.push('correo');
    if (!esTexto(contrasena)) faltan.push('contrasena');
    if (faltan.length > 0) return invalidos(res, faltan);

    const usuario = await repositorio.buscarPorCorreo(normalizarCorreo(correo));
    const claveCorrecta = await coincide(contrasena, usuario?.contrasena_hash || (await hashDeRelleno));
    // Misma respuesta para correo, clave o cuenta inactiva: no revela cuál falló.
    if (!usuario || !claveCorrecta || !usuario.activo) {
      return res.status(401).json({ error: 'Correo o contraseña incorrectos' });
    }
    res.json({
      token: firmarToken(usuario, jwtSecret, jwtExpira),
      usuario: { usuario_id: usuario.usuario_id, nombre: usuario.nombre, rol: usuario.rol },
    });
  }));

  app.get('/usuarios', asincrona(async (req, res) => {
    const { filtros, campos } = validarFiltros(req.query);
    if (campos) return invalidos(res, campos);
    const { datos, total } = await repositorio.listar(filtros);
    res.set('X-Total-Count', String(total)).json(datos.map(publico));
  }));

  app.get('/usuarios/:id', asincrona(async (req, res) => {
    if (!esIdValido(req.params.id)) return res.status(400).json({ error: 'Identificador inválido' });
    const usuario = await repositorio.obtener(req.params.id);
    if (!usuario) return noEncontrado(res);
    res.json(publico(usuario));
  }));

  app.post('/usuarios', asincrona(async (req, res) => {
    const { datos, campos } = validarNuevoUsuario(req.body);
    if (campos) return invalidos(res, campos);
    const { contrasena, ...resto } = datos;
    const creado = await repositorio.crear({ ...resto, activo: true, contrasena_hash: await cifrar(contrasena) });
    res.status(201).json(publico(creado));
  }));

  app.put('/usuarios/:id', asincrona(async (req, res) => {
    if (!esIdValido(req.params.id)) return res.status(400).json({ error: 'Identificador inválido' });
    const { datos, campos } = validarCambios(req.body);
    if (campos) return invalidos(res, campos);
    const usuario = await repositorio.actualizar(req.params.id, datos);
    if (!usuario) return noEncontrado(res);
    res.json(publico(usuario));
  }));

  app.patch('/usuarios/:id/desactivar', asincrona(async (req, res) => {
    if (!esIdValido(req.params.id)) return res.status(400).json({ error: 'Identificador inválido' });
    const usuario = await repositorio.actualizar(req.params.id, { activo: false });
    if (!usuario) return noEncontrado(res);
    res.json(publico(usuario));
  }));

  app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));

  app.use((error, req, res, next) => {
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'El cuerpo no es un JSON válido' });
    if (error.codigo === 'duplicado') return res.status(409).json({ error: 'El correo ya está registrado', campos: ['correo'] });
    console.error(error);
    res.status(500).json({ error: 'Error interno del servicio' });
  });

  return app;
}

module.exports = { crearApp };
