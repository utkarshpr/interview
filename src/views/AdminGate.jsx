import { useEffect, useRef, useState } from 'react';
import { roadmap } from '../data/roadmap.js';
import { supabase, supabaseConfigured, adminEmail } from '../supabase.js';
import { biometricEnabled, verifyBiometric, useBiometric } from '../biometric.js';
import { AnimatePresence, m as motion } from 'framer-motion';
import { ArrowRight, Eye, EyeOff, Layers3, LoaderCircle, LockKeyhole, Mail, ShieldCheck, Sparkles } from 'lucide-react';

export const withTimeout = (promise, ms, message) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(message)), ms))]);

export function AdminGate({ children }) {
  const [session,setSession]=useState(null);
  const [authLoading,setAuthLoading]=useState(true);
  const [authorized,setAuthorized]=useState(false);
  const [devPreview,setDevPreview]=useState(false);
  const [authError,setAuthError]=useState('');
  const [busy,setBusy]=useState(false);

  useEffect(()=>{
    if(!supabase){setAuthLoading(false);return;}
    let alive=true;
    withTimeout(supabase.auth.getSession(),8000,'Supabase session check timed out').then(({data,error})=>{
      if(!alive)return;
      if(error)setAuthError('Could not read the current sign-in session. Please refresh and try again.');
      setSession(data?.session||null);setAuthLoading(false);
    }).catch((reason)=>{
      if(!alive)return;
      setAuthError(String(reason?.message||'').includes('timed out')?'Checking your session took too long. Sign in again to continue.':'Could not contact Supabase Auth. Check your project URL and network, then try again.');
      setAuthLoading(false);
    });
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,nextSession)=>{
      // Defer out of the auth callback: calling Supabase from inside it can deadlock the client.
      setTimeout(()=>{
        if(!alive)return;
        if(!nextSession){setSession(null);setAuthorized(false);return;}
        // Token refreshes and tab re-focus events keep the same user, so keep the verified state.
        setSession(nextSession);
        if(event==='SIGNED_IN')setAuthError('');
      },0);
    });
    return()=>{alive=false;subscription.unsubscribe();};
  },[]);

  useEffect(()=>{
    if(!supabase||!session?.user){setAuthorized(false);return;}
    let cancelled=false;
    setAuthorized(false);
    setBusy(true);
    const signedInEmail=(session.user.email||'').toLowerCase();
    if(!adminEmail||signedInEmail!==adminEmail){
      supabase.auth.signOut().finally(()=>{if(!cancelled){setAuthError('This account is not the configured Backend Atlas admin.');setSession(null);setBusy(false);}});
      return()=>{cancelled=true;};
    }
    withTimeout(Promise.resolve(supabase.rpc('backend_atlas_is_admin')),12000,'Admin check timed out').then(({data,error})=>{
      if(cancelled)return;
      if(error||data!==true){
        setAuthorized(false);setAuthError(error?'Could not verify the Supabase admin allowlist. Check your connection and apply supabase/schema.sql.':'This account is not in the Supabase admin allowlist. Finish the admin setup in the Supabase SQL Editor.');
        supabase.auth.signOut();setSession(null);
      }else{setAuthorized(true);setAuthError('');}
      setBusy(false);
    }).catch(()=>{
      if(cancelled)return;
      // Do not leave the spinner up forever: fall back to the sign-in form with a clear message.
      setAuthorized(false);setAuthError('Verifying your session took too long. Check your connection (a paused free-tier Supabase project can take a minute to wake) and sign in again.');
      setSession(null);setBusy(false);
    });
    return()=>{cancelled=true;};
  },[session?.user?.id]);

  async function signIn(email,password){
    if(!supabase)return;
    setBusy(true);setAuthError('');
    try {
      const {error}=await supabase.auth.signInWithPassword({email:email.trim(),password});
      if(error){setAuthError('Email or password is incorrect. Check the admin account in Supabase and try again.');setBusy(false);}
    } catch { setAuthError('Could not contact Supabase Auth. Check your connection and try again.');setBusy(false); }
  }
  async function signOut(){setBusy(true);await supabase?.auth.signOut();setSession(null);setAuthorized(false);setBusy(false);}

  if(devPreview&&import.meta.env.DEV)return children(()=>setDevPreview(false));
  const openDevPreview=import.meta.env.DEV?()=>setDevPreview(true):undefined;
  if(authLoading||busy&&session?.user&&authorized===false&&!authError)return <AuthLoading/>;
  if(!supabaseConfigured||!adminEmail)return <AdminLogin setupRequired onSubmit={signIn} busy={busy} error={authError} onDevPreview={openDevPreview}/>;
  if(session?.user&&authorized)return <BiometricLock onUsePassword={signOut}>{children(signOut)}</BiometricLock>;
  return <AdminLogin onSubmit={signIn} busy={busy} error={authError} onDevPreview={openDevPreview}/>;
}

export const LOCK_AFTER_MS=2*60*1000;

