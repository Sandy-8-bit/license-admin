import 'server-only'
import { MongoClient } from 'mongodb'

const state = globalThis as typeof globalThis & { licenseMongo?: { uri: string; promise: Promise<MongoClient> } }
export async function licenses() {
  const uri = process.env.LICENSE_MONGODB_URI
  const database = process.env.LICENSE_DATABASE
  if (!uri || !database) throw new Error('Set LICENSE_MONGODB_URI and LICENSE_DATABASE in .env.local.')
  if (!state.licenseMongo || state.licenseMongo.uri !== uri) {
    const promise = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 }).connect()
    state.licenseMongo = { uri, promise }
    promise.catch(() => { if (state.licenseMongo?.promise === promise) state.licenseMongo = undefined })
  }
  return (await state.licenseMongo.promise).db(database).collection('licenses')
}
