import React, { createContext, useState, useEffect, useContext } from 'react';
import { API } from '../config/api.js';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(localStorage.getItem('token') || null);
  const [user, setUser] = useState(JSON.parse(localStorage.getItem('user')) || null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // If we have a token but no user, we could potentially decode the token 
    // or fetch user profile from the backend. For now, we'll just set token.
    if (token) {
      localStorage.setItem('token', token);
      if (user) localStorage.setItem('user', JSON.stringify(user));
    } else {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      setUser(null);
    }
    setLoading(false);
  }, [token]);

  const login = async (email, password) => {
    const response = await fetch(API.auth.login, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    const data = await response.json();
    if (!response.ok) {
      const error = new Error(data.message || 'Login failed');
      error.data = data;
      throw error;
    }

    setToken(data.token);
    if (data.user) setUser(data.user);

    return data;
  };

  const register = async (userData) => {
    const response = await fetch(API.auth.register, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(userData),
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Registration failed');
    
    return data;
  };

  const verifyOtp = async (email, otp) => {
    const response = await fetch(API.auth.verifyOtp, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.toLowerCase().trim(), otp: String(otp).trim() }),
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Verification failed');

    if (data.token) {
      setToken(data.token);
      if (data.user) setUser(data.user);
    }

    return data;
  };

  const resendVerificationOtp = async (email) => {
    const response = await fetch(API.auth.resendVerificationOtp, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.toLowerCase().trim() }),
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Failed to resend OTP');

    return data;
  };

  const forgotPassword = async (emailOrPhone) => {
    const payload = typeof emailOrPhone === 'object'
      ? emailOrPhone
      : String(emailOrPhone).includes('@')
        ? { email: emailOrPhone }
        : { phone: emailOrPhone };

    const response = await fetch(API.auth.forgotPassword, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Failed to send OTP');
    
    return data;
  };

  const resetPassword = async (emailOrPhone, otp, newPassword) => {
    const payload = typeof emailOrPhone === 'object'
      ? { ...emailOrPhone, otp, newPassword }
      : String(emailOrPhone).includes('@')
        ? { email: emailOrPhone, otp, newPassword }
        : { phone: emailOrPhone, otp, newPassword };

    const response = await fetch(API.auth.resetPassword, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Failed to reset password');
    
    return data;
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('token');
  };

  return (
    <AuthContext.Provider value={{ user, token, login, logout, register, verifyOtp, resendVerificationOtp, forgotPassword, resetPassword, loading }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};
