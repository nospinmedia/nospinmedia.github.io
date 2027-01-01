(async()=>{
  const URL_='https://dckmflnbprhmaqysuued.supabase.co',KEY='sb_publishable_5uAn1PjQGf2Vmr7qpwGcdg_LOtygPRB',ALLOWED='775373ebb0d29e1391a6d870d5dd0ad2dd078a507438685c5adc8a1676ecfdd5';
  const $=i=>document.getElementById(i),say=t=>{$('state').textContent=t};
  const log=t=>{const l=JSON.parse(sessionStorage.getItem('t_log')||'[]');l.push(new Date().toLocaleTimeString()+'  '+t);sessionStorage.setItem('t_log',JSON.stringify(l));draw()};
  const draw=()=>{$('log').replaceChildren(...JSON.parse(sessionStorage.getItem('t_log')||'[]').map(t=>{const e=document.createElement('li');e.textContent=t;return e}))};
  const sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
  draw();
  const p=new URLSearchParams(location.search),back=p.has('code'),err=p.get('error_description')||new URLSearchParams(location.hash.slice(1)).get('error_description');
  const sb=supabase.createClient(URL_,KEY,{auth:{flowType:'pkce',detectSessionInUrl:true,persistSession:true,autoRefreshToken:true}});
  const {data:{session}}=await sb.auth.getSession();
  history.replaceState(null,'',location.pathname);
  if(err)log('Sign-in refused: '+err.slice(0,120));
  if(session){
    const {data,error}=await sb.auth.getUser();
    if(error||!data.user){log('FAIL: Supabase did not accept the session');await sb.auth.signOut({scope:'local'})}
    else if(await sha((data.user.email||'').toLowerCase())!==ALLOWED){await sb.auth.signOut();log('Refused: not the approved tester. Signed out.')}
    else{
      log(back?'PASS: signed in, session created':'PASS: session still here after reload or return');
      say('Signed in as the approved tester.');$('out').hidden=false;
      $('out').onclick=async()=>{
        $('out').disabled=true;const old=(await sb.auth.getSession()).data.session.access_token;
        const {error}=await sb.auth.signOut();const left=(await sb.auth.getSession()).data.session;
        const stored=Object.keys(localStorage).some(k=>/^sb-.*-auth-token$/.test(k));
        const {data:d}=await sb.auth.getUser(old);
        log(!error&&!left&&!stored?'PASS: signed out, nothing left in the browser':'FAIL: sign-out incomplete');
        log(d&&d.user?'FAIL: old session still accepted':'PASS: Supabase refuses the old session');
        location.reload()};
      return}
  }else if(back)log('FAIL: came back from Google without a session');
  const s=await fetch(URL_+'/auth/v1/settings',{headers:{apikey:KEY}}).then(r=>r.json()).catch(()=>null);
  if(!s||!s.external||!s.external.google)return say('Not ready: Google sign-in is off.');
  if(s.disable_signup!==true)return say('Not ready: "Allow new users to sign up" must be OFF first.');
  say('Signed out. Ready to test.');$('in').hidden=false;
  $('in').onclick=async()=>{const {error}=await sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname,queryParams:{prompt:'select_account'}}});if(error)log('FAIL: '+error.message)};
})();
