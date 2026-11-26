const env = process.env;
const produccion = env.NODE_ENV === 'production' || env.VERCEL === '1';
// Vercel + Neon definen DATABASE_URL (y POSTGRES_URL como alias).
const databaseUrl = env.DATABASE_URL || env.POSTGRES_URL;

if (produccion && !env.JWT_SECRET) {
  throw new Error('JWT_SECRET es obligatorio en producción');
}
if (produccion && !databaseUrl) {
  throw new Error('DATABASE_URL es obligatorio en producción');
}

export const config = {
  produccion,
  port: Number(env.PORT) || 3000,
  databaseUrl: databaseUrl || 'postgres://postgres:postgres@localhost:5432/reservauptc',
  dbSsl: env.DB_SSL === 'true',
  // En serverless cada instancia abre pocas conexiones para no agotar la BD.
  dbPoolMax: Number(env.DB_POOL_MAX) || (env.VERCEL ? 3 : 10),
  jwtSecret: env.JWT_SECRET || 'secreto-solo-para-desarrollo-local',
  jwtExpiresIn: env.JWT_EXPIRES_IN || '8h',
  admin: {
    email: env.ADMIN_EMAIL || 'admin@uptc.edu.co',
    password: env.ADMIN_PASSWORD || 'Admin2026*',
  },
  demo: {
    habilitado: env.DEMO_USER !== 'false',
    email: 'estudiante@uptc.edu.co',
    password: 'Estudiante2026*',
  },
};
