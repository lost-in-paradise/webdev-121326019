export function checkRequiredEnv() {
  const required = ['DATABASE_URL', 'SESSION_SECRET'];
  let hasMissing = false;

  for (const name of required) {
    if (!process.env[name] || process.env[name].trim() === '') {
      console.error(`missing ${name}: see .env.example`);
      hasMissing = true;
    }
  }

  if (hasMissing) {
    process.exit(1);
  }
}
