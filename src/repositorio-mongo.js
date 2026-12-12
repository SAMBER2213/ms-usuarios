// Único archivo que habla con Mongoose.
const mongoose = require('mongoose');
const { ROLES } = require('./validaciones');

const esquema = new mongoose.Schema(
  {
    nombre: { type: String, required: true },
    correo: { type: String, required: true, unique: true, lowercase: true, trim: true },
    contrasena_hash: { type: String, required: true },
    rol: { type: String, required: true, enum: ROLES },
    activo: { type: Boolean, default: true },
  },
  { timestamps: { createdAt: 'fecha_creacion', updatedAt: 'fecha_actualizacion' } }
);
esquema.index({ rol: 1, activo: 1 });

const Usuario = mongoose.model('usuarios', esquema, 'usuarios');

// El identificador público es usuario_id; _id no sale de este archivo.
const aPlano = (documento) => documento && {
  usuario_id: String(documento._id),
  nombre: documento.nombre,
  correo: documento.correo,
  rol: documento.rol,
  activo: documento.activo,
  contrasena_hash: documento.contrasena_hash,
};

async function traducirDuplicado(operacion) {
  try {
    return await operacion;
  } catch (error) {
    if (error.code === 11000) error.codigo = 'duplicado';
    throw error;
  }
}

const repositorio = {
  lista: () => mongoose.connection.readyState === 1,
  ping: () => mongoose.connection.db.command({ ping: 1 }),
  contar: () => Usuario.countDocuments(),
  buscarPorCorreo: async (correo) => aPlano(await Usuario.findOne({ correo }).lean()),
  obtener: async (id) => aPlano(await Usuario.findById(id).lean()),

  async listar({ rol, activo, pagina, limite }) {
    const filtro = {};
    if (rol !== undefined) filtro.rol = rol;
    if (activo !== undefined) filtro.activo = activo;
    const [documentos, total] = await Promise.all([
      Usuario.find(filtro).sort({ _id: 1 }).skip((pagina - 1) * limite).limit(limite).lean(),
      Usuario.countDocuments(filtro),
    ]);
    return { datos: documentos.map(aPlano), total };
  },

  async crear({ usuario_id, ...datos }) {
    const documento = await traducirDuplicado(
      Usuario.create(usuario_id ? { _id: usuario_id, ...datos } : datos)
    );
    return aPlano(documento.toObject());
  },

  async actualizar(id, cambios) {
    return aPlano(await traducirDuplicado(
      Usuario.findByIdAndUpdate(id, cambios, { new: true, runValidators: true }).lean()
    ));
  },
};

module.exports = repositorio;
