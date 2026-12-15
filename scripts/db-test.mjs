import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
export function dbTestArgs(env) {
 if(env.WERKSTATT_TEST_DB_CONFIRM !== 'ISOLATED_TEST_ONLY') throw new Error('Isolierte Testdatenbank ausdrücklich bestätigen.')
 if(!env.PGDATABASE || !env.PGHOST || !env.PGUSER) throw new Error('PGDATABASE, PGHOST und PGUSER erforderlich.')
 if(!/^[a-zA-Z0-9_]+$/.test(env.PGDATABASE) || !/(^|_)test($|_)/i.test(env.PGDATABASE)) throw new Error('Testdatenbankname muss test als Namensbestandteil enthalten.')
 return ['-X','-w','-v','ON_ERROR_STOP=1','-f',fileURLToPath(new URL('../supabase/test_048.sql',import.meta.url))]
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
 try { const r=spawnSync('psql',dbTestArgs(process.env),{stdio:'inherit'}); if(r.error) throw r.error; process.exitCode=r.status??1 } catch(e){console.error(e.message);process.exitCode=1}
}
