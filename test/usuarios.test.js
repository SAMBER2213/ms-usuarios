const { test, before, after } = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');
const { crearApp } = require('../src/app');
const { sembrar } = require('../src/semilla');
const semilla = require('../seed.json');

function repositorioEnMemoria() {
  const usuarios = [];
  let siguiente = 100;
  const duplicado = (correo, id) => {
    if (usuarios.some((u) => u.correo === correo && u.usuario_id !== id)) {
      throw Object.assign(new Error('duplicado'), { codigo: 'duplicado' });
    }
  };
  return {
    usuarios,
    lista: () => true,
    ping: async () => {},
    contar: async () => usuarios.length,
    buscarPorCorreo: async (correo) => usuarios.find((u) => u.correo === correo) || null,
    obtener: async (id) => usuarios.find((u) => u.usuario_id === id) || null,
    listar: async ({ rol, activo, pagina, limite }) => {
      const todos = usuarios.filter((u) => (rol === undefined || u.rol === rol) && (activo === undefined || u.activo === activo));
      return { datos: todos.slice((pagina - 1) * limite, pagina * limite), total: todos.length };
    },
    crear: async (datos) => {
      duplicado(datos.correo);
      const usuario = { usuario_id: String(siguiente++).padStart(24, '0'), ...datos };
      usuarios.push(usuario);
      return usuario;
    },
    actualizar: async (id, cambios) => {
      const usuario = usuarios.find((u) => u.usuario_id === id);
      if (!usuario) return null;
      if (cambios.correo) duplicado(cambios.correo, id);
      return Object.assign(usuario, cambios);
    },
  };
}

const ANA = '64f000000000000000000001';
const repositorio = repositorioEnMemoria();
let servidor;
let base;

async function pedir(metodo, ruta, cuerpo) {
  const respuesta = await fetch(base + ruta, {
    method: metodo,
    headers: cuerpo ? { 'content-type': 'application/json' } : {},
    body: typeof cuerpo === 'string' ? cuerpo : cuerpo && JSON.stringify(cuerpo),
  });
  return { codigo: respuesta.status, cuerpo: await respuesta.json(), cabeceras: respuesta.headers };
}

const entrar = (correo, contrasena = 'Demo1234') => pedir('POST', '/usuarios/login', { correo, contrasena });
const nuevo = { nombre: 'Pedro Paz', correo: 'Pedro@Ejemplo.com', contrasena_inicial: 'Clave12345', rol: 'Residente' };

before(async () => {
  await sembrar(repositorio, semilla);
  servidor = crearApp({ repositorio, jwtSecret: 'secreto-de-prueba' }).listen(0);
  base = `http://127.0.0.1:${servidor.address().port}`;
});
after(() => servidor.close());

test('la semilla usa identificadores fijos, cifra la clave y no duplica', async () => {
  assert.strictEqual(repositorio.usuarios.length, 5);
  assert.strictEqual(repositorio.usuarios[0].usuario_id, ANA);
  assert.notStrictEqual(repositorio.usuarios[0].contrasena_hash, 'Demo1234');
  assert.strictEqual(await sembrar(repositorio, semilla), 0);
});

test('login correcto devuelve un token con sub, rol, nombre y 8 horas', async () => {
  const { codigo, cuerpo } = await entrar(' ANA@ejemplo.com ');
  assert.strictEqual(codigo, 200);
  const datos = jwt.verify(cuerpo.token, 'secreto-de-prueba');
  assert.strictEqual(datos.sub, ANA);
  assert.strictEqual(datos.rol, 'Residente');
  assert.strictEqual(datos.nombre, 'Ana Torres');
  assert.strictEqual(datos.exp - datos.iat, 8 * 3600);
  assert.ok(!('contrasena_hash' in cuerpo.usuario));
});

test('login rechaza clave errada, correo desconocido y datos faltantes', async () => {
  const errada = await entrar('ana@ejemplo.com', 'otraClave1');
  const desconocido = await entrar('nadie@ejemplo.com');
  assert.strictEqual(errada.codigo, 401);
  assert.deepStrictEqual(desconocido, { ...desconocido, codigo: 401, cuerpo: errada.cuerpo });
  assert.strictEqual((await pedir('POST', '/usuarios/login', {})).codigo, 400);
  assert.strictEqual((await pedir('POST', '/usuarios/login', '{mal')).codigo, 400);
});

test('crear usuario: 201 sin contraseña, correo en minúscula y 409 si se repite', async () => {
  const { codigo, cuerpo } = await pedir('POST', '/usuarios', nuevo);
  assert.strictEqual(codigo, 201);
  assert.strictEqual(cuerpo.correo, 'pedro@ejemplo.com');
  assert.deepStrictEqual(Object.keys(cuerpo).sort(), ['activo', 'correo', 'nombre', 'rol', 'usuario_id']);
  assert.strictEqual((await pedir('POST', '/usuarios', nuevo)).codigo, 409);
});

test('crear usuario rechaza clave corta, rol fuera de lista y correo inválido', async () => {
  const { codigo, cuerpo } = await pedir('POST', '/usuarios', { ...nuevo, contrasena_inicial: '1234567', rol: 'Jefe', correo: 'x' });
  assert.strictEqual(codigo, 400);
  assert.deepStrictEqual(cuerpo.campos.sort(), ['contrasena_inicial', 'correo', 'rol']);
});

test('la lista filtra por rol y activo, pagina e informa el total', async () => {
  const { codigo, cuerpo, cabeceras } = await pedir('GET', '/usuarios?rol=Tecnico&activo=true&limite=1&pagina=2');
  assert.strictEqual(codigo, 200);
  assert.strictEqual(cabeceras.get('x-total-count'), '2');
  assert.deepStrictEqual(cuerpo.map((u) => u.nombre), ['Sofia Vargas']);
  assert.ok(!('contrasena_hash' in cuerpo[0]));
  assert.strictEqual((await pedir('GET', '/usuarios?limite=101')).codigo, 400);
});

test('consultar un usuario: 200, 400 y 404', async () => {
  assert.strictEqual((await pedir('GET', `/usuarios/${ANA}`)).cuerpo.usuario_id, ANA);
  assert.strictEqual((await pedir('GET', '/usuarios/abc')).codigo, 400);
  assert.strictEqual((await pedir('GET', '/usuarios/64f0000000000000000000ff')).codigo, 404);
});

test('editar cambia el rol, y valida correo repetido y cuerpo vacío', async () => {
  const carlos = '64f000000000000000000004';
  assert.strictEqual((await pedir('PUT', `/usuarios/${carlos}`, { rol: 'Tecnico' })).cuerpo.rol, 'Tecnico');
  assert.strictEqual((await pedir('PUT', `/usuarios/${carlos}`, { correo: 'ana@ejemplo.com' })).codigo, 409);
  assert.strictEqual((await pedir('PUT', `/usuarios/${carlos}`, {})).codigo, 400);
});

test('desactivar conserva el registro y bloquea el login con el mismo mensaje', async () => {
  const sofia = '64f000000000000000000005';
  assert.strictEqual((await pedir('PATCH', `/usuarios/${sofia}/desactivar`)).cuerpo.activo, false);
  assert.strictEqual((await pedir('GET', `/usuarios/${sofia}`)).codigo, 200);
  const inactiva = await entrar('sofia@ejemplo.com');
  assert.strictEqual(inactiva.codigo, 401);
  assert.strictEqual(inactiva.cuerpo.error, 'Correo o contraseña incorrectos');
});