export function BiometricLock({children,onUsePassword}){
  const {enabled}=useBiometric();
  const [locked,setLocked]=useState(()=>biometricEnabled());
  const [error,setError]=useState('');
  const [checking,setChecking]=useState(false);
  const hiddenAt=useRef(0);
  useEffect(()=>{
    const onVisibility=()=>{
      if(document.hidden){hiddenAt.current=Date.now();return;}
      if(hiddenAt.current&&Date.now()-hiddenAt.current>LOCK_AFTER_MS&&biometricEnabled())setLocked(true);
      hiddenAt.current=0;
    };
    document.addEventListener('visibilitychange',onVisibility);
    return()=>document.removeEventListener('visibilitychange',onVisibility);
  },[]);
  const unlock=async()=>{
    setChecking(true);setError('');
    try{await verifyBiometric();setLocked(false);}
    catch{setError('Could not verify. Try again, or use your password.');}
    setChecking(false);
  };
  if(!(locked&&enabled))return children;
  return <main className="bio-lock">
    <div className="login-atmosphere" aria-hidden="true"><i/><i/><i/></div>
    <section className="bio-lock-card">
      <div className="login-lock"><LockKeyhole size={21}/></div>
      <h2>Backend Atlas is locked</h2>
      <p>Use your fingerprint or face to continue.</p>
      <button className="primary-button" onClick={unlock} disabled={checking}>{checking?'Waiting…':'Unlock'}</button>
      {error&&<p className="login-warning">{error}</p>}
      <button className="bio-lock-link" onClick={onUsePassword}>Sign out and use password</button>
    </section>
  </main>;
}

export function AuthLoading(){
  const [slow,setSlow]=useState(false);
  useEffect(()=>{const timer=setTimeout(()=>setSlow(true),6000);return()=>clearTimeout(timer);},[]);
  return <div className="auth-loading"><LoaderCircle className="spin" size={23}/><span>Verifying your secure session</span>{slow&&<><small className="auth-loading-slow">Taking longer than usual…</small><button className="auth-loading-retry" onClick={()=>window.location.reload()}>Reload</button></>}</div>;
}

export function AdminLogin({setupRequired=false,onSubmit,busy,error,onDevPreview}){
  const [email,setEmail]=useState(adminEmail||'');
  const [password,setPassword]=useState('');
  const [showPassword,setShowPassword]=useState(false);
  const submit=(event)=>{event.preventDefault();onSubmit(email,password);};
  return <main className="login-v2">
    <div className="login-atmosphere" aria-hidden="true"><i/><i/><i/></div>
    <motion.section className="login-story" initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} transition={{duration:.55,ease:[.22,1,.36,1]}}>
      <div className="login-brand"><span className="login-brand-mark"><Layers3 size={21}/></span><span><b>Backend Atlas</b><small>ENGINEERING INTERVIEW WORKSPACE</small></span></div>
      <div className="login-story-copy"><span className="login-kicker"><Sparkles size={14}/> V2 · YOUR PRIVATE WORKSPACE</span><h1>Build the skills.<br/><em>Own the interview.</em></h1><p>A focused space for your backend roadmap, system designs, coding practice, and interview progress.</p>
        <div className="login-highlights"><span><i>01</i> A roadmap built for senior engineers</span><span><i>02</i> Practice from fundamentals to trading systems</span><span><i>03</i> Your notes and progress, kept together</span></div>
      </div>
      <div className="login-story-foot"><ShieldCheck size={15}/> Private sign-in · Encrypted by Supabase Auth</div>
    </motion.section>
    <section className="login-panel-wrap"><AnimatePresence mode="wait"><motion.div className="login-panel" key={setupRequired?'setup':'login'} initial={{opacity:0,y:14,scale:.985}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:-8}} transition={{duration:.35,ease:'easeOut'}}>
      <span className="login-mobile-brand"><Layers3 size={18}/> Backend Atlas</span>
      {setupRequired?<><div className="login-lock"><LockKeyhole size={21}/></div><span className="login-kicker">ADMIN ACCESS SETUP</span><h2>Connect your Supabase project</h2><p className="login-panel-subtitle">The sign-in gate is ready. Add the project settings and the single admin account to enable it.</p><div className="login-setup-steps"><b>1. Add these values to <code>.env.local</code></b><pre>VITE_SUPABASE_URL=…<br/>VITE_SUPABASE_PUBLISHABLE_KEY=…<br/>VITE_ADMIN_EMAIL=admin@example.com</pre><b>2. Run <code>supabase/schema.sql</code></b><b>3. Create one Auth user and disable public sign-ups</b><b>4. Add that user to <code>backend_atlas_admins</code></b></div><p className="login-warning">No password is stored in this app. Supabase Auth handles the password securely.</p></>
        :<><div className="login-lock"><LockKeyhole size={21}/></div><span className="login-kicker">WELCOME BACK</span><h2>Sign in to your workspace</h2><p className="login-panel-subtitle">Use the admin credentials managed in your Supabase project.</p><form className="login-form" onSubmit={submit}><label htmlFor="admin-email">Admin email</label><div className="login-input-wrap"><Mail size={16}/><input id="admin-email" type="email" autoComplete="username" required value={email} onChange={(event)=>setEmail(event.target.value)} placeholder="admin@example.com"/></div><label htmlFor="admin-password">Password</label><div className="login-input-wrap"><LockKeyhole size={16}/><input id="admin-password" type={showPassword?'text':'password'} autoComplete="current-password" required value={password} onChange={(event)=>setPassword(event.target.value)} placeholder="Enter your password"/><button type="button" aria-label={showPassword?'Hide password':'Show password'} onClick={()=>setShowPassword((value)=>!value)}>{showPassword?<EyeOff size={16}/>:<Eye size={16}/>}</button></div>{error&&<div className="login-error" role="alert">{error}</div>}<button className="login-submit" disabled={busy}>{busy?<LoaderCircle size={17} className="spin"/>:<>Enter workspace <ArrowRight size={16}/></>}</button></form><div className="login-secure-note"><ShieldCheck size={15}/> Single-admin access · Protected by Supabase RLS</div></>}
      {onDevPreview&&<button className="dev-preview-button" type="button" onClick={onDevPreview}>Open local preview <ArrowRight size={14}/><small>Development only</small></button>}
    </motion.div></AnimatePresence><footer className="login-footer">Backend Atlas <span>·</span> Private learning workspace</footer></section>
  </main>;
}
