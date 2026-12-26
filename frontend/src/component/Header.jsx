// components/Header.jsx
import React, { useState } from 'react';
import { MapPin, ArrowRight, Menu, X, Sparkles, Sun, Moon } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { API } from '../config/api';
import AIAssistantModal from './AIAssistantModal';

const Header = () => {
  const [open, setOpen] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiProperties, setAiProperties] = useState([]);
  const { user, token, logout } = useAuth();
  const { theme, isDark, toggleTheme } = useTheme();
  const location = useLocation();

  const handleOpenAI = async () => {
    setAiModalOpen(true);
    if (aiProperties.length === 0) {
      try {
        const res = await fetch(API.properties.list);
        const json = await res.json();
        if (json.data) setAiProperties(json.data);
      } catch (err) {
        console.error("Failed to load properties for AI assistant:", err);
      }
    }
  };

  return (
    <>
      <div
        className={`antialiased transition-colors duration-300 ${
          isDark ? 'text-neutral-100 bg-neutral-950' : 'text-slate-900 bg-slate-50'
        }`}
        style={{
          fontFamily:
            'Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial',
        }}
      >
        <div
          data-us-project="XKOypOfa1PB1AP8SFWUj"
          className="fixed w-full h-full left-0 top-0 -z-10 pointer-events-none"
        ></div>

        <div className="fixed inset-0 -z-10 pointer-events-none transition-colors duration-500">
          {isDark ? (
            <div className="absolute inset-0 bg-gradient-to-b from-black via-transparent to-black"></div>
          ) : (
            <div className="absolute inset-0 bg-gradient-to-b from-slate-100 via-slate-50 to-slate-100"></div>
          )}
        </div>
      </div>

      <header className="max-w-7xl sm:px-6 mx-auto pt-6 px-4 sticky top-4 z-50">
        <div className={`flex shadow-[0_8px_30px_rgba(0,0,0,0.12)] border rounded-full pt-2 pr-4 pb-2 pl-4 backdrop-blur-md items-center justify-between transition-colors ${
          isDark 
            ? 'bg-neutral-900/80 border-white/10 text-neutral-100 shadow-[0_8px_30px_rgba(0,0,0,0.35)]' 
            : 'bg-white/95 border-slate-200 text-slate-900 shadow-slate-200/60'
        }`}>

          {/* Logo with home link */}
          <Link to="/" className="flex items-center gap-2.5 sm:gap-3 group shrink-0">
            <img src="/logo.png" alt="EstateVault Logo" width="40" height="40" className="h-9 w-9 sm:h-10 sm:w-10 rounded-full transition-transform group-hover:scale-105" />
            <span className={`hidden min-[350px]:inline-block font-geist font-semibold tracking-tight text-sm sm:text-base ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}>
              EstateVault
            </span>
          </Link>

          {/* Desktop Nav */}
          <div className="hidden lg:flex items-center gap-4 xl:gap-6">
            <nav className="flex items-center gap-4 xl:gap-6">
              <Link 
                to="/Listing" 
                className={`text-sm font-medium tracking-tight font-geist transition-colors ${
                  location.pathname === '/Listing' && !location.search
                    ? isDark ? 'text-white font-semibold' : 'text-slate-950 font-semibold'
                    : isDark ? 'text-neutral-300 hover:text-white' : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                All Properties
              </Link>

              <Link 
                to="/Listing?status=for_sale" 
                className={`text-sm font-medium tracking-tight font-geist transition-colors ${
                  location.search.includes('for_sale')
                    ? isDark ? 'text-white font-semibold' : 'text-slate-950 font-semibold'
                    : isDark ? 'text-neutral-300 hover:text-white' : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                Buy
              </Link>

              <Link 
                to="/Listing?status=for_rent" 
                className={`text-sm font-medium tracking-tight font-geist transition-colors ${
                  location.search.includes('for_rent')
                    ? isDark ? 'text-white font-semibold' : 'text-slate-950 font-semibold'
                    : isDark ? 'text-neutral-300 hover:text-white' : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                Rent
              </Link>

              <Link 
                to="/add-property" 
                className={`text-sm font-medium tracking-tight font-geist transition-colors ${
                  location.pathname === '/add-property'
                    ? isDark ? 'text-white font-semibold' : 'text-slate-950 font-semibold'
                    : isDark ? 'text-neutral-300 hover:text-white' : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                Sell Property
              </Link>

              {/* AI Smart Suggestion Button */}
              <button
                type="button"
                onClick={handleOpenAI}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium text-purple-300 bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 transition-all font-geist cursor-pointer shadow-sm shadow-purple-500/20"
                title="Find properties with AI Smart Matchmaker"
              >
                <Sparkles className="w-3.5 h-3.5 text-purple-400 stroke-[1.8]" />
                <span>AI Matchmaker</span>
              </button>

              {/* Theme Toggle Button (Dark / White Mode) */}
              <button
                type="button"
                onClick={toggleTheme}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-all font-geist cursor-pointer border shadow-sm ${
                  isDark 
                    ? 'bg-white/10 hover:bg-white/20 text-neutral-200 border-white/20' 
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                }`}
                title={isDark ? "Enable White Mode" : "Enable Dark Mode"}
                aria-label="Toggle theme mode"
              >
                {isDark ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-400 stroke-[2] animate-pulse" />
                    <span>White Mode</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-indigo-500 stroke-[2]" />
                    <span>Dark Mode</span>
                  </>
                )}
              </button>

              {(user?.role === 'agent' || user?.role === 'admin' || user?.role === 'owner') && (
                <Link 
                  to="/agent-panel" 
                  className={`text-sm tracking-tight font-geist transition-colors ${
                    location.pathname === '/agent-panel'
                      ? isDark ? 'text-indigo-400 font-bold' : 'text-indigo-600 font-bold'
                      : isDark ? 'text-neutral-300 hover:text-white font-medium' : 'text-slate-700 hover:text-indigo-600 font-semibold'
                  }`}
                >
                  Agent Panel
                </Link>
              )}

              {user?.role === 'admin' && (
                <Link 
                  to="/admin" 
                  className={`text-sm tracking-tight font-geist transition-colors ${
                    location.pathname === '/admin'
                      ? isDark ? 'text-indigo-400 font-bold' : 'text-indigo-600 font-bold'
                      : isDark ? 'text-neutral-300 hover:text-white font-medium' : 'text-slate-700 hover:text-indigo-600 font-semibold'
                  }`}
                >
                  Admin Portal
                </Link>
              )}
            </nav>

            {token ? (
              <div className={`flex items-center gap-4 border-l pl-6 ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
                <button 
                  onClick={logout}
                  className={`text-sm font-medium tracking-tight font-geist cursor-pointer ${
                    isDark ? 'text-neutral-300 hover:text-white' : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  Logout
                </button>
                <div 
                  className="w-9 h-9 rounded-full bg-gradient-to-tr from-indigo-500 to-emerald-500 flex items-center justify-center border border-white/20 shadow-sm"
                  title={`Logged in as ${user?.name || 'User'} (${user?.role})`}
                >
                  <span className="keep-white text-xs font-bold text-white uppercase">{user?.name?.charAt(0) || 'U'}</span>
                </div>
              </div>
            ) : (
              <div className={`flex items-center gap-4 border-l pl-6 ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
                <Link to="/login" className={`text-sm font-medium tracking-tight font-geist ${
                  isDark ? 'text-neutral-300 hover:text-white' : 'text-slate-600 hover:text-slate-950'
                }`}>Login</Link>
                <Link to="/register" className={`inline-flex items-center justify-center text-sm font-medium tracking-tight rounded-full px-4 py-2 transition-colors font-geist ${
                  isDark ? 'bg-white hover:bg-neutral-200 text-neutral-900' : 'bg-slate-900 hover:bg-slate-800 text-white'
                }`}>
                  Sign up
                </Link>
              </div>
            )}
          </div>

          {/* Mobile & Tablet Menu Button & Quick Actions */}
          <div className="flex items-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={toggleTheme}
              className={`p-2 rounded-full border cursor-pointer shadow-sm transition-all ${
                isDark ? 'border-white/15 bg-white/10 text-neutral-200' : 'border-slate-300 bg-slate-100 text-slate-700'
              }`}
              title={isDark ? "Enable White Mode" : "Enable Dark Mode"}
              aria-label="Toggle theme mode"
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-amber-400 stroke-[2]" />
              ) : (
                <Moon className="w-4 h-4 text-indigo-500 stroke-[2]" />
              )}
            </button>
            <button
              onClick={handleOpenAI}
              className="p-2 rounded-full text-purple-300 bg-purple-500/20 border border-purple-500/30"
              title="AI Matchmaker"
            >
              <Sparkles className="w-4 h-4" />
            </button>
            <button
              className={`p-1 ${isDark ? 'text-neutral-100' : 'text-slate-800'}`}
              onClick={() => setOpen(true)}
              aria-label="Open mobile menu"
            >
              <Menu className="w-7 h-7" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Menu Panel */}
      {open && (
        <div className={`fixed inset-0 z-[999] backdrop-blur-xl lg:hidden flex flex-col p-6 overflow-y-auto ${
          isDark ? 'bg-black/90 text-neutral-200' : 'bg-white/95 text-slate-900'
        }`}>
          <div className="flex justify-between items-center mb-8">
            <Link to="/" onClick={() => setOpen(false)} className="flex items-center gap-2">
              <img src="/logo.png" alt="Logo" className="h-9 rounded-full" />
              <span className={`font-geist font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>EstateVault</span>
            </Link>
            <button onClick={() => setOpen(false)} className={`p-2 ${isDark ? 'text-white' : 'text-slate-900'}`}>
              <X className="w-7 h-7" />
            </button>
          </div>

          <div className={`flex flex-col gap-5 font-geist text-lg ${isDark ? 'text-neutral-200' : 'text-slate-800'}`}>
            <Link to="/Listing" onClick={() => setOpen(false)} className={isDark ? "hover:text-white" : "hover:text-slate-950"}>
              All Properties
            </Link>
            <Link to="/Listing?status=for_sale" onClick={() => setOpen(false)} className={isDark ? "hover:text-white" : "hover:text-slate-950"}>
              Buy Homes
            </Link>
            <Link to="/Listing?status=for_rent" onClick={() => setOpen(false)} className={isDark ? "hover:text-white" : "hover:text-slate-950"}>
              Rent Homes
            </Link>
            <Link to="/add-property" onClick={() => setOpen(false)} className={isDark ? "hover:text-white" : "hover:text-slate-950"}>
              Sell Property
            </Link>
            
            <button
              onClick={() => {
                setOpen(false);
                handleOpenAI();
              }}
              className={`flex items-center gap-2 text-left ${isDark ? 'text-purple-400 hover:text-purple-300' : 'text-purple-700 hover:text-purple-800'}`}
            >
              <Sparkles className={`w-5 h-5 ${isDark ? 'text-purple-400' : 'text-purple-700'}`} />
              <span>AI Property Matchmaker</span>
            </button>

            {(user?.role === 'agent' || user?.role === 'admin' || user?.role === 'owner') && (
              <Link 
                to="/agent-panel" 
                onClick={() => setOpen(false)} 
                className={`font-semibold ${
                  location.pathname === '/agent-panel' 
                    ? 'text-indigo-600' 
                    : isDark ? 'text-indigo-400 hover:text-indigo-300' : 'text-slate-900 hover:text-indigo-600'
                }`}
              >
                Agent Panel
              </Link>
            )}

            {user?.role === 'admin' && (
              <Link 
                to="/admin" 
                onClick={() => setOpen(false)} 
                className={`font-semibold ${
                  location.pathname === '/admin' 
                    ? 'text-indigo-600' 
                    : isDark ? 'text-indigo-400 hover:text-indigo-300' : 'text-slate-900 hover:text-indigo-600'
                }`}
              >
                Admin Portal
              </Link>
            )}

            {/* Mobile Theme Switcher */}
            <button
              type="button"
              onClick={toggleTheme}
              className="flex items-center justify-between py-2.5 px-3 rounded-2xl border border-white/10 bg-white/5 hover:bg-white/10 text-left transition-all cursor-pointer"
            >
              <span className="flex items-center gap-2.5 text-sm font-medium">
                {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-500" />}
                <span>{isDark ? "Enable White Mode" : "Enable Dark Mode"}</span>
              </span>
              <span className="text-[11px] px-2.5 py-0.5 rounded-full font-mono uppercase bg-white/10 text-neutral-300">
                {theme}
              </span>
            </button>
            
            <div className={`w-full h-px my-3 ${isDark ? 'bg-white/10' : 'bg-slate-200'}`} />

            {token ? (
              <div className="flex flex-col gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-indigo-500 to-emerald-500 flex items-center justify-center border border-white/20">
                    <span className="keep-white text-sm font-bold text-white uppercase">{user?.name?.charAt(0) || 'U'}</span>
                  </div>
                  <div>
                    <p className={`font-medium text-sm ${isDark ? 'text-neutral-100' : 'text-slate-900'}`}>{user?.name || 'User'}</p>
                    <p className={`text-xs capitalize ${isDark ? 'text-neutral-400' : 'text-slate-500'}`}>{user?.role || 'Member'}</p>
                  </div>
                </div>
                <button 
                  onClick={() => { logout(); setOpen(false); }}
                  className={`text-left text-base font-medium pt-2 ${isDark ? 'text-rose-400 hover:text-rose-300' : 'text-rose-600 hover:text-rose-700'}`}
                >
                  Logout
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <Link to="/login" onClick={() => setOpen(false)} className={`text-base font-medium ${isDark ? 'hover:text-white' : 'text-slate-800 hover:text-slate-950'}`}>
                  Login
                </Link>
                <Link 
                  to="/register" 
                  onClick={() => setOpen(false)} 
                  className={`w-full text-center text-sm font-medium rounded-full py-3 mt-1 ${isDark ? 'text-neutral-900 bg-white hover:bg-neutral-200' : 'text-white bg-slate-900 hover:bg-slate-800 keep-white'}`}
                >
                  Sign up
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {/* AI Property Matchmaker Modal */}
      <AIAssistantModal
        isOpen={aiModalOpen}
        onClose={() => setAiModalOpen(false)}
        properties={aiProperties}
      />
    </>
  );
};

export default Header;
