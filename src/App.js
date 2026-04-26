import { useState, useEffect, useMemo } from "react";

// ─── Constants ───────────────────────────────────────────────────────────────
const RELATIONS = ["Family", "Friend", "Colleague", "Partner", "Classmate", "Mentor", "Other"];
const REMINDER_OPTIONS = [1, 3, 7, 14, 30];
const NOTIFY_VIA = ["Email", "Phone (SMS)"];

const REL_CONFIG = {
  Family:    { color: "#f97316", light: "#ffedd5" },
  Friend:    { color: "#3b82f6", light: "#dbeafe" },
  Colleague: { color: "#8b5cf6", light: "#ede9fe" },
  Partner:   { color: "#ec4899", light: "#fce7f3" },
  Classmate: { color: "#10b981", light: "#d1fae5" },
  Mentor:    { color: "#f59e0b", light: "#fef3c7" },
  Other:     { color: "#6b7280", light: "#f3f4f6" },
};

// ─── Helpers ─────────────────────────────────────────────────────────────────
function daysUntilBirthday(dateStr) {
  const today = new Date();
  const [, month, day] = dateStr.split("-").map(Number);
  let next = new Date(today.getFullYear(), month - 1, day);
  const todayFlat = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (next < todayFlat) next = new Date(today.getFullYear() + 1, month - 1, day);
  return Math.round((next - todayFlat) / 86400000);
}
function getAge(dateStr) {
  const [year, month, day] = dateStr.split("-").map(Number);
  const today = new Date();
  let age = today.getFullYear() - year;
  if (today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day)) age--;
  return age;
}
function formatDate(dateStr) {
  const [, month, day] = dateStr.split("-").map(Number);
  return new Date(2000, month - 1, day).toLocaleDateString("en-US", { month: "long", day: "numeric" });
}
function getZodiac(dateStr) {
  const [, m, d] = dateStr.split("-").map(Number);
  const signs = [
    [1,20,"Aquarius"],[2,19,"Pisces"],[3,21,"Aries"],[4,20,"Taurus"],
    [5,21,"Gemini"],[6,21,"Cancer"],[7,23,"Leo"],[8,23,"Virgo"],
    [9,23,"Libra"],[10,23,"Scorpio"],[11,22,"Sagittarius"],[12,22,"Capricorn"],
  ];
  for (const [sm, sd, name] of signs) {
    if (m === sm && d >= sd) return name;
    if (m === sm + 1 && d < sd) return name;
  }
  return "Capricorn";
}
function hashPassword(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = ((hash << 5) - hash) + str.charCodeAt(i);
  return (hash >>> 0).toString(36);
}
function getUsers() {
  try { return JSON.parse(localStorage.getItem("bk_users") || "[]"); } catch { return []; }
}
function saveUsers(users) { localStorage.setItem("bk_users", JSON.stringify(users)); }
function getUserData(uid) {
  try { return JSON.parse(localStorage.getItem(`bk_data_${uid}`) || "[]"); } catch { return []; }
}
function saveUserData(uid, data) { localStorage.setItem(`bk_data_${uid}`, JSON.stringify(data)); }
function getSession() {
  try { return JSON.parse(sessionStorage.getItem("bk_session") || "null"); } catch { return null; }
}
function saveSession(user) { sessionStorage.setItem("bk_session", JSON.stringify(user)); }
function clearSession() { sessionStorage.removeItem("bk_session"); }

// ─── Shared UI ────────────────────────────────────────────────────────────────
const iStyle = {
  width: "100%", padding: "11px 14px", borderRadius: 10,
  border: "1.5px solid #e5e7eb", background: "#f9fafb",
  color: "#111827", fontSize: 15, boxSizing: "border-box", outline: "none",
  fontFamily: "system-ui, sans-serif",
};

function Avatar({ name, rel, size = 44 }) {
  const cfg = REL_CONFIG[rel] || REL_CONFIG.Other;
  const initials = name.trim().split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase();
  return (
    <div style={{ width: size, height: size, borderRadius: "50%", background: cfg.light, border: `2px solid ${cfg.color}55`, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: size * 0.33, color: cfg.color, flexShrink: 0 }}>{initials}</div>
  );
}
function Badge({ label, rel }) {
  const cfg = REL_CONFIG[rel] || REL_CONFIG.Other;
  return <span style={{ fontSize: 11, fontWeight: 600, padding: "2px 9px", borderRadius: 20, background: cfg.light, color: cfg.color, border: `1px solid ${cfg.color}33`, whiteSpace: "nowrap" }}>{label}</span>;
}
function DaysChip({ days }) {
  if (days === 0) return <span style={{ background: "#fef3c7", color: "#d97706", borderRadius: 20, padding: "3px 12px", fontSize: 12, fontWeight: 700, border: "1px solid #fde68a" }}>Today!</span>;
  if (days <= 7)  return <span style={{ background: "#fce7f3", color: "#db2777", borderRadius: 20, padding: "3px 12px", fontSize: 12, fontWeight: 700, border: "1px solid #fbcfe8" }}>In {days}d</span>;
  if (days <= 30) return <span style={{ background: "#dbeafe", color: "#1d4ed8", borderRadius: 20, padding: "3px 12px", fontSize: 12, fontWeight: 600, border: "1px solid #bfdbfe" }}>In {days}d</span>;
  return <span style={{ background: "#f3f4f6", color: "#6b7280", borderRadius: 20, padding: "3px 12px", fontSize: 12, border: "1px solid #e5e7eb" }}>In {days}d</span>;
}

