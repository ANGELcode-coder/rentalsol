import mongoose from 'mongoose';
import app from './app.js';
import { assertStartupConfig, config, redactMongoUri } from './config/index.js';

async function bootstrap() {
  try {
    assertStartupConfig();
  } catch (err) {
    console.error('Invalid configuration:', err.message);
    process.exit(1);
  }

  try {
    await mongoose.connect(config.mongoUri, config.mongoOptions);
    console.log('MongoDB connected:', redactMongoUri(config.mongoUri));
  } catch (err) {
    console.error('MongoDB connection failed:', err.message);
    if (config.env !== 'test') {
      process.exit(1);
    }
  }

  app.listen(config.port, () =>
    console.log(`SMOOTH API running on port ${config.port} (${config.env})`)
  );
}

bootstrap();
