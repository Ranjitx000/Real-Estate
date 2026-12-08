import React, { lazy, Suspense } from "react";
import { Routes, Route, useLocation } from "react-router-dom";
import './App.css'
import Header from "./component/Header";
import Footer from "./component/Footer";
import PremiumLoader from "./component/PremiumLoader";

// Lazy-loaded routes to prevent bundle bloat & waterfall delays
const Home = lazy(() => import("./pages/Home"));
const PropertyListingsPage = lazy(() => import("./pages/PropertyListingsPage"));
const PropertyDetailsPage = lazy(() => import("./pages/PropertyDetailsPage"));
const AddPropertyPage = lazy(() => import("./pages/AddPropertyPage"));
const AgentDashboardPage = lazy(() => import("./pages/AgentDashboardPage"));
const AdminDashboardPage = lazy(() => import("./pages/AdminDashboardPage"));
const LoginPage = lazy(() => import("./pages/LoginPage"));
const RegisterPage = lazy(() => import("./pages/RegisterPage"));
const ForgotPasswordPage = lazy(() => import("./pages/ForgotPasswordPage"));

function App() {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');

  return (
    <>
      <PremiumLoader minDuration={1600} />
      {!isAdminRoute && <Header />}
      <main className={isAdminRoute ? "min-h-screen" : "min-h-screen"}>
        <Suspense
          fallback={
            <div className="min-h-[50vh] flex items-center justify-center py-20">
              <div className="w-8 h-8 rounded-full border-2 border-indigo-500/20 border-t-indigo-500 animate-spin" />
            </div>
          }
        >
          <Routes>
            <Route path="/"                element={<Home />} />
            <Route path="/Listing"         element={<PropertyListingsPage />} />
            <Route path="/property/:id"    element={<PropertyDetailsPage />} />
            <Route path="/add-property"    element={<AddPropertyPage />} />
            <Route path="/agent-panel"     element={<AgentDashboardPage />} />
            <Route path="/admin"           element={<AdminDashboardPage />} />
            {/* Auth pages */}
            <Route path="/login"           element={<LoginPage />} />
            <Route path="/register"        element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          </Routes>
        </Suspense>
      </main>
      {!isAdminRoute && <Footer />}
    </>
  )
}

export default App
