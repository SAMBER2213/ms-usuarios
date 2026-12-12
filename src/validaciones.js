// Funciones puras de validación: no tocan la base de datos ni la red.

const ROLES = ['Residente', 'Tecnico', 'Administrador'];
const FORMATO_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FORMATO_ID = /^[a-f0-9]{24}$/i;

const esTexto = (valor) => typeof valor === 'string' && valor.trim() !== '';

const normalizarCorreo = (correo) => correo.trim().toLowerCase();

const esIdValido = (id) => FORMATO_ID.test(id);

function nombreValido(nombre) {
  return esTexto(nombre) && nombre.trim().length <= 120;
}

function correoValido(correo) {
  return esTexto(correo) && correo.trim().length <= 254 && FORMATO_CORREO.test(correo.trim());
}

// bcrypt solo tiene en cuenta los primeros 72 bytes, por eso se limita el máximo.
function contrasenaValida(contrasena) {
  return typeof contrasena === 'string' && contrasena.length >= 8 && Buffer.byteLength(contrasena) <= 72;
}

function validarNuevoUsuario(cuerpo = {}) {
  const campos = [];
  if (!nombreValido(cuerpo.nombre)) campos.push('nombre');
  if (!correoValido(cuerpo.correo)) campos.push('correo');
  if (!contrasenaValida(cuerpo.contrasena_inicial)) campos.push('contrasena_inicial');
  if (!ROLES.includes(cuerpo.rol)) campos.push('rol');
  if (campos.length > 0) return { campos };
  return {
    datos: {
      nombre: cuerpo.nombre.trim(),
      correo: normalizarCorreo(cuerpo.correo),
      rol: cuerpo.rol,
      contrasena: cuerpo.contrasena_inicial,
    },
  };
}

// En una edición solo se validan los campos que llegan.
function validarCambios(cuerpo = {}) {
  const campos = [];
  const datos = {};
  if (cuerpo.nombre !== undefined) {
    if (nombreValido(cuerpo.nombre)) datos.nombre = cuerpo.nombre.trim();
    else campos.push('nombre');
  }
  if (cuerpo.correo !== undefined) {
    if (correoValido(cuerpo.correo)) datos.correo = normalizarCorreo(cuerpo.correo);
    else campos.push('correo');
  }
  if (cuerpo.rol !== undefined) {
    if (ROLES.includes(cuerpo.rol)) datos.rol = cuerpo.rol;
    else campos.push('rol');
  }
  if (campos.length > 0) return { campos };
  if (Object.keys(datos).length === 0) return { campos: ['nombre', 'correo', 'rol'] };
  return { datos };
}

function validarFiltros(consulta = {}) {
  const campos = [];
  const filtros = { pagina: 1, limite: 20 };

  if (consulta.rol !== undefined) {
    if (ROLES.includes(consulta.rol)) filtros.rol = consulta.rol;
    else campos.push('rol');
  }
  if (consulta.activo !== undefined) {
    if (consulta.activo === 'true') filtros.activo = true;
    else if (consulta.activo === 'false') filtros.activo = false;
    else campos.push('activo');
  }
  for (const [campo, maximo] of [['pagina', 100000], ['limite', 100]]) {
    if (consulta[campo] === undefined) continue;
    const numero = Number(consulta[campo]);
    if (Number.isInteger(numero) && numero >= 1 && numero <= maximo) filtros[campo] = numero;
    else campos.push(campo);
  }
  return campos.length > 0 ? { campos } : { filtros };
}

module.exports = {
  ROLES,
  esTexto,
  esIdValido,
  normalizarCorreo,
  validarNuevoUsuario,
  validarCambios,
  validarFiltros,
};