// ─── Auth Pages ───────────────────────────────────────────────────────────────
function AuthPage({ onLogin }) {
  const [mode, setMode] = useState("login"); // "login" | "signup" | "forgot"
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "" });
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  const set = (k, v) => { setForm(f => ({ ...f, [k]: v })); setError(""); };

  const handleLogin = () => {
    if (!form.email || !form.password) { setError("Please fill in all fields."); return; }
    setLoading(true);
    setTimeout(() => {
      const users = getUsers();
      const user = users.find(u => u.email.toLowerCase() === form.email.toLowerCase() && u.password === hashPassword(form.password));
      if (!user) { setError("Invalid email or password."); setLoading(false); return; }
      saveSession(user);
      setLoading(false);
      onLogin(user);
    }, 700);
  };

  const handleSignup = () => {
    if (!form.name.trim() || !form.email || !form.password || !form.confirm) { setError("Please fill in all fields."); return; }
    if (!/\S+@\S+\.\S+/.test(form.email)) { setError("Please enter a valid email."); return; }
    if (form.password.length < 6) { setError("Password must be at least 6 characters."); return; }
    if (form.password !== form.confirm) { setError("Passwords do not match."); return; }
    const users = getUsers();
    if (users.find(u => u.email.toLowerCase() === form.email.toLowerCase())) { setError("An account with this email already exists."); return; }
    setLoading(true);
    setTimeout(() => {
      const newUser = { id: Date.now().toString(), name: form.name.trim(), email: form.email.toLowerCase(), password: hashPassword(form.password), createdAt: new Date().toISOString() };
      saveUsers([...users, newUser]);
      saveSession(newUser);
      setLoading(false);
      onLogin(newUser);
    }, 700);
  };

  const handleForgot = () => {
    if (!form.email) { setError("Enter your email address."); return; }
    const users = getUsers();
    const user = users.find(u => u.email.toLowerCase() === form.email.toLowerCase());
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      if (user) setSuccess(`A reset link would be sent to ${form.email} in a real app.`);
      else setError("No account found with that email.");
    }, 700);
  };

  const switchMode = (m) => { setMode(m); setError(""); setSuccess(""); setForm({ name: "", email: "", password: "", confirm: "" }); };

  return (
    <div style={{ minHeight: "100vh", background: "linear-gradient(135deg, #fff7ed 0%, #fdf2f8 50%, #eff6ff 100%)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, fontFamily: "system-ui, -apple-system, sans-serif" }}>

      {/* Decorative blobs */}
      <div style={{ position: "fixed", top: -80, right: -80, width: 300, height: 300, borderRadius: "50%", background: "rgba(249,115,22,0.08)", pointerEvents: "none" }} />
      <div style={{ position: "fixed", bottom: -60, left: -60, width: 240, height: 240, borderRadius: "50%", background: "rgba(236,72,153,0.08)", pointerEvents: "none" }} />
      <div style={{ position: "fixed", top: "40%", left: -40, width: 160, height: 160, borderRadius: "50%", background: "rgba(59,130,246,0.06)", pointerEvents: "none" }} />

      <div style={{ width: "100%", maxWidth: 440 }}>
        {/* Logo */}
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <div style={{ width: 64, height: 64, borderRadius: 20, background: "linear-gradient(135deg, #f97316, #ec4899)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 32, margin: "0 auto 14px", boxShadow: "0 8px 24px rgba(249,115,22,0.3)" }}>🎂</div>
          <div style={{ fontWeight: 800, fontSize: 26, color: "#111827", letterSpacing: -0.5 }}>BirthdayKeeper</div>
          <div style={{ fontSize: 14, color: "#9ca3af", marginTop: 4 }}>Never miss a birthday again</div>
        </div>

        {/* Card */}
        <div style={{ background: "#fff", borderRadius: 24, boxShadow: "0 20px 60px rgba(0,0,0,0.1), 0 4px 16px rgba(0,0,0,0.06)", overflow: "hidden" }}>

          {/* Tab bar (login/signup only) */}
          {mode !== "forgot" && (
            <div style={{ display: "flex", borderBottom: "1px solid #f1f5f9" }}>
              {[["login", "Sign In"], ["signup", "Create Account"]].map(([m, label]) => (
                <button key={m} onClick={() => switchMode(m)} style={{
                  flex: 1, padding: "16px", border: "none", background: "none", cursor: "pointer",
                  fontWeight: mode === m ? 700 : 500, fontSize: 15,
                  color: mode === m ? "#f97316" : "#9ca3af",
                  borderBottom: mode === m ? "2px solid #f97316" : "2px solid transparent",
                  transition: "all 0.2s", fontFamily: "system-ui, sans-serif",
                }}>{label}</button>
              ))}
            </div>
          )}

          <div style={{ padding: "28px 30px 30px" }}>

            {/* Forgot Password header */}
            {mode === "forgot" && (
              <div style={{ marginBottom: 24 }}>
                <button onClick={() => switchMode("login")} style={{ background: "none", border: "none", cursor: "pointer", color: "#9ca3af", fontSize: 13, padding: 0, display: "flex", alignItems: "center", gap: 6, marginBottom: 16 }}>
                  ← Back to Sign In
                </button>
                <div style={{ fontWeight: 800, fontSize: 20, color: "#111827" }}>Reset Password</div>
                <div style={{ fontSize: 13, color: "#6b7280", marginTop: 4 }}>We'll send a reset link to your email</div>
              </div>
            )}

            {/* Error / Success */}
            {error && (
              <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 10, padding: "10px 14px", fontSize: 13, color: "#dc2626", marginBottom: 18, display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 16 }}>⚠</span> {error}
              </div>
            )}
            {success && (
              <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 10, padding: "10px 14px", fontSize: 13, color: "#16a34a", marginBottom: 18, display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 16 }}>✓</span> {success}
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>

              {/* Name field (signup only) */}
              {mode === "signup" && (
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 6 }}>Full Name</div>
                  <input value={form.name} onChange={e => set("name", e.target.value)} placeholder="e.g. Arjun Kumar" style={iStyle}
                    onFocus={e => e.target.style.borderColor = "#f97316"} onBlur={e => e.target.style.borderColor = "#e5e7eb"} />
                </div>
              )}

              {/* Email */}
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 6 }}>Email Address</div>
                <input type="email" value={form.email} onChange={e => set("email", e.target.value)} placeholder="you@example.com" style={iStyle}
                  onFocus={e => e.target.style.borderColor = "#f97316"} onBlur={e => e.target.style.borderColor = "#e5e7eb"} />
              </div>

              {/* Password */}
              {mode !== "forgot" && (
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 6 }}>Password</div>
                  <div style={{ position: "relative" }}>
                    <input type={showPass ? "text" : "password"} value={form.password} onChange={e => set("password", e.target.value)}
                      placeholder={mode === "signup" ? "Min. 6 characters" : "Enter your password"}
                      style={{ ...iStyle, paddingRight: 44 }}
                      onFocus={e => e.target.style.borderColor = "#f97316"} onBlur={e => e.target.style.borderColor = "#e5e7eb"}
                      onKeyDown={e => { if (e.key === "Enter" && mode === "login") handleLogin(); }}
                    />
                    <button type="button" onClick={() => setShowPass(s => !s)} style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", fontSize: 16, color: "#9ca3af", padding: 0, lineHeight: 1 }}>
                      {showPass ? "🙈" : "👁"}
                    </button>
                  </div>
                </div>
              )}

              {/* Confirm Password (signup) */}
              {mode === "signup" && (
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 6 }}>Confirm Password</div>
                  <input type="password" value={form.confirm} onChange={e => set("confirm", e.target.value)} placeholder="Re-enter your password" style={iStyle}
                    onFocus={e => e.target.style.borderColor = "#f97316"} onBlur={e => e.target.style.borderColor = "#e5e7eb"}
                    onKeyDown={e => { if (e.key === "Enter") handleSignup(); }} />
                </div>
              )}

              {/* Forgot password link */}
              {mode === "login" && (
                <div style={{ textAlign: "right", marginTop: -8 }}>
                  <button onClick={() => switchMode("forgot")} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 13, color: "#f97316", fontWeight: 500, padding: 0 }}>Forgot password?</button>
                </div>
              )}

              {/* CTA Button */}
              <button
                onClick={mode === "login" ? handleLogin : mode === "signup" ? handleSignup : handleForgot}
                disabled={loading}
                style={{
                  width: "100%", padding: "13px", borderRadius: 12, border: "none",
                  background: loading ? "#e5e7eb" : "linear-gradient(135deg, #f97316 0%, #ec4899 100%)",
                  color: loading ? "#9ca3af" : "#fff", fontWeight: 700, fontSize: 16,
                  cursor: loading ? "not-allowed" : "pointer", marginTop: 4,
                  boxShadow: loading ? "none" : "0 4px 14px rgba(249,115,22,0.35)",
                  transition: "all 0.2s", fontFamily: "system-ui, sans-serif",
                }}>
                {loading ? "Please wait…" : mode === "login" ? "Sign In →" : mode === "signup" ? "Create Account →" : "Send Reset Link →"}
              </button>

              {/* Divider + switch mode */}
              {mode !== "forgot" && (
                <div style={{ textAlign: "center", fontSize: 13, color: "#9ca3af", marginTop: 4 }}>
                  {mode === "login"
                    ? <>Don't have an account? <button onClick={() => switchMode("signup")} style={{ background: "none", border: "none", cursor: "pointer", color: "#f97316", fontWeight: 700, padding: 0, fontSize: 13 }}>Sign up free</button></>
                    : <>Already have an account? <button onClick={() => switchMode("login")} style={{ background: "none", border: "none", cursor: "pointer", color: "#f97316", fontWeight: 700, padding: 0, fontSize: 13 }}>Sign in</button></>
                  }
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Feature hints */}
        <div style={{ display: "flex", justifyContent: "center", gap: 24, marginTop: 28, flexWrap: "wrap" }}>
          {["🔔 Smart Reminders", "📧 Email & SMS", "📅 Birthday Calendar"].map(f => (
            <div key={f} style={{ fontSize: 12, color: "#9ca3af", display: "flex", alignItems: "center", gap: 5 }}>{f}</div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── App Modals ───────────────────────────────────────────────────────────────
function FormModal({ editId, form, setForm, onSave, onClose }) {
  const toggleArr = (arr, val) => arr.includes(val) ? arr.filter(x => x !== val) : [...arr, val];
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 200, background: "rgba(15,15,25,0.65)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, fontFamily: "system-ui, sans-serif" }} onClick={onClose}>
      <div style={{ background: "#ffffff", borderRadius: 22, width: "100%", maxWidth: 500, maxHeight: "92vh", overflowY: "auto", boxShadow: "0 32px 80px rgba(0,0,0,0.25)" }} onClick={e => e.stopPropagation()}>
        <div style={{ padding: "22px 26px 18px", borderBottom: "1px solid #f1f5f9", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 42, height: 42, borderRadius: 12, background: "linear-gradient(135deg, #f97316, #ec4899)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, flexShrink: 0 }}>🎂</div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 18, color: "#111827" }}>{editId ? "Edit Birthday" : "Add Birthday"}</div>
              <div style={{ fontSize: 12, color: "#9ca3af", marginTop: 1 }}>{editId ? "Update the details below" : "Fill in the details to save a reminder"}</div>
            </div>
          </div>
          <button onClick={onClose} style={{ width: 32, height: 32, borderRadius: 8, border: "1px solid #e5e7eb", background: "#f9fafb", cursor: "pointer", fontSize: 18, color: "#9ca3af", display: "flex", alignItems: "center", justifyContent: "center" }}>×</button>
        </div>
        <div style={{ padding: "22px 26px", display: "flex", flexDirection: "column", gap: 18 }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 6 }}>Full Name *</div>
            <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Sarah Johnson" style={iStyle}
              onFocus={e => e.target.style.borderColor = "#f97316"} onBlur={e => e.target.style.borderColor = "#e5e7eb"} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 6 }}>Birthday *</div>
              <input type="date" value={form.dob} onChange={e => setForm(f => ({ ...f, dob: e.target.value }))} style={iStyle}
                onFocus={e => e.target.style.borderColor = "#f97316"} onBlur={e => e.target.style.borderColor = "#e5e7eb"} />
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 6 }}>Relationship</div>
              <select value={form.relation} onChange={e => setForm(f => ({ ...f, relation: e.target.value }))} style={{ ...iStyle, cursor: "pointer" }}
                onFocus={e => e.target.style.borderColor = "#f97316"} onBlur={e => e.target.style.borderColor = "#e5e7eb"}>
                {RELATIONS.map(r => <option key={r}>{r}</option>)}
              </select>
            </div>
          </div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 8 }}>Notify via</div>
            <div style={{ display: "flex", gap: 10 }}>
              {NOTIFY_VIA.map(v => {
                const active = form.notifyVia.includes(v);
                return (
                  <button key={v} type="button" onClick={() => setForm(f => ({ ...f, notifyVia: toggleArr(f.notifyVia, v) }))} style={{ flex: 1, padding: "10px 14px", borderRadius: 10, cursor: "pointer", border: active ? "2px solid #f97316" : "1.5px solid #e5e7eb", background: active ? "#fff7ed" : "#f9fafb", color: active ? "#c2410c" : "#6b7280", fontWeight: active ? 700 : 500, fontSize: 14 }}>
                    {v === "Email" ? "📧 Email" : "💬 SMS"}
                  </button>
                );
              })}
            </div>
          </div>
          {form.notifyVia.includes("Email") && (
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 6 }}>Email Address *</div>
              <input type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} placeholder="e.g. sarah@email.com" style={iStyle}
                onFocus={e => e.target.style.borderColor = "#f97316"} onBlur={e => e.target.style.borderColor = "#e5e7eb"} />
            </div>
          )}
          {form.notifyVia.includes("Phone (SMS)") && (
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 6 }}>Phone Number *</div>
              <input type="tel" value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} placeholder="e.g. +91 98765 43210" style={iStyle}
                onFocus={e => e.target.style.borderColor = "#f97316"} onBlur={e => e.target.style.borderColor = "#e5e7eb"} />
            </div>
          )}
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 8 }}>Remind me before</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {REMINDER_OPTIONS.map(d => {
                const active = form.reminderDays.includes(d);
                return (
                  <button key={d} type="button" onClick={() => setForm(f => ({ ...f, reminderDays: toggleArr(f.reminderDays, d) }))} style={{ padding: "7px 14px", borderRadius: 8, cursor: "pointer", border: active ? "2px solid #3b82f6" : "1.5px solid #e5e7eb", background: active ? "#eff6ff" : "#f9fafb", color: active ? "#1d4ed8" : "#6b7280", fontWeight: active ? 700 : 500, fontSize: 13 }}>
                    {d === 1 ? "1 day" : `${d} days`}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 6 }}>Personal Note <span style={{ fontWeight: 400, color: "#9ca3af" }}>(optional)</span></div>
            <textarea value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))} placeholder="Gift ideas, favourite things, memories..." rows={3}
              style={{ ...iStyle, resize: "vertical", lineHeight: 1.6 }}
              onFocus={e => e.target.style.borderColor = "#f97316"} onBlur={e => e.target.style.borderColor = "#e5e7eb"} />
          </div>
        </div>
        <div style={{ padding: "14px 26px 22px", borderTop: "1px solid #f1f5f9", display: "flex", gap: 12 }}>
          <button onClick={onClose} style={{ flex: 1, padding: "12px", borderRadius: 12, border: "1.5px solid #e5e7eb", background: "#f9fafb", color: "#374151", fontWeight: 600, cursor: "pointer", fontSize: 15 }}>Cancel</button>
          <button onClick={onSave} style={{ flex: 2, padding: "12px", borderRadius: 12, border: "none", background: "linear-gradient(135deg, #f97316, #ec4899)", color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: 15, boxShadow: "0 4px 14px rgba(249,115,22,0.4)" }}>{editId ? "Save Changes" : "Add Birthday 🎉"}</button>
        </div>
      </div>
    </div>
  );
}

