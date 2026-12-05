"use client";
import { useEffect, useState } from "react";
import { auth, db } from "./lib/firebase";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged, sendEmailVerification, sendPasswordResetEmail, updateProfile } from "firebase/auth";
import { collection, addDoc, getDocs, updateDoc, doc } from "firebase/firestore";

const COUNTIES = ["Baringo","Bomet","Bungoma","Busia","Elgeyo-Marakwet","Embu","Garissa","Homa Bay","Isiolo","Kajiado","Kakamega","Kericho","Kiambu","Kilifi","Kirinyaga","Kisii","Kisumu","Kitui","Kwale","Laikipia","Lamu","Machakos","Makueni","Mandera","Marsabit","Meru","Migori","Mombasa","Murang'a","Nairobi","Nakuru","Nandi","Narok","Nyamira","Nyandarua","Nyeri","Samburu","Siaya","Taita-Taveta","Tana River","Tharaka-Nithi","Trans Nzoia","Turkana","Uasin Gishu","Vihiga","Wajir","West Pokot"];
const HOSPITALS = ["Kenyatta National Hospital","Kisumu County Hospital","Jaramogi Oginga Odinga Hospital","Siaya County Referral Hospital","Moi Teaching & Referral Hospital","Kenyatta University Hospital","Aga Khan Hospital Kisumu","Aga Khan Hospital Nairobi","Nairobi Hospital","MP Shah Hospital","Kisii Teaching & Referral Hospital","Homa Bay County Hospital","Migori County Referral Hospital","Mombasa County Referral Hospital","Coast General Hospital","Nakuru County Referral Hospital"];
const ADMIN_EMAIL = "admin@nhif.co.ke";

