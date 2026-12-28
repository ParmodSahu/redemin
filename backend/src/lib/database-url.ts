/**
 * Turns DATABASE_URL into connection settings. The website uses this and the Prisma command line reads the
 * same URL, so there is one address to configure:  mysql://user:password@host:3306/database
 * Add ?sslaccept=strict to encrypt the connection and check the server's certificate.
 */
export function databaseConfig(value: string) {
  const url = new URL(value);
  if (url.protocol !== 'mysql:') throw new Error('DATABASE_URL must start with mysql://');
  const ssl = url.searchParams.get('sslaccept');
  return {
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    ...(ssl
      ? { ssl: { rejectUnauthorized: ssl === 'strict' } }
      : // MySQL 8 passwords need either TLS or the server's public key to log in.
        { allowPublicKeyRetrieval: true }),
  };
}
