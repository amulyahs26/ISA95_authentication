import React, { useState } from "react";
import "./styles/Login.css";

const GoogleIcon = () => (
  <svg width="22" height="22" viewBox="0 0 48 48" style={{ marginRight: 10, verticalAlign: 'middle' }}>
    <g>
      <path fill="#4285F4" d="M24 9.5c3.54 0 6.07 1.53 7.47 2.81l5.52-5.36C33.64 3.7 29.3 1.5 24 1.5 14.98 1.5 7.13 7.6 4.13 15.09l6.91 5.37C12.7 15.01 17.01 9.5 24 9.5z"/>
      <path fill="#34A853" d="M46.1 24.55c0-1.64-.15-3.21-.42-4.73H24v9.01h12.42c-.54 2.9-2.18 5.36-4.65 7.02l7.18 5.59C43.87 37.4 46.1 31.47 46.1 24.55z"/>
      <path fill="#FBBC05" d="M10.96 28.46A14.5 14.5 0 0 1 9.5 24c0-1.56.27-3.07.76-4.46l-6.91-5.37A23.97 23.97 0 0 0 1.5 24c0 3.81.92 7.41 2.55 10.63l6.91-5.37z"/>
      <path fill="#EA4335" d="M24 46.5c6.48 0 11.92-2.14 15.89-5.82l-7.18-5.59c-2 1.41-4.56 2.26-8.71 2.26-6.99 0-11.3-5.51-12.96-10.04l-6.91 5.37C7.13 40.4 14.98 46.5 24 46.5z"/>
      <path fill="none" d="M1.5 1.5h45v45h-45z"/>
    </g>
  </svg>
);

function Login({ onLogin }) {
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState("erp");
  const [error, setError] = useState("");
  const [isRegister, setIsRegister] = useState(false);
  const [passwordStrength, setPasswordStrength] = useState({ label: "", color: "" });
  const [passwordChecklist, setPasswordChecklist] = useState({
    length: false,
    uppercase: false,
    lowercase: false,
    number: false,
    special: false,
  });
  const [typingStarted, setTypingStarted] = useState(false); // Track if typing has started

  const getPasswordStrength = (pwd) => {
    const checklist = {
      length: pwd.length >= 8,
      uppercase: /[A-Z]/.test(pwd),
      lowercase: /[a-z]/.test(pwd),
      number: /\d/.test(pwd),
      special: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(pwd),
    };
    const strength = Object.values(checklist).filter(Boolean).length;
    let label = "", color = "";
    if (strength <= 2) { label = "Weak"; color = "red"; }
    else if (strength <= 4) { label = "Medium"; color = "orange"; }
    else { label = "Strong"; color = "green"; }

    return { label, color, checklist };
  };

  const handlePasswordChange = (value) => {
    setPassword(value);
    if (value.length > 0) setTypingStarted(true); // Start showing strength/checklist
    if (isRegister && value.length > 0) {
      const { label, color, checklist } = getPasswordStrength(value);
      setPasswordStrength({ label, color });
      setPasswordChecklist(checklist);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!userId || !password) return setError("Enter both ID and password");

    if (isRegister) {
      const prefixMap = { erp:"ERP", mes:"MES", shopfloor:"SHF", developer:"DEV" };
      const expectedPrefix = prefixMap[role];
      if (!userId.toUpperCase().startsWith(expectedPrefix))
        return setError(`User ID must start with ${expectedPrefix}`);

      const { length, uppercase, lowercase, number, special } = passwordChecklist;
      if (!length || !uppercase || !lowercase || !number || !special)
        return setError("Password does not meet requirements");

      if (password !== confirmPassword) return setError("Passwords do not match!");
    }

    try {
      const url = isRegister ? "http://localhost:4100/register" : "http://localhost:4100/login";
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ userId, password, ...(isRegister && { role }) }),
      });
      const data = await res.json();
      if (!data.success) return setError(data.message || "Failed");

      if (!isRegister) {
        onLogin({ userId: data.userId, role: data.role });
      } else {
        alert("Registration successful! Please login.");
        setIsRegister(false);
        setPassword(""); setConfirmPassword("");
        setPasswordStrength({ label:"", color:"" });
        setPasswordChecklist({ length:false, uppercase:false, lowercase:false, number:false, special:false });
        setTypingStarted(false);
      }
    } catch (err) {
      console.error(err);
      setError("Server error. Try again.");
    }
  };

  return (
    <div className="login-overlay">
      <div className="login-popup">
        <h2>{isRegister ? "Register" : "Login"}</h2>
        {error && <p className="login-error">{error}</p>}

        <form onSubmit={handleSubmit}>
          <input
            type="text"
            placeholder="Enter your ID"
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
          />
          <input
            type="password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => handlePasswordChange(e.target.value)}
          />

          {/* Registration fields always visible */}
          {isRegister && (
            <>
              <input
                type="password"
                placeholder="Confirm password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />

              {/* Password strength only visible while typing */}
              {typingStarted && (
                <>
                  <p style={{ color: passwordStrength.color }}>
                    Password Strength: {passwordStrength.label}
                  </p>
                  <ul className="password-checklist">
                    <li style={{ color: passwordChecklist.length ? "green" : "red" }}>
                      Minimum 8 characters
                    </li>
                    <li style={{ color: passwordChecklist.uppercase ? "green" : "red" }}>
                      At least 1 uppercase
                    </li>
                    <li style={{ color: passwordChecklist.lowercase ? "green" : "red" }}>
                      At least 1 lowercase
                    </li>
                    <li style={{ color: passwordChecklist.number ? "green" : "red" }}>
                      At least 1 number
                    </li>
                    <li style={{ color: passwordChecklist.special ? "green" : "red" }}>
                      At least 1 special char
                    </li>
                  </ul>
                </>
              )}

              <select value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="erp">ERP Manager</option>
                <option value="mes">MES Manager</option>
                <option value="shopfloor">Shopfloor Manager</option>
                <option value="developer">Developer</option>
              </select>
            </>
          )}

          <button type="submit">{isRegister ? "Register" : "Login"}</button>
        </form>

        {!isRegister && (
          <div style={{ marginTop: 15, textAlign: "center" }}>
            <a
              href="http://localhost:4100/auth/google"
              className="google-login-btn"
            >
              <GoogleIcon />
            <span style={{ verticalAlign: 'middle', fontWeight: 600, fontSize: 16 }}>Sign in with Google</span>
          </a>
          </div>
        )}

        <p className="toggle-link" onClick={() => setIsRegister(!isRegister)}>
          {isRegister ? "Already have an account? Login" : "New user? Register here"}
        </p>
      </div>
    </div>
  );
}

export default Login;
