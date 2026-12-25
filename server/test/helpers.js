import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { User } from '../src/models/index.js';
import { signToken } from '../src/utils/token.js';

let mongo;

export async function startMemoryMongo() {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri(), { dbName: 'smooth_test' });
}

export async function stopMemoryMongo() {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
}

export async function clearDb() {
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
}

export async function createUser(overrides = {}) {
  const passwordHash = await bcrypt.hash(overrides.password || 'Password123!', 10);
  const user = await User.create({
    name: overrides.name || 'Test User',
    email: overrides.email || `user-${Date.now()}-${Math.random().toString(16).slice(2)}@smooth.cm`,
    phone: overrides.phone || '+237600000099',
    passwordHash,
    role: overrides.role || 'client',
    status: overrides.status || 'active',
    verified: overrides.verified ?? true
  });
  const token = signToken(user);
  return { user, token };
}