function ViewModal({ person, onClose, onEdit }) {
  const cfg = REL_CONFIG[person.relation] || REL_CONFIG.Other;
  const days = daysUntilBirthday(person.dob);
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 200, background: "rgba(15,15,25,0.65)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, fontFamily: "system-ui, sans-serif" }} onClick={onClose}>
      <div style={{ background: "#ffffff", borderRadius: 22, width: "100%", maxWidth: 420, boxShadow: "0 32px 80px rgba(0,0,0,0.25)" }} onClick={e => e.stopPropagation()}>
        <div style={{ background: `linear-gradient(135deg, ${cfg.color}18, ${cfg.color}06)`, borderRadius: "22px 22px 0 0", padding: "28px 26px 20px", borderBottom: `1px solid ${cfg.color}22` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <Avatar name={person.name} rel={person.relation} size={56} />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 800, fontSize: 20, color: "#111827" }}>{person.name}</div>
              <div style={{ marginTop: 4 }}><Badge label={person.relation} rel={person.relation} /></div>
            </div>
            <button onClick={onClose} style={{ width: 32, height: 32, borderRadius: 8, border: "1px solid #e5e7eb", background: "#fff", cursor: "pointer", fontSize: 18, color: "#9ca3af", display: "flex", alignItems: "center", justifyContent: "center" }}>×</button>
          </div>
          <div style={{ marginTop: 16, display: "flex", alignItems: "center", gap: 10 }}>
            <DaysChip days={days} />
            <span style={{ fontSize: 13, color: "#6b7280" }}>{formatDate(person.dob)} · Turning {getAge(person.dob) + (days > 0 ? 1 : 0)}</span>
          </div>
        </div>
        <div style={{ padding: "20px 26px", display: "flex", flexDirection: "column", gap: 14 }}>
          {[
            ["⭐", "Zodiac", getZodiac(person.dob)],
            ...(person.email ? [["📧", "Email", person.email]] : []),
            ...(person.phone ? [["📱", "Phone", person.phone]] : []),
            ["🔔", "Reminders", (person.notifyVia?.join(" & ") || "—") + " · " + (person.reminderDays?.map(d => `${d}d`).join(", ") || "—") + " before"],
            ...(person.note ? [["📝", "Note", person.note]] : []),
          ].map(([icon, label, val]) => (
            <div key={label} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
              <span style={{ fontSize: 16, flexShrink: 0, marginTop: 1 }}>{icon}</span>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#9ca3af", textTransform: "uppercase", letterSpacing: 0.6 }}>{label}</div>
                <div style={{ fontSize: 14, color: "#111827", marginTop: 2 }}>{val}</div>
              </div>
            </div>
          ))}
        </div>
        <div style={{ padding: "0 26px 22px", display: "flex", gap: 10 }}>
          <button onClick={() => { onClose(); onEdit(person); }} style={{ flex: 1, padding: "11px", borderRadius: 12, border: "1.5px solid #e5e7eb", background: "#f9fafb", color: "#374151", fontWeight: 600, cursor: "pointer", fontSize: 14 }}>Edit</button>
          <button onClick={onClose} style={{ flex: 1, padding: "11px", borderRadius: 12, border: "none", background: `linear-gradient(135deg, ${cfg.color}, ${cfg.color}cc)`, color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: 14 }}>Close</button>
        </div>
      </div>
    </div>
  );
}

