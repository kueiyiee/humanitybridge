#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root=process.cwd();
const tracked=execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);
const trackedSet=new Set(tracked), moveMap=new Map();
function adminFeature(name){
 if(/Publishing|ContentStudio/i.test(name))return 'publishing';
 if(/Community|Communication|Notification/i.test(name))return 'community';
 if(/BankTransfer|Financial|Contribution/i.test(name))return 'finance';
 if(/Governance|Document/i.test(name))return 'governance';
 if(/SiteContent|Website/i.test(name))return 'public-content';
 return 'administration';
}
function destination(file){
 if(file==='index.html')return 'frontend/index.html';
 if(file==='vite.config.ts')return 'frontend/vite.config.ts';
 if(file==='server.ts')return 'backend/src/bootstrap.ts';
 if(file==='database/README.md')return 'docs/database/README.md';
 if(file.startsWith('database/migrations/'))return file.replace('database/migrations/','backend/src/database/migrations/');
 if(file.startsWith('database/seeds/'))return file.replace('database/seeds/','backend/src/database/seeds/');
 if(file.startsWith('public/'))return file.replace('public/','frontend/public/');
 if(file==='src/server/app.ts')return 'backend/src/app/app.ts';
 if(file.startsWith('src/server/config/'))return file.replace('src/server/config/','backend/src/config/');
 if(file.startsWith('src/server/middleware/'))return file.replace('src/server/middleware/','backend/src/middleware/');
 if(file.startsWith('src/server/routes/'))return file.replace('src/server/routes/','backend/src/routes/');
 if(file.startsWith('src/server/services/'))return file.replace('src/server/services/','backend/src/services/');
 if(file.startsWith('src/server/utils/'))return file.replace('src/server/utils/','backend/src/utils/');
 if(file==='src/db/index.ts')return 'backend/src/database/index.ts';
 if(file==='src/db/bootstrapSqlite.ts')return 'backend/src/database/bootstrapSqlite.ts';
 if(file.startsWith('src/db/schema/'))return file.replace('src/db/schema/','backend/src/database/schemas/');
 if(file.startsWith('src/db/'))return file.replace('src/db/','backend/src/database/');
 if(file==='src/main.tsx')return 'frontend/src/app/main.tsx';
 if(file==='src/App.tsx')return 'frontend/src/app/App.tsx';
 if(file==='src/index.css')return 'frontend/src/styles/index.css';
 if(file.startsWith('src/pages/admin/')){const n=path.posix.basename(file);return 'frontend/src/features/'+adminFeature(n)+'/pages/'+n;}
 if(file.startsWith('src/pages/public/'))return file.replace('src/pages/public/','frontend/src/features/public-content/pages/');
 if(file.startsWith('src/pages/coordinator/'))return file.replace('src/pages/coordinator/','frontend/src/features/community/pages/');
 if(file.startsWith('src/pages/'))return file.replace('src/pages/','frontend/src/features/administration/pages/');
 if(file.startsWith('src/components/'))return file.replace('src/components/','frontend/src/components/');
 if(file.startsWith('src/layouts/'))return file.replace('src/layouts/','frontend/src/layouts/');
 if(file.startsWith('src/contexts/'))return file.replace('src/contexts/','frontend/src/contexts/');
 if(file.startsWith('src/services/'))return file.replace('src/services/','frontend/src/services/');
 if(file.startsWith('src/styles/'))return file.replace('src/styles/','frontend/src/styles/');
 if(file.startsWith('src/assets/'))return file.replace('src/assets/','frontend/src/assets/');
 if(file.startsWith('src/config/'))return file.replace('src/config/','frontend/src/app/config/');
 if(file.startsWith('src/utils/'))return file.replace('src/utils/','frontend/src/app/utils/');
 if(file.startsWith('packages/shared/')){
  const n=path.posix.basename(file);
  if(n==='types.ts')return 'packages/shared/types/index.ts';
  if(n==='validation.ts')return 'packages/shared/validation/index.ts';
  if(n==='siteContent.ts')return 'packages/shared/contracts/siteContent.ts';
  if(n==='brand.ts')return 'packages/shared/contracts/brand.ts';
 }
 return file;
}
for(const f of tracked){const d=destination(f);if(d!==f)moveMap.set(f,d);}
const targets=new Set();
for(const [a,b] of moveMap){if(targets.has(b))throw new Error('Migration collision: '+b);targets.add(b);if(trackedSet.has(b)&&!moveMap.has(b))throw new Error('Destination exists: '+b);}
for(const [a,b] of [...moveMap.entries()].sort((x,y)=>y[0].length-x[0].length)){
 const src=path.join(root,a),dst=path.join(root,b);if(!fs.existsSync(src))throw new Error('Missing tracked source: '+a);
 fs.mkdirSync(path.dirname(dst),{recursive:true});fs.renameSync(src,dst);
}
const oldToNew=f=>moveMap.get(f)||f, oldSet=new Set(tracked);
const exts=['','.ts','.tsx','.js','.jsx','.mjs','.cjs','.json','.css','.scss','.svg','.png','.jpg','.jpeg','.webp'];
function resolveOld(importer,spec){
 const clean=spec.split(/[?#]/,1)[0];if(!clean.startsWith('.'))return null;
 const base=path.posix.normalize(path.posix.join(path.posix.dirname(importer),clean));
 for(const e of exts)if(oldSet.has(base+e))return base+e;
 for(const e of exts.slice(1)){const c=path.posix.join(base,'index'+e);if(oldSet.has(c))return c;}
 return null;
}
function rewrite(content,oldImporter,newImporter){
 return content.replace(/(['"])(\.{1,2}\/[^'"\r\n]+)\1/g,(whole,q,spec)=>{
  const oldTarget=resolveOld(oldImporter,spec);if(!oldTarget)return whole;
  const newTarget=oldToNew(oldTarget),at=spec.search(/[?#]/),suffix=at>=0?spec.slice(at):'';
  let rel=path.posix.relative(path.posix.dirname(newImporter),newTarget);if(!rel.startsWith('.'))rel='./'+rel;
  if(!/\.[A-Za-z0-9]+$/.test(spec.split(/[?#]/,1)[0]))rel=rel.replace(/\.(?:ts|tsx|js|jsx|mjs|cjs|json|css)$/,'');
  return q+rel+suffix+q;
 });
}
for(const f of tracked){
 const n=oldToNew(f);if(!/\.(?:[cm]?[jt]sx?|css|scss|html|json|md|ya?ml)$/.test(n))continue;
 const p=path.join(root,n);if(!fs.existsSync(p)||!fs.statSync(p).isFile())continue;
 fs.writeFileSync(p,rewrite(fs.readFileSync(p,'utf8'),f,n));
}
const htmlPath=path.join(root,'frontend/index.html');
let html=fs.readFileSync(htmlPath,'utf8').replace(/(["'])\/src\/main\.tsx\1/g,'$1/src/app/main.tsx$1');fs.writeFileSync(htmlPath,html);
const pkgPath=path.join(root,'package.json'),pkg=JSON.parse(fs.readFileSync(pkgPath,'utf8'));
pkg.scripts={...pkg.scripts,build:'vite build --config frontend/vite.config.ts',preview:'vite preview --config frontend/vite.config.ts',clean:"node -e \"for (const p of ['frontend/dist']) require('node:fs').rmSync(p,{recursive:true,force:true})\"",'db:seed':'tsx backend/src/database/seeds/seed.ts'};
fs.writeFileSync(pkgPath,JSON.stringify(pkg,null,2)+'\n');
const tcPath=path.join(root,'tsconfig.json'),tc=JSON.parse(fs.readFileSync(tcPath,'utf8'));
tc.compilerOptions.baseUrl='.';tc.compilerOptions.paths={...(tc.compilerOptions.paths||{}),'@/*':['frontend/*']};
tc.include=['frontend/src','backend/src','packages/shared','tests','scripts','drizzle.config.ts','server.ts'];tc.exclude=['node_modules','frontend/dist'];
fs.writeFileSync(tcPath,JSON.stringify(tc,null,2)+'\n');
const dr=path.join(root,'drizzle.config.ts');fs.writeFileSync(dr,fs.readFileSync(dr,'utf8').replace('./src/db/schema/mysql/index.ts','./backend/src/database/schemas/mysql/index.ts').replace('./database/migrations','./backend/src/database/migrations'));
const vp=path.join(root,'frontend/vite.config.ts');let vc=fs.readFileSync(vp,'utf8');
if(!vc.includes('root: path.resolve(import.meta.dirname)'))vc=vc.replace('return {\n    plugins:','return {\n    root: path.resolve(import.meta.dirname),\n    plugins:');fs.writeFileSync(vp,vc);
const bp=path.join(root,'backend/src/bootstrap.ts');let bc=fs.readFileSync(bp,'utf8');
bc=bc.replace("path.resolve(process.cwd(), 'dist')","path.resolve(process.cwd(), 'frontend/dist')")
 .replace("path.resolve(process.cwd(), 'index.html')","path.resolve(process.cwd(), 'frontend/index.html')")
 .replace("const vite = env.isProduction ? null : await createViteServer({","const vite = env.isProduction ? null : await createViteServer({\n    configFile: path.resolve(process.cwd(), 'frontend/vite.config.ts'),\n    root: path.resolve(process.cwd(), 'frontend'),");
fs.writeFileSync(bp,bc);
fs.writeFileSync(path.join(root,'server.ts'),"import './backend/src/bootstrap.ts';\n");
fs.writeFileSync(path.join(root,'backend/README.md'),'# Backend\n\nThe backend is a TypeScript modular monolith. Process bootstrap: src/bootstrap.ts. Express composition: src/app/app.ts. HTTP routes, middleware, configuration, services, utilities and persistence live under src/. Database schemas, ordered migrations and seeds live under src/database/.\n\nThe root server.ts is a compatibility entry point for existing npm and deployment commands. It delegates to the backend bootstrap. Extract large route responsibilities incrementally with regression tests; preserve authorisation, safeguarding, audit and transaction semantics.\n');
fs.writeFileSync(path.join(root,'frontend/README.md'),'# Frontend\n\nThe browser application is implemented under src/ and built by the root workspace using frontend/vite.config.ts.\n\n- src/app/: bootstrap, routing and global providers.\n- src/components/: reusable UI components.\n- src/features/: administration, publishing, community, finance, governance and public content.\n- src/layouts/: public and authenticated layouts.\n- src/contexts/: authentication, locale and theme contexts.\n- src/services/: browser API clients.\n- src/styles/: global styles and design system.\n- src/assets/: imported frontend assets.\n- public/: static assets served by Vite.\n\nBrowser code must communicate through the typed API client and must never connect directly to SQL databases. Preserve accessibility, responsiveness, safeguarding, consent and honest empty states.\n');
fs.mkdirSync(path.join(root,'docs/architecture'),{recursive:true});
fs.writeFileSync(path.join(root,'docs/architecture/MIGRATION_REPORT.md'),'# Frontend / backend architecture migration\n\nThe React/Vite application is moved into frontend/, the Express process and persistence implementation into backend/, and shared runtime-safe contracts into packages/shared/{types,validation,contracts}/. Root npm commands remain available through the compatibility server.ts entry point.\n\nOrdered Drizzle migrations and metadata are moved without changing their SQL or snapshots. No database is reset and no credentials are changed. Public assets are moved intact to frontend/public/assets; imported images remain under frontend/src/assets.\n\nRelative imports are rewritten from the original path map. CI must validate type-checking, production build, SQLite schema checks, security and acceptance tests before merge.\n');
execFileSync('git',['add','-A'],{stdio:'inherit'});
console.log('Migrated '+moveMap.size+' tracked paths.');
