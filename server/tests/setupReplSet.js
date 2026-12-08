const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const mongoose = require('mongoose');

const TEST_REPLSET_PORT = 27018;
const TEST_REPLSET_NAME = 'rs0';

function resolveMongodBinary() {
  const winDefault = 'C:\\Program Files\\MongoDB\\Server\\8.3\\bin\\mongod.exe';
  if (fs.existsSync(winDefault)) return winDefault;
  return 'mongod';
}

async function waitForPort(uri, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const conn = await mongoose.createConnection(uri, {
        serverSelectionTimeoutMS: 1000,
        directConnection: true,
      }).asPromise();
      await conn.close();
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  throw new Error('Timed out waiting for isolated test mongod to accept connections.');
}

async function initiateReplicaSet(directUri) {
  const conn = await mongoose.createConnection(directUri, {
    serverSelectionTimeoutMS: 5000,
    directConnection: true,
  }).asPromise();

  try {
    await conn.db.admin().command({
      replSetInitiate: {
        _id: TEST_REPLSET_NAME,
        members: [{ _id: 0, host: `127.0.0.1:${TEST_REPLSET_PORT}` }],
      },
    });
  } catch (err) {
    if (!String(err.message).includes('already initialized')) {
      throw err;
    }
  }

  const start = Date.now();
  while (Date.now() - start < 15000) {
    const hello = await conn.db.admin().command({ hello: 1 });
    if (hello.isWritablePrimary) {
      await conn.close();
      return;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  await conn.close();
  throw new Error('Timed out waiting for isolated test replica set primary.');
}

let mongodProc = null;
let tempDbPath = null;

async function isExternalReplicaSetReady(uri) {
  let conn;
  try {
    conn = await mongoose.createConnection(uri, {
      serverSelectionTimeoutMS: 2000,
    }).asPromise();
    const hello = await conn.db.admin().command({ hello: 1 });
    return Boolean(hello.isWritablePrimary);
  } catch {
    return false;
  } finally {
    if (conn) await conn.close().catch(() => {});
  }
}

async function setup() {
  if (process.env.MONGODB_TEST_URI && (await isExternalReplicaSetReady(process.env.MONGODB_TEST_URI))) {
    return async function teardown() {};
  }

  tempDbPath = fs.mkdtempSync(path.join(os.tmpdir(), 'inventiq-replset-'));
  const mongodBin = resolveMongodBinary();

  mongodProc = spawn(
    mongodBin,
    [
      '--replSet',
      TEST_REPLSET_NAME,
      '--port',
      String(TEST_REPLSET_PORT),
      '--bind_ip',
      '127.0.0.1',
      '--dbpath',
      tempDbPath,
      '--quiet',
    ],
    { stdio: 'ignore' }
  );

  const directUri = `mongodb://127.0.0.1:${TEST_REPLSET_PORT}/inventiq_test`;
  await waitForPort(directUri);
  await initiateReplicaSet(directUri);

  process.env.MONGODB_TEST_URI = `mongodb://127.0.0.1:${TEST_REPLSET_PORT}/inventiq_v3_test?replicaSet=${TEST_REPLSET_NAME}`;

  return async function teardown() {
    if (mongodProc) {
      await new Promise((resolve) => {
        const timer = setTimeout(() => {
          if (!mongodProc.killed) mongodProc.kill('SIGKILL');
          resolve();
        }, 3000);
        mongodProc.once('exit', () => {
          clearTimeout(timer);
          resolve();
        });
        mongodProc.kill('SIGTERM');
      });
    }
    if (tempDbPath && fs.existsSync(tempDbPath)) {
      try {
        fs.rmSync(tempDbPath, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      } catch {
        // Ignore Windows temp file lock on cleanup
      }
    }
  };
}

module.exports = setup;