function DeleteModal({ onConfirm, onClose }) {
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 200, background: "rgba(15,15,25,0.65)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, fontFamily: "system-ui, sans-serif" }}>
      <div style={{ background: "#ffffff", borderRadius: 22, width: "100%", maxWidth: 360, boxShadow: "0 32px 80px rgba(0,0,0,0.25)", padding: "32px 28px", textAlign: "center" }} onClick={e => e.stopPropagation()}>
        <div style={{ width: 68, height: 68, borderRadius: "50%", background: "#fce7f3", border: "1px solid #fbcfe8", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 30, margin: "0 auto 18px" }}>🗑️</div>
        <div style={{ fontWeight: 800, fontSize: 19, color: "#111827", marginBottom: 8 }}>Remove birthday?</div>
        <div style={{ fontSize: 14, color: "#6b7280", lineHeight: 1.6, marginBottom: 24 }}>This person will be removed and you won't receive any future reminders for them.</div>
        <div style={{ display: "flex", gap: 12 }}>
          <button onClick={onClose} style={{ flex: 1, padding: "12px", borderRadius: 12, border: "1.5px solid #e5e7eb", background: "#f9fafb", color: "#374151", fontWeight: 600, cursor: "pointer", fontSize: 14 }}>Cancel</button>
          <button onClick={onConfirm} style={{ flex: 1, padding: "12px", borderRadius: 12, border: "none", background: "linear-gradient(135deg, #ec4899, #ef4444)", color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: 14, boxShadow: "0 4px 14px rgba(239,68,68,0.35)" }}>Yes, Remove</button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Dashboard ───────────────────────────────────────────────────────────
const DEFAULT_FORM = { name: "", dob: "", relation: "Friend", email: "", phone: "", reminderDays: [7], notifyVia: ["Email"], note: "" };

function Dashboard({ user, onLogout }) {
  const [people, setPeople] = useState(() => getUserData(user.id));
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [search, setSearch] = useState("");
  const [filterRel, setFilterRel] = useState("All");
  const [sortBy, setSortBy] = useState("upcoming");
  const [activeTab, setActiveTab] = useState("list");
  const [toast, setToast] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [viewPerson, setViewPerson] = useState(null);
  const [showUserMenu, setShowUserMenu] = useState(false);

  useEffect(() => { saveUserData(user.id, people); }, [people, user.id]);

  const showToast = (msg, type = "success") => { setToast({ msg, type }); setTimeout(() => setToast(null), 3000); };
  const openAdd = () => { setForm(DEFAULT_FORM); setEditId(null); setShowForm(true); };
  const openEdit = (p) => { setForm({ ...p, reminderDays: p.reminderDays || [7], notifyVia: p.notifyVia || ["Email"] }); setEditId(p.id); setShowForm(true); };

  const saveForm = () => {
    if (!form.name.trim() || !form.dob) { showToast("Name and birthday are required.", "error"); return; }
    if (form.notifyVia.includes("Email") && !form.email) { showToast("Email required for email reminders.", "error"); return; }
    if (form.notifyVia.includes("Phone (SMS)") && !form.phone) { showToast("Phone required for SMS reminders.", "error"); return; }
    if (editId) { setPeople(prev => prev.map(p => p.id === editId ? { ...form, id: editId } : p)); showToast("Updated!"); }
    else { setPeople(prev => [...prev, { ...form, id: Date.now().toString() }]); showToast("Birthday added!"); }
    setShowForm(false);
  };

  const deletePerson = (id) => { setPeople(prev => prev.filter(p => p.id !== id)); setConfirmDelete(null); showToast("Removed.", "info"); };

  const filtered = useMemo(() => {
    let list = people.filter(p => p.name.toLowerCase().includes(search.toLowerCase()) && (filterRel === "All" || p.relation === filterRel));
    if (sortBy === "upcoming") list = list.sort((a, b) => daysUntilBirthday(a.dob) - daysUntilBirthday(b.dob));
    else if (sortBy === "name") list = list.sort((a, b) => a.name.localeCompare(b.name));
    else list = list.sort((a, b) => a.relation.localeCompare(b.relation));
    return list;
  }, [people, search, filterRel, sortBy]);

  const upcoming7 = people.filter(p => daysUntilBirthday(p.dob) <= 7);
  const thisMonth = people.filter(p => parseInt(p.dob.split("-")[1]) === new Date().getMonth() + 1);
  const toastBg = { success: "#10b981", error: "#ef4444", info: "#3b82f6" };
  const userInitials = user.name.trim().split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase();

  return (
    <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", minHeight: "100vh", background: "#f8fafc" }}>
      {toast && (
        <div style={{ position: "fixed", top: 20, right: 20, zIndex: 999, background: toastBg[toast.type] || "#10b981", color: "#fff", borderRadius: 12, padding: "12px 20px", fontSize: 14, fontWeight: 600, boxShadow: "0 8px 24px rgba(0,0,0,0.15)" }}>
          {toast.type === "success" ? "✓ " : toast.type === "error" ? "✕ " : "ℹ "}{toast.msg}
        </div>
      )}

      {/* Header */}
      <div style={{ background: "#fff", borderBottom: "1px solid #f1f5f9", padding: "0 24px" }}>
        <div style={{ maxWidth: 920, margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between", height: 64 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 38, height: 38, borderRadius: 10, background: "linear-gradient(135deg, #f97316, #ec4899)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>🎂</div>
            <span style={{ fontWeight: 800, fontSize: 20, color: "#111827", letterSpacing: -0.5 }}>BirthdayKeeper</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button onClick={openAdd} style={{ background: "linear-gradient(135deg, #f97316, #ec4899)", color: "#fff", border: "none", borderRadius: 10, padding: "9px 20px", fontWeight: 700, fontSize: 14, cursor: "pointer", boxShadow: "0 4px 12px rgba(249,115,22,0.3)" }}>
              + Add Birthday
            </button>
            {/* User menu */}
            <div style={{ position: "relative" }}>
              <button onClick={() => setShowUserMenu(s => !s)} style={{ display: "flex", alignItems: "center", gap: 8, background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: 10, padding: "7px 12px", cursor: "pointer" }}>
                <div style={{ width: 28, height: 28, borderRadius: "50%", background: "linear-gradient(135deg, #f97316, #ec4899)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, color: "#fff" }}>{userInitials}</div>
                <span style={{ fontSize: 14, fontWeight: 600, color: "#374151", maxWidth: 100, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{user.name.split(" ")[0]}</span>
                <span style={{ fontSize: 10, color: "#9ca3af" }}>▼</span>
              </button>
              {showUserMenu && (
                <div style={{ position: "absolute", right: 0, top: "calc(100% + 8px)", background: "#fff", borderRadius: 14, border: "1px solid #f1f5f9", boxShadow: "0 12px 40px rgba(0,0,0,0.12)", minWidth: 220, zIndex: 100, overflow: "hidden" }}>
                  <div style={{ padding: "14px 16px", borderBottom: "1px solid #f1f5f9" }}>
                    <div style={{ fontWeight: 700, fontSize: 14, color: "#111827" }}>{user.name}</div>
                    <div style={{ fontSize: 12, color: "#9ca3af", marginTop: 2 }}>{user.email}</div>
                  </div>
                  <div style={{ padding: "8px" }}>
                    <div style={{ fontSize: 13, color: "#6b7280", padding: "6px 10px" }}>{people.length} birthdays saved</div>
                    <button onClick={() => { setShowUserMenu(false); clearSession(); onLogout(); }} style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "none", background: "#fef2f2", color: "#dc2626", fontWeight: 600, cursor: "pointer", fontSize: 14, textAlign: "left" }}>
                      Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      {showUserMenu && <div style={{ position: "fixed", inset: 0, zIndex: 99 }} onClick={() => setShowUserMenu(false)} />}

      <div style={{ maxWidth: 920, margin: "0 auto", padding: "28px 16px" }}>
        {/* Stats */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 14, marginBottom: 28 }}>
          {[
            { label: "Total", value: people.length, icon: "👥", color: "#3b82f6", bg: "#eff6ff" },
            { label: "This Month", value: thisMonth.length, icon: "📅", color: "#8b5cf6", bg: "#f5f3ff" },
            { label: "Next 7 Days", value: upcoming7.length, icon: "⚡", color: "#ec4899", bg: "#fdf2f8" },
            { label: "Today", value: people.filter(p => daysUntilBirthday(p.dob) === 0).length, icon: "🎂", color: "#f97316", bg: "#fff7ed" },
          ].map(s => (
            <div key={s.label} style={{ background: "#fff", borderRadius: 14, border: "1px solid #f1f5f9", padding: "16px 18px", display: "flex", alignItems: "center", gap: 12, boxShadow: "0 1px 4px rgba(0,0,0,0.04)" }}>
              <div style={{ width: 42, height: 42, borderRadius: 11, background: s.bg, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>{s.icon}</div>
              <div>
                <div style={{ fontSize: 26, fontWeight: 800, color: s.color, lineHeight: 1 }}>{s.value}</div>
                <div style={{ fontSize: 12, color: "#9ca3af", marginTop: 2 }}>{s.label}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div style={{ display: "flex", gap: 4, marginBottom: 22, background: "#f1f5f9", borderRadius: 12, padding: 4, width: "fit-content" }}>
          {[["list","All Birthdays"],["upcoming","Upcoming"],["timeline","Calendar"]].map(([tab, label]) => (
            <button key={tab} onClick={() => setActiveTab(tab)} style={{ padding: "8px 18px", borderRadius: 9, border: "none", background: activeTab === tab ? "#fff" : "transparent", color: activeTab === tab ? "#111827" : "#6b7280", fontWeight: activeTab === tab ? 700 : 500, cursor: "pointer", fontSize: 14, boxShadow: activeTab === tab ? "0 1px 4px rgba(0,0,0,0.08)" : "none" }}>{label}</button>
          ))}
        </div>

        {/* List Tab */}
        {activeTab === "list" && (
          <>
            <div style={{ display: "flex", gap: 10, marginBottom: 18, flexWrap: "wrap" }}>
              <input placeholder="Search by name..." value={search} onChange={e => setSearch(e.target.value)} style={{ flex: 1, minWidth: 160, padding: "10px 14px", borderRadius: 10, border: "1.5px solid #e5e7eb", background: "#fff", color: "#111827", fontSize: 14, outline: "none" }} />
              <select value={filterRel} onChange={e => setFilterRel(e.target.value)} style={{ padding: "10px 14px", borderRadius: 10, border: "1.5px solid #e5e7eb", background: "#fff", color: "#111827", fontSize: 14, outline: "none" }}>
                <option>All</option>
                {RELATIONS.map(r => <option key={r}>{r}</option>)}
              </select>
              <select value={sortBy} onChange={e => setSortBy(e.target.value)} style={{ padding: "10px 14px", borderRadius: 10, border: "1.5px solid #e5e7eb", background: "#fff", color: "#111827", fontSize: 14, outline: "none" }}>
                <option value="upcoming">Sort: Upcoming</option>
                <option value="name">Sort: Name</option>
                <option value="relation">Sort: Relation</option>
              </select>
            </div>
            {filtered.length === 0 ? (
              <div style={{ textAlign: "center", padding: "80px 20px" }}>
                <div style={{ fontSize: 56, marginBottom: 14 }}>🎈</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: "#374151", marginBottom: 6 }}>No birthdays here yet</div>
                <div style={{ fontSize: 14, color: "#9ca3af" }}>Click "Add Birthday" to get started</div>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {filtered.map(p => {
                  const days = daysUntilBirthday(p.dob);
                  return (
                    <div key={p.id} onClick={() => setViewPerson(p)}
                      style={{ background: "#fff", borderRadius: 14, border: days === 0 ? "2px solid #f97316" : "1px solid #f1f5f9", padding: "14px 16px", display: "flex", alignItems: "center", gap: 14, cursor: "pointer", boxShadow: "0 1px 4px rgba(0,0,0,0.04)", transition: "box-shadow 0.15s" }}
                      onMouseEnter={e => e.currentTarget.style.boxShadow = "0 6px 20px rgba(0,0,0,0.09)"}
                      onMouseLeave={e => e.currentTarget.style.boxShadow = "0 1px 4px rgba(0,0,0,0.04)"}
                    >
                      <Avatar name={p.name} rel={p.relation} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <span style={{ fontWeight: 700, fontSize: 15, color: "#111827" }}>{p.name}</span>
                          <Badge label={p.relation} rel={p.relation} />
                        </div>
                        <div style={{ fontSize: 13, color: "#6b7280", marginTop: 3 }}>{formatDate(p.dob)} · Turns {getAge(p.dob) + (days > 0 ? 1 : 0)} · {getZodiac(p.dob)}</div>
                        <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 2 }}>{p.notifyVia?.join(" & ")} · {p.reminderDays?.map(d => `${d}d`).join(", ")} before</div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <DaysChip days={days} />
                        <button onClick={e => { e.stopPropagation(); openEdit(p); }} style={{ background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: 8, padding: "6px 12px", cursor: "pointer", fontSize: 13, color: "#374151", fontWeight: 500 }}>Edit</button>
                        <button onClick={e => { e.stopPropagation(); setConfirmDelete(p.id); }} style={{ background: "#fdf2f8", border: "1px solid #fbcfe8", borderRadius: 8, padding: "6px 10px", cursor: "pointer", fontSize: 13, color: "#db2777" }}>✕</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* Upcoming Tab */}
        {activeTab === "upcoming" && (
          <div>
            {[
              { label: "Today 🎂", fn: d => d === 0 },
              { label: "Next 7 days", fn: d => d > 0 && d <= 7 },
              { label: "Next 30 days", fn: d => d > 7 && d <= 30 },
            ].map(({ label, fn }) => {
              const group = people.filter(p => fn(daysUntilBirthday(p.dob))).sort((a, b) => daysUntilBirthday(a.dob) - daysUntilBirthday(b.dob));
              if (!group.length) return null;
              return (
                <div key={label} style={{ marginBottom: 28 }}>
                  <div style={{ fontWeight: 700, fontSize: 12, color: "#9ca3af", textTransform: "uppercase", letterSpacing: 1, marginBottom: 12 }}>{label}</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {group.map(p => (
                      <div key={p.id} style={{ background: "#fff", borderRadius: 12, border: "1px solid #f1f5f9", padding: "12px 16px", display: "flex", alignItems: "center", gap: 12, boxShadow: "0 1px 4px rgba(0,0,0,0.04)" }}>
                        <Avatar name={p.name} rel={p.relation} size={40} />
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: 700, fontSize: 15, color: "#111827" }}>{p.name}</div>
                          <div style={{ fontSize: 13, color: "#6b7280" }}>{formatDate(p.dob)} · {p.relation}</div>
                        </div>
                        <DaysChip days={daysUntilBirthday(p.dob)} />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
            {!people.some(p => daysUntilBirthday(p.dob) <= 30) && (
              <div style={{ textAlign: "center", padding: "60px 20px" }}>
                <div style={{ fontSize: 44, marginBottom: 12 }}>🎉</div>
                <div style={{ fontWeight: 700, color: "#374151" }}>No upcoming birthdays in the next 30 days</div>
              </div>
            )}
          </div>
        )}

        {/* Timeline Tab */}
        {activeTab === "timeline" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map(month => {
              const monthPeople = people.filter(p => parseInt(p.dob.split("-")[1]) === month).sort((a, b) => parseInt(a.dob.split("-")[2]) - parseInt(b.dob.split("-")[2]));
              const mName = new Date(2000, month - 1).toLocaleDateString("en-US", { month: "long" });
              const isCurrent = month === new Date().getMonth() + 1;
              return (
                <div key={month}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                    <div style={{ fontWeight: 700, fontSize: 15, color: isCurrent ? "#f97316" : "#374151" }}>{mName}</div>
                    {isCurrent && <span style={{ fontSize: 11, background: "#fff7ed", color: "#c2410c", borderRadius: 20, padding: "1px 8px", border: "1px solid #fed7aa", fontWeight: 600 }}>Current</span>}
                    <span style={{ fontSize: 12, color: "#9ca3af" }}>{monthPeople.length} birthday{monthPeople.length !== 1 ? "s" : ""}</span>
                  </div>
                  {monthPeople.length === 0
                    ? <div style={{ fontSize: 13, color: "#d1d5db", paddingLeft: 8 }}>None</div>
                    : (
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        {monthPeople.map(p => {
                          const cfg = REL_CONFIG[p.relation] || REL_CONFIG.Other;
                          const [,,day] = p.dob.split("-");
                          return (
                            <div key={p.id} onClick={() => setViewPerson(p)}
                              style={{ background: "#fff", borderLeft: `3px solid ${cfg.color}`, borderRadius: 10, border: `1px solid ${cfg.color}22`, borderLeftWidth: 3, padding: "10px 14px", cursor: "pointer", minWidth: 140, boxShadow: "0 1px 4px rgba(0,0,0,0.04)", transition: "box-shadow 0.15s" }}
                              onMouseEnter={e => e.currentTarget.style.boxShadow = "0 4px 14px rgba(0,0,0,0.1)"}
                              onMouseLeave={e => e.currentTarget.style.boxShadow = "0 1px 4px rgba(0,0,0,0.04)"}
                            >
                              <div style={{ fontWeight: 600, fontSize: 14, color: "#111827" }}>{p.name}</div>
                              <div style={{ fontSize: 12, color: "#6b7280", margin: "3px 0" }}>{mName} {parseInt(day)}</div>
                              <Badge label={p.relation} rel={p.relation} />
                            </div>
                          );
                        })}
                      </div>
                    )
                  }
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showForm && <FormModal editId={editId} form={form} setForm={setForm} onSave={saveForm} onClose={() => setShowForm(false)} />}
      {viewPerson && <ViewModal person={viewPerson} onClose={() => setViewPerson(null)} onEdit={openEdit} />}
      {confirmDelete && <DeleteModal onConfirm={() => deletePerson(confirmDelete)} onClose={() => setConfirmDelete(null)} />}
    </div>
  );
}

// ─── Root ─────────────────────────────────────────────────────────────────────
export default function App() {
  const [user, setUser] = useState(() => getSession());

  const handleLogin = (u) => { saveSession(u); setUser(u); };
  const handleLogout = () => { clearSession(); setUser(null); };

  if (!user) return <AuthPage onLogin={handleLogin} />;
  return <Dashboard user={user} onLogout={handleLogout} />;
}