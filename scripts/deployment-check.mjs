import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
export function checkDeployment(env){
 const errors=[];
 if(env.VITE_DEMO && env.VITE_DEMO!=='0') errors.push('Demo-Modus in Produktion');
 if(env.VITE_DEV_JWT) errors.push('Entwickler-Token in Produktion');
 try {const u=new URL(env.VITE_SUPABASE_URL);if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash||/^(localhost|demo\.local|dein-projekt\.supabase\.co)$/i.test(u.hostname)) throw Error();} catch {errors.push('Gültige HTTPS-Projekt-URL erforderlich');}
 const k=env.VITE_SUPABASE_ANON_KEY||'';
 if(!k.startsWith('sb_publishable_') || k.length<25){
  try {const parts=k.split('.');if(parts.length!==3||JSON.parse(Buffer.from(parts[1],'base64url').toString()).role!=='anon')throw Error();}catch{errors.push('Öffentlicher Supabase-Schlüssel erforderlich (kein Service-Role-Schlüssel)');}
 }
 return errors;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){const errors=checkDeployment(process.env);console.log(errors.length?errors.join('\n'):'Konfiguration formal geprüft; keine Verbindungsprüfung.');if(errors.length)process.exitCode=1;}