export default function Home() {
  const [user, setUser] = useState<any>(null);
  const [page, setPage] = useState<"home"|"login"|"register"|"dashboard"|"forgot">("home");
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [name, setName] = useState(""); const [idNo, setIdNo] = useState(""); const [phone, setPhone] = useState(""); const [county, setCounty] = useState("Kisumu");
  const [members, setMembers] = useState<any[]>([]); const [claims, setClaims] = useState<any[]>([]); const [dependants, setDependants] = useState<any[]>([]);
  const [balance, setBalance] = useState(10000);
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const [hospital, setHospital] = useState(HOSPITALS[1]); const [amount, setAmount] = useState("");
  const [depName, setDepName] = useState(""); const [depRel, setDepRel] = useState("Spouse"); const [depDob, setDepDob] = useState("");
  const [topupAmt, setTopupAmt] = useState(""); const [topupMethod, setTopupMethod] = useState("M-Pesa");
  const [search, setSearch] = useState(""); const [cooldown, setCooldown] = useState(0); const [displayName, setDisplayName] = useState("");
  const [isAdminAccount, setIsAdminAccount] = useState(false);

  useEffect(() => { const un = onAuthStateChanged(auth, async (u) => { setUser(u); if (u) { setPage("dashboard"); await loadData(u.email, u.displayName || ""); } }); return () => un(); }, []);
  useEffect(() => { if (cooldown <= 0) return; const t = setTimeout(() => setCooldown(cooldown - 1), 1000); return () => clearTimeout(t); }, [cooldown]);

  const loadData = async (currentEmail?: string, authName?: string) => {
    try {
      const mSnap = await getDocs(collection(db, "members")); const mList = mSnap.docs.map((d) => ({ id: d.id, ...d.data() } as any)); setMembers(mList);
      const cSnap = await getDocs(collection(db, "claims")); setClaims(cSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
      const dSnap = await getDocs(collection(db, "dependants")); setDependants(dSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
      const me = mList.find((m) => m.email === (currentEmail || user?.email));
      if (me?.name) setDisplayName(me.name); else if (authName) setDisplayName(authName);
      // ADMIN CHECK: Firestore role = admin OR email = admin@nhif.co.ke
      if (me?.role === "admin" || currentEmail === ADMIN_EMAIL || user?.email === ADMIN_EMAIL) setIsAdminAccount(true); else setIsAdminAccount(false);
    } catch (e: any) { setErr("Firestore: " + e.message); }
  };

  const myProfile = members.find((m) => m.email === user?.email);
  const myName = myProfile?.name || displayName || user?.displayName || "Member";
  const myClaims = claims.filter((c) => c.memberEmail === user?.email);
  const myDeps = dependants.filter((d) => d.memberEmail === user?.email);
  const isAdmin = isAdminAccount || user?.email === ADMIN_EMAIL;

  const doRegister = async () => {
    setErr(""); setMsg("");
    if (!name.trim() || !/^\d{8}$/.test(idNo.trim())) { setErr("Name required, ID No must be 8 digits."); return; }
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: name.trim() });
      try { await sendEmailVerification(cred.user); } catch {}
      // If email is admin email, save role = admin, else member
      const role = email.toLowerCase() === ADMIN_EMAIL ? "admin" : "member";
      await addDoc(collection(db, "members"), { uid: cred.user.uid, name: name.trim(), email, idNo: idNo.trim(), phone, county, role, status: "Active", createdAt: new Date().toISOString() });
      setDisplayName(name.trim());
      if (role === "admin") setMsg(`Welcome, ${name.trim()}! Admin account created. Login to see Admin Dashboard.`);
      else setMsg(`Welcome, ${name.trim()}! Account created. Check email for verification, then login.`);
      setPage("login");
    } catch (e: any) {
      if (e.code === "auth/too-many-requests") setErr("Too many attempts. Wait 10 mins — account may already exist, try Login.");
      else if (e.code === "auth/email-already-in-use") setErr("This email already registered. Go to Login — if it's admin@nhif.co.ke, login as Admin.");
      else setErr(e.message);
    }
  };
  const doLogin = async () => { setErr(""); try { const cred = await signInWithEmailAndPassword(auth, email, password); if (cred.user.displayName) setDisplayName(cred.user.displayName); await loadData(cred.user.email || email, cred.user.displayName || ""); setMsg(cred.user.email === ADMIN_EMAIL ? "Welcome, Admin!" : "Welcome back!"); } catch (e: any) { if (e.code === "auth/too-many-requests") setErr("Too many logins. Wait 10 mins."); else setErr(e.message); } };
  const doForgot = async () => { if (!email.trim()) { setErr("Enter email first."); return; } try { await sendPasswordResetEmail(auth, email); setMsg(`Reset link sent to ${email}.`); setCooldown(60); } catch (e: any) { setErr(e.message); } };
  const resendCode = async () => { if (cooldown > 0) return; if (!auth.currentUser) return; try { await sendEmailVerification(auth.currentUser); setMsg("Verification re-sent."); setCooldown(60); } catch (e: any) { setErr("Wait 10 mins, too many requests."); setCooldown(60); } };
  const submitClaim = async () => { if (!amount) return; await addDoc(collection(db, "claims"), { memberEmail: user.email, member: myName, hospital, amount: Number(amount), status: "Pending", date: new Date().toISOString().slice(0, 10) }); setAmount(""); setMsg("Claim submitted to " + hospital); loadData(); };
  const addDep = async () => { if (!depName.trim()) return; await addDoc(collection(db, "dependants"), { memberEmail: user.email, memberName: myName, name: depName.trim(), relation: depRel, dob: depDob }); setDepName(""); setMsg("Dependant added."); loadData(); };
  const doTopup = async () => { if (!topupAmt) return; await addDoc(collection(db, "topups"), { memberEmail: user.email, memberName: myName, amount: Number(topupAmt), method: topupMethod, date: new Date().toISOString().slice(0, 10) }); setBalance(balance + Number(topupAmt)); setTopupAmt(""); setMsg(`Top-up KES ${topupAmt} via ${topupMethod} successful!`); };
  const updateClaim = async (id: string, s: string) => { await updateDoc(doc(db, "claims", id), { status: s }); if (s === "Approved") { const c = claims.find((x) => x.id === id); if (c) setBalance(balance - c.amount); } loadData(); };
  const makeAdmin = async (memberId: string) => { await updateDoc(doc(db, "members", memberId), { role: "admin" }); setMsg("User promoted to Admin. They need to logout + login again."); loadData(); };
  const makeMember = async (memberId: string) => { await updateDoc(doc(db, "members", memberId), { role: "member" }); setMsg("User changed back to Member."); loadData(); };

  const input = { width: "100%", padding: 12, margin: "6px 0", borderRadius: 8, border: "1px solid #CBD5E1" } as const;
  const btnGreen = { background: "#007A33", color: "white", padding: "12px 20px", borderRadius: 10, fontWeight: 800, border: "none", cursor: "pointer" } as const;

  if (page === "home" && !user) return (
    <main style={{ fontFamily: "system-ui", background: "#F0FDF4", minHeight: "100vh" }}>
      <header style={{ background: "#007A33", color: "white", padding: "16px 32px", display: "flex", justifyContent: "space-between", borderBottom: "4px solid #FFC72C" }}>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}><div style={{ background: "white", color: "#007A33", width: 52, height: 52, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 900, border: "3px solid #FFC72C" }}>NHIF</div><div><b style={{ fontSize: 22 }}>NHIF Pro</b><div style={{ fontSize: 12 }}>National Hospital Insurance Fund</div></div></div>
        <div style={{ display: "flex", gap: 8 }}><button onClick={() => setPage("login")} style={{ background: "white", color: "#007A33", padding: "10px 18px", borderRadius: 20, fontWeight: 800, border: "none" }}>Login</button><button onClick={() => setPage("register")} style={{ background: "#FFC72C", padding: "10px 18px", borderRadius: 20, fontWeight: 800, border: "none" }}>Register</button></div>
      </header>
      <div style={{ background: "#FFC72C", textAlign: "center", padding: 6, fontWeight: 700, color: "#14532D", fontSize: 13 }}>Boresha Afya Yako • Quality Healthcare for All Kenyans</div>
      <section style={{ maxWidth: 1100, margin: "0 auto", padding: "48px 32px", textAlign: "center" }}>
        <h1 style={{ fontSize: 44, margin: 0 }}>Your Health, Covered.</h1>
        <p style={{ color: "#475569", fontSize: 18, maxWidth: 700, margin: "16px auto" }}>Members register & claim. Admins approve. All in one portal for all 47 counties.</p>
        <div style={{ display: "flex", gap: 12, justifyContent: "center" }}><button onClick={() => setPage("register")} style={btnGreen}>Get Covered — Register</button><button onClick={() => setPage("login")} style={{ background: "white", border: "1px solid #007A33", color: "#007A33", padding: "12px 20px", borderRadius: 10, fontWeight: 800 }}>Login — Member / Admin</button></div>
        <div style={{ background: "white", padding: 16, borderRadius: 12, marginTop: 24, textAlign: "left", maxWidth: 700, marginLeft: "auto", marginRight: "auto" }}><b>Demo Admin:</b> Register / Login with <b>admin@nhif.co.ke</b> / <b>Admin123</b> to see Admin Dashboard.<br/><b>Demo Member:</b> Register with your own email, top up, add dependant, submit claim.</div>
      </section>
    </main>
  );

  if ((page === "login" || page === "register" || page === "forgot") && !user) return (
    <main style={{ fontFamily: "system-ui", background: "#F0FDF4", minHeight: "100vh" }}>
      <header style={{ background: "#007A33", color: "white", padding: "16px 32px", borderBottom: "4px solid #FFC72C" }}><button onClick={() => setPage("home")} style={{ background: "none", border: "none", color: "white", fontWeight: 800 }}>← Back to Home</button></header>
      <div style={{ maxWidth: 460, margin: "32px auto", background: "white", padding: 24, borderRadius: 12 }}>
        <h2 style={{ marginTop: 0 }}>{page === "login" ? "Login — Member / Admin" : page === "register" ? "Register — Member / Admin" : "Reset Password"}</h2>
        {page === "register" && (<><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full Name" style={input} /><input value={idNo} onChange={(e) => setIdNo(e.target.value)} placeholder="ID No — 8 digits" style={input} /><input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone — 07XXXXXXXX" style={input} /><select value={county} onChange={(e) => setCounty(e.target.value)} style={input}>{COUNTIES.map((c) => <option key={c}>{c}</option>)}</select><p style={{ fontSize: 12, color: "#64748B" }}>To register as Admin, use email <b>admin@nhif.co.ke</b></p></>)}
        <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" style={input} />
        {page !== "forgot" && <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (6+ chars)" style={input} />}
        {err && <div style={{ background: "#FEE2E2", padding: 10, borderRadius: 8 }}>{err}</div>}{msg && <div style={{ background: "#DCFCE7", padding: 10, borderRadius: 8 }}>{msg}</div>}
        {page === "login" && (<><button onClick={doLogin} style={{ ...btnGreen, width: "100%", marginTop: 8 }}>Login</button><button onClick={() => setPage("forgot")} style={{ background: "none", border: "none", color: "#DC2626", fontWeight: 700, width: "100%", marginTop: 10 }}>Forgot Password? Reset here</button><button onClick={() => setPage("register")} style={{ background: "none", border: "none", color: "#007A33", fontWeight: 700, width: "100%" }}>No account? Register</button></>)}
        {page === "register" && (<><button onClick={doRegister} style={{ ...btnGreen, width: "100%", marginTop: 8 }}>Create Account</button><button onClick={() => setPage("login")} style={{ background: "none", border: "none", color: "#007A33", fontWeight: 700, width: "100%", marginTop: 10 }}>Have account? Login</button></>)}
        {page === "forgot" && (<><button onClick={doForgot} disabled={cooldown > 0} style={{ ...btnGreen, width: "100%", background: cooldown > 0 ? "#94A3B8" : "#007A33" }}>{cooldown > 0 ? `Wait ${cooldown}s` : "Send Reset Link"}</button><button onClick={() => setPage("login")} style={{ background: "none", border: "none", color: "#007A33", fontWeight: 700, width: "100%", marginTop: 10 }}>← Back to Login</button></>)}
      </div>
    </main>
  );

  return (
    <main style={{ fontFamily: "system-ui", background: "#F0FDF4", minHeight: "100vh", color: "#0F172A" }}>
      <header style={{ background: "#007A33", color: "white", padding: "16px 32px", display: "flex", justifyContent: "space-between", borderBottom: "4px solid #FFC72C" }}>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}><div style={{ background: "white", color: "#007A33", width: 48, height: 48, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 900, border: "3px solid #FFC72C" }}>NHIF</div><div><b>NHIF Pro</b><div style={{ fontSize: 12 }}>{isAdmin ? "Admin Dashboard" : "Member Dashboard"} • {myName}</div></div></div>
        <button onClick={() => { signOut(auth); setUser(null); setDisplayName(""); setIsAdminAccount(false); setPage("home"); }} style={{ background: "white", color: "#007A33", padding: "8px 16px", borderRadius: 20, fontWeight: 800, border: "none" }}>Logout</button>
      </header>
      <section style={{ maxWidth: 1100, margin: "0 auto", padding: "24px 32px" }}>
        <div style={{ background: "white", padding: 20, borderRadius: 12, marginBottom: 16, borderLeft: "6px solid #007A33" }}>
          <h2 style={{ margin: 0 }}>Welcome, {myName} 👋</h2>
          <p style={{ color: "#64748B", margin: "6px 0" }}>{isAdmin ? "Admin Account • You can approve / reject claims and promote members" : myProfile ? `${myProfile.county} County • ID: ${myProfile.idNo} • ${myProfile.phone}` : "Member"} • Status: Active</p>
          {!isAdmin && <div style={{ fontSize: 28, fontWeight: 900, color: "#007A33" }}>Balance: KES {balance.toLocaleString()}</div>}
        </div>
        {user && !user.emailVerified && (<div style={{ background: "#FEF9C3", padding: 12, borderRadius: 8, marginBottom: 12 }}>⚠️ Hi {myName}, email not verified. <button onClick={resendCode} disabled={cooldown > 0} style={{ background: cooldown > 0 ? "#94A3B8" : "#007A33", color: "white", padding: "6px 12px", borderRadius: 8, border: "none", fontWeight: 700 }}>{cooldown > 0 ? `Wait ${cooldown}s` : "Resend Code"}</button></div>)}
        {msg && <div style={{ background: "#DCFCE7", padding: 12, borderRadius: 8, marginBottom: 12 }}>{msg}</div>}
        {err && <div style={{ background: "#FEE2E2", padding: 12, borderRadius: 8, marginBottom: 12 }}>{err}</div>}
        {!isAdmin && (<>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            <div style={{ background: "white", padding: 20, borderRadius: 12 }}><h3>Top Up Cover</h3><input value={topupAmt} onChange={(e) => setTopupAmt(e.target.value)} placeholder="Amount KES" type="number" style={input} /><select value={topupMethod} onChange={(e) => setTopupMethod(e.target.value)} style={input}><option>M-Pesa</option><option>Card</option><option>Bank Transfer</option></select><button onClick={doTopup} style={btnGreen}>Top Up via {topupMethod}</button></div>
            <div style={{ background: "white", padding: 20, borderRadius: 12 }}><h3>Add Dependant</h3><input value={depName} onChange={(e) => setDepName(e.target.value)} placeholder="Dependant Full Name" style={input} /><select value={depRel} onChange={(e) => setDepRel(e.target.value)} style={input}><option>Spouse</option><option>Child</option><option>Parent</option><option>Other</option></select><input value={depDob} onChange={(e) => setDepDob(e.target.value)} type="date" style={input} /><button onClick={addDep} style={btnGreen}>Add Dependant</button>{myDeps.map((d) => (<div key={d.id} style={{ padding: "8px 0", borderBottom: "1px solid #F1F5F9" }}>{d.name} • {d.relation} • {d.dob}</div>))}</div>
          </div>
          <div style={{ background: "white", padding: 20, borderRadius: 12, marginTop: 16 }}><h3>Submit Claim — Choose Hospital</h3><select value={hospital} onChange={(e) => setHospital(e.target.value)} style={input}>{HOSPITALS.map((h) => <option key={h}>{h}</option>)}</select><input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount KES" type="number" style={input} /><button onClick={submitClaim} style={btnGreen}>Submit Claim</button><h4>My Claims</h4>{myClaims.map((c) => (<div key={c.id} style={{ padding: "10px 0", borderBottom: "1px solid #F1F5F9" }}><b>{c.hospital}</b> • KES {c.amount} • {c.date} • <b>{c.status}</b></div>))}</div>
        </>)}
        {isAdmin && (<><div style={{ background: "white", padding: 20, borderRadius: 12, marginBottom: 16 }}><h3>All Members — Promote to Admin</h3><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name..." style={input} />{members.filter((m) => m.name?.toLowerCase().includes(search.toLowerCase())).map((m) => (<div key={m.id} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: "1px solid #F1F5F9" }}><div><b>{m.name}</b> • {m.email} • ID: {m.idNo} • {m.county} • <b>{m.role || "member"}</b></div>{m.role !== "admin" ? <button onClick={() => makeAdmin(m.id)} style={{ background: "#007A33", color: "white", padding: "6px 12px", borderRadius: 8, border: "none", fontWeight: 700 }}>Make Admin</button> : <button onClick={() => makeMember(m.id)} style={{ background: "#64748B", color: "white", padding: "6px 12px", borderRadius: 8, border: "none" }}>Make Member</button>}</div>))}</div><div style={{ background: "white", padding: 20, borderRadius: 12 }}><h3>All Claims</h3>{claims.map((c) => (<div key={c.id} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0" }}><div><b>{c.member}</b> • {c.hospital} • KES {c.amount} • <b>{c.status}</b></div><div style={{ display: "flex", gap: 6 }}>{c.status !== "Approved" && <button onClick={() => updateClaim(c.id, "Approved")} style={{ background: "#007A33", color: "white", padding: "8px 12px", borderRadius: 8, border: "none" }}>Approve</button>}{c.status !== "Rejected" && <button onClick={() => updateClaim(c.id, "Rejected")} style={{ background: "#DC2626", color: "white", padding: "8px 12px", borderRadius: 8, border: "none" }}>Reject</button>}</div></div>))}</div></>)}
      </section>
    </main>
  );
}