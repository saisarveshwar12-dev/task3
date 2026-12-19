const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

let memoryServer = null;

/**
 * Connect to MongoDB using MONGO_URI, with an automatic in-memory fallback
 * when USE_MEMORY_DB=true or local MongoDB is unavailable.
 */
async function connectDB() {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/taskflow';
  const forceMemory = process.env.USE_MEMORY_DB === 'true';

  if (!forceMemory) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 3000 });
      console.log(`MongoDB connected: ${uri}`);
      return { isMemory: false };
    } catch (err) {
      console.warn(`Could not connect to external MongoDB (${err.message}). Falling back to MongoMemoryServer...`);
    }
  }

  memoryServer = await MongoMemoryServer.create({
    instance: { dbName: 'taskflow' }
  });
  const memUri = memoryServer.getUri();
  await mongoose.connect(memUri);
  console.log(`MongoDB (in-memory) connected: ${memUri}`);
  return { isMemory: true };
}

async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

module.exports = { connectDB, disconnectDB };
