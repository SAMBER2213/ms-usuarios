const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const RONDAS = 10;

const cifrar = (contrasena) => bcrypt.hash(contrasena, RONDAS);
const coincide = (contrasena, hash) => bcrypt.compare(contrasena, hash);

// Token con el contenido que espera api-bff: sub, rol, nombre, iat y exp.
function firmarToken(usuario, secreto, expira) {
  return jwt.sign({ rol: usuario.rol, nombre: usuario.nombre }, secreto, {
    algorithm: 'HS256',
    subject: usuario.usuario_id,
    expiresIn: expira,
  });
}

module.exports = { cifrar, coincide, firmarToken };
