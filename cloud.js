'use strict';
/* Capa de nube (Supabase): sincroniza `db` con la base de datos y escucha cambios de otros equipos. */
const cloud=(()=>{
  const cfg=window.SUPABASE_CONFIG||{};
  const ready=!!(cfg.url&&cfg.anonKey&&!/TU-PROYECTO|TU_/.test(cfg.url+cfg.anonKey)&&window.supabase);
  const sb=ready?window.supabase.createClient(cfg.url,cfg.anonKey):null;
  const DOMAIN='@piedrasdelcaribe.app',SETTINGS=['rate','prices','names','extra','noKey'];
  const j=x=>JSON.stringify(x);
  let snap=null,getDb=null,myKey=null,timer=null,retry=null,busy=false,again=false,wantReload=false,rt=null,reloadTimer=null,handlers={};
  const fail=r=>{if(r.error)throw r.error;return r};

  const take=d=>({
    visits:new Map(d.visits.map(v=>[v.id,j(v)])),
    band:new Map(d.bandLog.map(b=>[b.id,j(b)])),
    set:Object.fromEntries(SETTINGS.map(k=>[k,j(d[k])])),
    users:new Map(d.users.map(u=>[u.id,j([u.name,u.theme])]))
  });
  const sameMap=(a,b)=>a.size===b.size&&[...a].every(([k,v])=>b.get(k)===v);
  const same=(a,b)=>sameMap(a.visits,b.visits)&&sameMap(a.band,b.band)&&sameMap(a.users,b.users)&&SETTINGS.every(k=>a.set[k]===b.set[k]);

  async function listUsers(){return fail(await sb.rpc('login_users')).data}
  async function signIn(key,pass){const {error}=await sb.auth.signInWithPassword({email:key+DOMAIN,password:pass});return !error}
  async function session(){return (await sb.auth.getSession()).data.session}
  async function setPassword(p){fail(await sb.auth.updateUser({password:p}))}
  async function signOut(){unsubscribe();clearTimeout(timer);await sb.auth.signOut();snap=null}

  async function load(){
    const r=await Promise.all([
      sb.from('profiles').select('*').order('user_key'),
      sb.from('visits').select('id,data'),
      sb.from('settings').select('key,value'),
      sb.from('band_log').select('*').order('at')
    ]);
    r.forEach(fail);
    const [pr,vi,se,bl]=r.map(x=>x.data);
    const d={
      visits:vi.map(x=>x.data),
      bandLog:bl.map(b=>({id:b.id,at:b.at,user:b.user_key,adults:b.adults,kids:b.kids})),
      users:pr.map(p=>({id:p.user_key,name:p.name,theme:p.theme,role:p.role,authId:p.id}))
    };
    for(const s of se)d[s.key]=s.value;
    return d;
  }

  const chunks=(a,n=100)=>Array.from({length:Math.ceil(a.length/n)},(_,i)=>a.slice(i*n,i*n+n));
  async function flush(){
    if(!snap)return;
    if(busy){again=true;return}
    busy=true;
    try{
      do{
        again=false;
        const d=getDb(),now=take(d);
        const upVisits=d.visits.filter(v=>snap.visits.get(v.id)!==now.visits.get(v.id));
        const delVisits=[...snap.visits.keys()].filter(id=>!now.visits.has(id));
        const upBand=d.bandLog.filter(b=>snap.band.get(b.id)!==now.band.get(b.id));
        const delBand=[...snap.band.keys()].filter(id=>!now.band.has(id));
        const upSet=SETTINGS.filter(k=>snap.set[k]!==now.set[k]);
        for(const c of chunks(upVisits))fail(await sb.from('visits').upsert(c.map(v=>({id:v.id,data:v}))));
        for(const c of chunks(delVisits))fail(await sb.from('visits').delete().in('id',c));
        for(const c of chunks(upBand))fail(await sb.from('band_log').upsert(c.map(b=>({id:b.id,at:b.at,user_key:b.user||null,adults:b.adults,kids:b.kids}))));
        for(const c of chunks(delBand))fail(await sb.from('band_log').delete().in('id',c));
        if(upSet.length)fail(await sb.from('settings').upsert(upSet.map(k=>({key:k,value:d[k]}))));
        const me=d.users.find(u=>u.id===myKey);
        if(me&&snap.users.get(myKey)!==now.users.get(myKey))fail(await sb.from('profiles').update({name:me.name,theme:me.theme}).eq('user_key',myKey));
        snap=now;
      }while(again);
      handlers.ok?.();
    }catch(e){
      console.error(e);handlers.error?.(e);
      clearTimeout(retry);retry=setTimeout(flush,5000);
    }finally{
      busy=false;
      if(wantReload&&!again){wantReload=false;reload()}
    }
  }
  function push(){if(!snap)return;clearTimeout(timer);timer=setTimeout(flush,250)}

  // Cambios de otros equipos: se vuelve a leer la base y solo se redibuja si algo es distinto.
  async function reload(){
    if(!snap)return;
    if(busy||timer){wantReload=true;return}
    try{
      const d=await load();
      if(busy||timer){wantReload=true;return}
      const n=handlers.norm(d);
      if(same(take(n),snap))return;
      handlers.remote?.(n);
    }catch(e){console.error(e)}
  }
  function subscribe(){
    unsubscribe();
    rt=sb.channel('piedras').on('postgres_changes',{event:'*',schema:'public'},()=>{clearTimeout(reloadTimer);reloadTimer=setTimeout(reload,500)}).subscribe();
    // Por si se perdió algún aviso (pantalla dormida, red inestable).
    rt.poll=setInterval(reload,30000);
  }
  function unsubscribe(){if(rt){clearInterval(rt.poll);sb.removeChannel(rt);rt=null}}
  // Se llama con `db` ya migrado: lo que haya ahora es lo que ya está guardado en la nube.
  function attach(get,key,h){getDb=get;myKey=key;handlers=h;snap=take(get());subscribe()}
  function rebase(){snap=take(getDb())}
  return {ready,listUsers,signIn,session,setPassword,signOut,load,push,attach,rebase,flush};
})();
