import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { readFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { resolve, extname, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root=dirname(fileURLToPath(import.meta.url)), web=resolve(root,'public');
const data=resolve(process.env.DATA_DIR || resolve(root,'data'));
mkdirSync(data,{recursive:true});
const db=new DatabaseSync(resolve(data,'raah.sqlite'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE NOT NULL,name TEXT NOT NULL,password TEXT NOT NULL,recovery TEXT NOT NULL,size INTEGER DEFAULT 100,contrast INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user INTEGER REFERENCES users,expires INTEGER);
CREATE TABLE IF NOT EXISTS saved(user INTEGER REFERENCES users,trip TEXT,PRIMARY KEY(user,trip));
CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY,user INTEGER REFERENCES users,kind TEXT,note TEXT,lat REAL,lon REAL,created INTEGER);
CREATE TABLE IF NOT EXISTS crowd(user INTEGER REFERENCES users,line TEXT,level TEXT,created INTEGER,PRIMARY KEY(user,line));`);
const catalog=JSON.parse(readFileSync(resolve(root,'routes.json')));
const sql=s=>db.prepare(s), fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
const hash=s=>createHash('sha256').update(s).digest('hex'), key=()=>randomBytes(24).toString('hex');
const derive=promisify(scrypt);
async function password(value,salt=randomBytes(16).toString('hex')){return salt+'.'+(await derive(value,salt,64)).toString('hex')}
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};
const attempts=new Map();
setInterval(()=>{const now=Date.now();for(const [k,v] of attempts)if(v.until<now)attempts.delete(k);sql('DELETE FROM sessions WHERE expires<?').run(now)},60000).unref();
function limit(k){let a=attempts.get(k);if(!a||a.until<Date.now()){a={count:0,until:Date.now()+600000};attempts.set(k,a)}if(++a.count>35)fail(429,'Too many attempts. Try again in ten minutes.')}
function validTrip(t){if(!Array.isArray(t)||t.length!==3)return false;const line=catalog.lines.find(l=>l.id===t[0]);return line&&t[1]!==t[2]&&t.slice(1).every(s=>line.stops.includes(s))}
http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost'), p=url.pathname;
 const send=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value))};
 try{
 if(!p.startsWith('/api/')){
 const f=resolve(web,'.'+((p==='/'||p==='/sign-in')?'/index.html':p));if(req.method!=='GET'||!f.startsWith(web+sep)||!existsSync(f)||!statSync(f).isFile())fail(404,'Not found');
 res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});return res.end(readFileSync(f))}
 const post=req.method==='POST';let b={};
 if(post){if(req.headers.origin && new URL(req.headers.origin).host!==req.headers.host)fail(403,'Invalid origin');
 if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))fail(415,'Expected JSON');
 let n=0,parts=[];for await(const part of req){n+=part.length;if(n>8192)fail(413,'Request too large');parts.push(part)}
 try{b=JSON.parse(Buffer.concat(parts))}catch{fail(400,'Invalid JSON')}if(!b||typeof b!=='object'||Array.isArray(b))fail(400,'Invalid form')}
 else if(req.method!=='GET')fail(405,'Unsupported method');
 const token=hash((req.headers.cookie||'').match(/(?:^|; *)raah=([a-f0-9]{48})(?:;|$)/)?.[1]||'');
 const me=sql('SELECT u.* FROM users u JOIN sessions s ON u.id=s.user WHERE s.token=? AND expires>?').get(token,Date.now());
 const cookie=(v,age)=>res.setHeader('Set-Cookie','raah='+v+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(process.env.COOKIE_SECURE==='1'?'; Secure':''));
 const session=id=>{const t=key();sql('INSERT INTO sessions VALUES(?,?,?)').run(hash(t),id,Date.now()+30*86400000);cookie(t,2592000)};
 if(p==='/api/health'&&!post)return send(200,{ok:true});
 if(post&&['/api/signup','/api/login','/api/reset'].includes(p)){
 const email=String(b.email||'').trim().toLowerCase(),pw=b.password;
 limit(email);limit(req.socket.remoteAddress);if(!/^\S+@\S+\.\S+$/.test(email)||email.length>254||typeof pw!=='string'||pw.length<8||pw.length>200)fail(400,'Enter an email and a password of 8–200 characters.');
 const u=sql('SELECT * FROM users WHERE email=?').get(email);
 if(p==='/api/signup'){const name=String(b.name||'').trim();if(!name||name.length>80)fail(400,'Enter your full name.');
 const secret=key();const r=sql('INSERT OR IGNORE INTO users(email,name,password,recovery) VALUES(?,?,?,?)').run(email,name,await password(pw),hash(secret));if(!r.changes)fail(409,'Account already exists.');session(r.lastInsertRowid);return send(201,{recovery:secret})}
 if(p==='/api/reset'){if(!u||hash(String(b.code))!==u.recovery)fail(400,'Email or recovery code is incorrect.');const secret=key(),next=await password(pw);db.exec('BEGIN');try{const r=sql('UPDATE users SET password=?,recovery=? WHERE id=? AND recovery=?').run(next,hash(secret),u.id,u.recovery);if(!r.changes)fail(400,'Recovery code was already used.');sql('DELETE FROM sessions WHERE user=?').run(u.id);session(u.id);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}return send(200,{recovery:secret})}
 const check=await password(pw,u?.password.split('.')[0]||'dummy');if(!u||!timingSafeEqual(Buffer.from(check),Buffer.from(u.password)))fail(401,'Email or password is incorrect.');session(u.id);return send(200,{ok:true})}
 if(!me)fail(401,'Please sign in.');
 if(!post&&p==='/api/state')return send(200,{name:me.name,email:me.email,size:me.size,contrast:!!me.contrast,catalog,saved:sql('SELECT trip FROM saved WHERE user=? ORDER BY rowid DESC').all(me.id).map(r=>JSON.parse(r.trip)),crowd:sql('SELECT line,level,COUNT(*) AS votes FROM crowd WHERE created>? GROUP BY line,level').all(Date.now()-3600000)});
 if(post&&p==='/api/logout'){sql('DELETE FROM sessions WHERE token=?').run(token);cookie('',0)}
 else if(post&&p==='/api/saved'){if(!validTrip(b.trip)||typeof b.save!=='boolean')fail(400,'Choose a valid route.');sql(b.save?'INSERT OR IGNORE INTO saved VALUES(?,?)':'DELETE FROM saved WHERE user=? AND trip=?').run(me.id,JSON.stringify(b.trip))}
 else if(post&&p==='/api/preferences'){if(![100,115,130].includes(b.size)||typeof b.contrast!=='boolean')fail(400,'Invalid settings.');sql('UPDATE users SET size=?,contrast=? WHERE id=?').run(b.size,+b.contrast,me.id)}
 else if(post&&p==='/api/report'){if(!['Incorrect route','Bus delayed','Other','Support'].includes(b.kind)||typeof b.note!=='string'||!b.note.trim()||b.note.length>1000)fail(400,'Add a note (1–1000 characters).');if(b.location!=null&&(!Array.isArray(b.location)||b.location.length!==2||!b.location.every(Number.isFinite)||Math.abs(b.location[0])>90||Math.abs(b.location[1])>180))fail(400,'Invalid location.');const id=sql('INSERT INTO reports(user,kind,note,lat,lon,created) VALUES(?,?,?,?,?,?)').run(me.id,b.kind,b.note,...(b.location||[null,null]),Date.now()).lastInsertRowid;return send(201,{id})}
 else if(post&&p==='/api/crowd'){if(!catalog.lines.some(l=>l.id===b.line)||!['Quiet','Moderate','Busy'].includes(b.level))fail(400,'Invalid crowd report.');sql('INSERT OR REPLACE INTO crowd VALUES(?,?,?,?)').run(me.id,b.line,b.level,Date.now())}
 else fail(404,'Not found');send(200,{ok:true});
 }catch(e){if(!res.headersSent)send(e.status||500,{error:e.status?e.message:'Server error'})}
}).listen(Number(process.env.PORT||3000),process.env.HOST||'0.0.0.0');
