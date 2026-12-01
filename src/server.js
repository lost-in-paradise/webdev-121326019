import dotenv from 'dotenv';
import { checkRequiredEnv } from './config.js';

dotenv.config();
checkRequiredEnv();

const { app } = await import('./app.js');

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
