const { cifrar } = require('./seguridad');

// Carga los usuarios de ejemplo solo si no hay ninguno, con identificadores fijos.
async function sembrar(repositorio, semilla) {
  if ((await repositorio.contar()) > 0) return 0;
  let creados = 0;
  for (const { contrasena, ...usuario } of semilla) {
    if (await repositorio.buscarPorCorreo(usuario.correo)) continue;
    await repositorio.crear({ ...usuario, contrasena_hash: await cifrar(contrasena) });
    creados += 1;
  }
  return creados;
}

module.exports = { sembrar };
