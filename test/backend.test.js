import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import net from 'node:net';
test('Accounts, privacy, route persistence, reports and recovery',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'raah-test-'));
 const socket=net.createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');const port=socket.address().port;await new Promise(r=>socket.close(r));
 let child;const base='http://127.0.0.1:'+port+'/api/';
 async function start(){child=spawn(process.execPath,['server.js'],{env:{...process.env,DATA_DIR:dir,HOST:'127.0.0.1',PORT:String(port)},stdio:'ignore'});for(let i=0;i<80;i++){try{if((await fetch(base+'health')).ok)return}catch{}await new Promise(r=>setTimeout(r,50))}throw Error('Server did not start')}
 async function stop(){if(child&&child.exitCode===null){const done=once(child,'exit');child.kill();await done}}
 async function call(path,body,cookie=''){let r=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Cookie:cookie},body:body?JSON.stringify(body):undefined});return {status:r.status,value:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}}
 const user={name:'Rider',email:'a@example.com',password:'test-password'};
 try{await start();assert.equal((await call('state')).status,401);
 const a=await call('signup',user),b=await call('signup',{...user,email:'b@example.com'});assert.equal(a.status,201);assert.equal((await call('signup',user)).status,409);
 const trip=['12','GTS Bus Station','FAST NUCES CFD'];assert.equal((await call('saved',{trip,save:true},a.cookie)).status,200);await call('saved',{trip,save:true},a.cookie);assert.deepEqual((await call('state',null,b.cookie)).value.saved,[]);
 assert.equal((await call('saved',{trip:['12','Unknown','Unknown'],save:true},a.cookie)).status,400);
 await call('preferences',{size:130,contrast:true},a.cookie);assert.equal((await call('crowd',{line:'12',level:'Busy'},a.cookie)).status,200);await call('crowd',{line:'12',level:'Quiet'},a.cookie);
 const ticket=await call('report',{kind:'Bus delayed',note:'Waiting at GTS',location:[31,73]},a.cookie);assert.equal(ticket.status,201);assert.ok(ticket.value.id);
 await stop();await start();const state=(await call('state',null,a.cookie)).value;assert.deepEqual(state.saved,[trip]);assert.equal(state.size,130);assert.deepEqual(state.crowd,[{line:'12',level:'Quiet',votes:1}]);
 const reset=await call('reset',{...user,password:'changed-password',code:a.value.recovery});assert.equal(reset.status,200);assert.notEqual(reset.value.recovery,a.value.recovery);assert.equal((await call('state',null,a.cookie)).status,401);assert.equal((await call('reset',{...user,code:a.value.recovery})).status,400);assert.equal((await call('login',user)).status,401);
 const login=await call('login',{...user,password:'changed-password'});assert.equal(login.status,200);await call('logout',{},login.cookie);assert.equal((await call('state',null,login.cookie)).status,401);
 }finally{await stop();await rm(dir,{recursive:true,force:true})}
});
