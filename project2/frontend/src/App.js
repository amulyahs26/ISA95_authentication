import React, { useState, useEffect } from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  NavLink,
  Navigate,
} from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import ERP from "./pages/ERP";
import MES from "./pages/MES";
import Shopfloor from "./pages/Shopfloor";
import Login from "./pages/Login";
import MESReports from "./pages/MESReports";
import "./styles/App.css";

function App() {
  const [user, setUser] = useState(null); // { userId, role }

  // Persist login across refresh OR handle Google OAuth redirect
  useEffect(() => {
    const initUser = () => {
      // 1️⃣ Check URL for Google OAuth ?user=
      const params = new URLSearchParams(window.location.search);
      const userParam = params.get("user");
      if (userParam) {
        try {
          const userInfo = JSON.parse(decodeURIComponent(userParam));
          setUser(userInfo);
          localStorage.setItem("user", JSON.stringify(userInfo));

          // Clean URL (remove query param without reloading)
          window.history.replaceState({}, document.title, "/dashboard");
          return;
        } catch (err) {
          console.error("Error parsing user data from URL", err);
        }
      }

      // 2️⃣ Fallback: restore from localStorage
      const savedUser = localStorage.getItem("user");
      if (savedUser) setUser(JSON.parse(savedUser));
    };

    initUser();
  }, []);

  const handleLogin = (userInfo) => {
    const prefixMap = {
      erp: "ERP",
      mes: "MES",
      shopfloor: "SHF",
      developer: "DEV",
    };
    const expectedPrefix = prefixMap[userInfo.role];
    if (!userInfo.userId.toUpperCase().startsWith(expectedPrefix)) {
      return alert(
        `User ID must start with ${expectedPrefix} for selected role`
      );
    }

    setUser(userInfo);
    localStorage.setItem("user", JSON.stringify(userInfo));
  };

  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem("user");
    // Optional: redirect to login page
    window.location.href = "/";
  };

  const ProtectedRoute = ({ roles, children }) => {
    if (!user) return <Navigate to="/" replace />; // Not logged in
    if (!roles.includes(user.role) && user.role !== "developer")
      return <Navigate to="/" replace />; // Not authorized
    return children;
  };

  return (
    <Router>
      {/* Navbar */}
      {user && (
        <header>
          <nav className="navbar">
            <div className="nav-logo">
              MES-ERP
              {user && (
                <span
                  style={{
                    marginLeft: "15px",
                    fontSize: "0.9rem",
                    color: "#fcfbfbff",
                  }}
                >
                  ({user.userId} | {user.role})
                </span>
              )}
            </div>

            <div className="nav-links">
              {/* Dashboard */}
              {(user.role === "erp" || user.role === "mes" || user.role === "developer") && (
                <NavLink to="/dashboard" className="nav-link" end>
                  Dashboard
                </NavLink>
              )}

              {/* ERP */}
              {(user.role === "erp" || user.role === "developer") && (
                <NavLink to="/erp" className="nav-link">
                  ERP
                </NavLink>
              )}

              {/* MES */}
              {(user.role === "mes" || user.role === "developer") && (
                <NavLink to="/mes" className="nav-link">
                  MES
                </NavLink>
              )}

              {/* MES Reports */}
              {(user.role === "mes" || user.role === "developer") && (
                <NavLink to="/mes-reports" className="nav-link">
                  MES Reports
                </NavLink>
              )}

              {/* Shopfloor */}
              {(user.role === "mes" || user.role === "shopfloor" || user.role === "developer") && (
                <NavLink to="/shopfloor" className="nav-link">
                  Shopfloor
                </NavLink>
              )}

              <button className="logout-btn" onClick={handleLogout}>
                Logout
              </button>
            </div>
          </nav>
        </header>
      )}

      {/* Main Content */}
      <main>
        {!user && <Login onLogin={handleLogin} />}
        {user && (
          <Routes>
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute roles={["erp", "mes", "developer", "user"]}>
                  <Dashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/erp"
              element={
                <ProtectedRoute roles={["erp"]}>
                  <ERP />
                </ProtectedRoute>
              }
            />
            <Route
              path="/mes"
              element={
                <ProtectedRoute roles={["mes"]}>
                  <MES />
                </ProtectedRoute>
              }
            />
            <Route
              path="/mes-reports"
              element={
                <ProtectedRoute roles={["mes", "developer"]}>
                  <MESReports />
                </ProtectedRoute>
              }
            />
            <Route
              path="/shopfloor"
              element={
                <ProtectedRoute roles={["mes", "shopfloor"]}>
                  <Shopfloor />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        )}
      </main>
    </Router>
  );
}

export default App;
