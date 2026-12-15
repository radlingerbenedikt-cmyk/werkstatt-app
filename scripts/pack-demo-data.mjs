import {readdirSync,readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
const dir='dist-demo/assets';
const files=readdirSync(dir).filter(n=>/^pglite-.*\.data$/.test(n));
if(files.length!==1)throw new Error(`Genau eine PGlite-Datendatei erwartet, gefunden: ${files.length}`);
const path=`${dir}/${files[0]}`;
writeFileSync('dist-demo/pglite-data.gz.txt',gzipSync(readFileSync(path),{level:9}).toString('base64'));
unlinkSync(path);
