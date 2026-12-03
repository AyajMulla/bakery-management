import { createContext, useContext, useEffect, useState } from "react";
import api from "../api/api";

const AuthContext = createContext();

function readStoredUser() {
  try {
    const raw = localStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export const AuthProvider = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState(
    !!localStorage.getItem("token")
  );
  const [user, setUser] = useState(readStoredUser);

  useEffect(() => {
    const handleUnauthorized = () => {
      setIsAuthenticated(false);
      setUser(null);
    };

    window.addEventListener("auth:unauthorized", handleUnauthorized);
    return () => {
      window.removeEventListener("auth:unauthorized", handleUnauthorized);
    };
  }, []);

  // 🔐 LOGIN
  const login = async (mobile, password) => {
    try {
      const res = await api.post("/auth/login", {
        mobile,
        password
      });

      localStorage.setItem("token", res.data.token);
      if (res.data.user) {
        localStorage.setItem("user", JSON.stringify(res.data.user));
        setUser(res.data.user);
      }
      setIsAuthenticated(true);
      return { success: true };
    } catch (err) {
      return {
        success: false,
        message: err.response?.data?.msg || "Login failed"
      };
    }
  };

// 📩 SEND OTP (EMAIL)
const sendOTP = async (email) => {
  if (!email) {
    throw new Error("Email required");
  }

  const res = await api.post("/otp/send", {
    email: email.trim()
  });

  return res.data;
};

// 🔁 VERIFY OTP + RESET PASSWORD
const verifyOTPAndResetPassword = async ({
  email,
  otp,
  newPassword
}) => {
  const res = await api.post("/otp/verify", {
    email: email.trim(),
    otp,
    newPassword
  });

  return res.data;
};
  // 🚪 LOGOUT
  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
    setIsAuthenticated(false);
  };

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        user,
        login,
        logout,
        sendOTP,
        verifyOTPAndResetPassword
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);