import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useNavigate, Link } from 'react-router-dom';
import { API } from '../config/api';
import {
  Building2,
  MessageSquare,
  Calendar,
  Plus,
  Edit2,
  Trash2,
  ExternalLink,
  MapPin,
  Search,
  Phone,
  Mail,
  RotateCw,
  X,
  Check
} from 'lucide-react';

const sanitizeTel = (phone = '') => String(phone).replace(/[^0-9+\-\s()]/g, '');
const sanitizeMailto = (email = '') => String(email).replace(/[?#&\s]/g, '');

const AgentDashboardPage = () => {
  const { user, token } = useAuth();
  const { isDark } = useTheme();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'properties' | 'inquiries' | 'visits'
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [stats, setStats] = useState({
    totalProperties: 0,
    activeApproved: 0,
    pendingApproval: 0,
    soldOrRented: 0,
    totalInquiries: 0,
    newInquiries: 0,
    totalVisits: 0,
    pendingVisits: 0,
  });

  const [properties, setProperties] = useState([]);
  const [inquiries, setInquiries] = useState([]);
  const [visits, setVisits] = useState([]);

  // Search & Filter states
  const [propertySearch, setPropertySearch] = useState('');
  const [propertyStatusFilter, setPropertyStatusFilter] = useState('all');
  const [inquirySearch, setInquirySearch] = useState('');
  const [inquiryStatusFilter, setInquiryStatusFilter] = useState('all');

  // Edit property modal
  const [editingProperty, setEditingProperty] = useState(null);
  const [editFormData, setEditFormData] = useState({});
  const [savingEdit, setSavingEdit] = useState(false);

  // Status updating indicator
  const [updatingInquiryId, setUpdatingInquiryId] = useState(null);
  const [updatingVisitId, setUpdatingVisitId] = useState(null);

  const fetchDashboardData = async () => {
    if (!token) return;
    try {
      setRefreshing(true);
      const res = await fetch(API.agent.dashboard, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      });

      if (!res.ok) throw new Error('Failed to load dashboard data');

      const data = await res.json();
      if (data.success) {
        setStats(data.stats || {});
        setProperties(data.properties || []);
        setInquiries(data.inquiries || []);
        setVisits(data.visits || []);
      }
    } catch (err) {
      console.error('Agent dashboard error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (!token) {
      navigate('/login');
      return;
    }
    fetchDashboardData();
  }, [token]);

  const openEditModal = (prop) => {
    setEditingProperty(prop);
    setEditFormData({
      title: prop.title || '',
      price: prop.price || '',
      propertyType: prop.propertyType || 'house',
      status: prop.status || 'for_sale',
      bedrooms: prop.bedrooms ?? '',
      bathrooms: prop.bathrooms ?? '',
      areaSqft: prop.areaSqft ?? '',
      description: prop.description || '',
      city: prop.location?.city || '',
      street: prop.location?.street || '',
      state: prop.location?.state || '',
      zip: prop.location?.zip || '',
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingProperty?._id) return;

    try {
      setSavingEdit(true);
      const updatePayload = {
        title: editFormData.title,
        price: Number(editFormData.price),
        propertyType: editFormData.propertyType,
        status: editFormData.status,
        bedrooms: Number(editFormData.bedrooms),
        bathrooms: Number(editFormData.bathrooms),
        areaSqft: Number(editFormData.areaSqft),
        description: editFormData.description,
        location: {
          ...editingProperty.location,
          city: editFormData.city,
          street: editFormData.street,
          state: editFormData.state,
          zip: editFormData.zip,
        },
      };

      const res = await fetch(API.properties.update(editingProperty._id), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(updatePayload),
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.msg || 'Update failed');
      }

      const updated = await res.json();
      setProperties((prev) =>
        prev.map((p) => (p._id === editingProperty._id ? { ...p, ...updated } : p))
      );
      setEditingProperty(null);
      fetchDashboardData();
    } catch (err) {
      alert(`Error updating property: ${err.message}`);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteProperty = async (propId, title) => {
    if (!window.confirm(`Delete "${title}"? This action cannot be reversed.`)) return;

    try {
      const res = await fetch(API.properties.delete(propId), {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) throw new Error('Failed to delete property');

      setProperties((prev) => prev.filter((p) => p._id !== propId));
      fetchDashboardData();
    } catch (err) {
      alert(`Delete failed: ${err.message}`);
    }
  };

  const handleInquiryStatusChange = async (inquiryId, newStatus) => {
    try {
      setUpdatingInquiryId(inquiryId);
      const res = await fetch(API.agent.updateInquiry(inquiryId), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: newStatus }),
      });

      if (!res.ok) throw new Error('Failed to update inquiry');

      setInquiries((prev) =>
        prev.map((inq) => (inq._id === inquiryId ? { ...inq, status: newStatus } : inq))
      );
      fetchDashboardData();
    } catch (err) {
      alert(err.message);
    } finally {
      setUpdatingInquiryId(null);
    }
  };

  const handleVisitStatusChange = async (visitId, newStatus) => {
    try {
      setUpdatingVisitId(visitId);
      const res = await fetch(API.agent.updateVisit(visitId), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: newStatus }),
      });

      if (!res.ok) throw new Error('Failed to update visit');

      setVisits((prev) =>
        prev.map((v) => (v._id === visitId ? { ...v, status: newStatus } : v))
      );
      fetchDashboardData();
    } catch (err) {
      alert(err.message);
    } finally {
      setUpdatingVisitId(null);
    }
  };

  const filteredProperties = useMemo(() => {
    return properties.filter((p) => {
      const q = propertySearch.toLowerCase();
      const matchSearch =
        p.title?.toLowerCase().includes(q) ||
        p.location?.city?.toLowerCase().includes(q) ||
        p.propertyType?.toLowerCase().includes(q);

      if (propertyStatusFilter === 'all') return matchSearch;
      if (propertyStatusFilter === 'approved') return matchSearch && p.approvalStatus === 'approved';
      if (propertyStatusFilter === 'pending') return matchSearch && p.approvalStatus === 'pending';
      if (propertyStatusFilter === 'sold') return matchSearch && (p.status === 'sold' || p.approvalStatus === 'sold');
      return matchSearch;
    });
  }, [properties, propertySearch, propertyStatusFilter]);

  const filteredInquiries = useMemo(() => {
    return inquiries.filter((inq) => {
      const q = inquirySearch.toLowerCase();
      const matchSearch =
        inq.customerName?.toLowerCase().includes(q) ||
        inq.customerEmail?.toLowerCase().includes(q) ||
        inq.customerPhone?.toLowerCase().includes(q) ||
        inq.property?.title?.toLowerCase().includes(q) ||
        inq.message?.toLowerCase().includes(q);

      if (inquiryStatusFilter === 'all') return matchSearch;
      return matchSearch && inq.status === inquiryStatusFilter;
    });
  }, [inquiries, inquirySearch, inquiryStatusFilter]);

  // Neutral solid classes
  const pageBg = isDark ? 'bg-zinc-950 text-zinc-100' : 'bg-zinc-50 text-zinc-900';
  const cardBg = isDark ? 'bg-zinc-900 border-zinc-800 text-zinc-100' : 'bg-white border-zinc-200 text-zinc-900 shadow-sm';
  const subText = isDark ? 'text-zinc-400' : 'text-zinc-600';
  const inputBg = isDark ? 'bg-zinc-950 border-zinc-800 text-zinc-100 focus:border-zinc-500' : 'bg-white border-zinc-300 text-zinc-900 focus:border-zinc-900';

  if (loading) {
    return (
      <div className={`min-h-[70vh] flex items-center justify-center ${pageBg}`}>
        <div className="flex items-center gap-2 text-sm">
          <RotateCw className="w-4 h-4 animate-spin text-zinc-500" />
          <span className={subText}>Loading panel...</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen py-8 px-4 sm:px-6 lg:px-8 font-sans ${pageBg}`}>
      <div className="max-w-7xl mx-auto space-y-6">

        {/* ── TOP HEADER (Solid & Minimal) ──────────────────────────────────── */}
        <div className={`p-4 sm:p-6 rounded-xl border ${cardBg} flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className={`text-xs font-mono uppercase tracking-wider px-2.5 py-1 rounded-md border font-semibold ${
                isDark 
                  ? 'bg-zinc-800 border-zinc-700 text-zinc-200' 
                  : 'bg-zinc-100 border-zinc-300 text-zinc-900 shadow-sm'
              }`}>
                Agent Panel
              </span>
              <span className={`text-xs font-medium break-all ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>{user?.email}</span>
            </div>
            <h1 className={`text-xl sm:text-2xl font-bold tracking-tight ${isDark ? 'text-zinc-100' : 'text-zinc-950'}`}>
              Agent Panel — {user?.name || 'Workspace'}
            </h1>
            <p className={`text-sm ${isDark ? 'text-zinc-400' : 'text-zinc-600'} mt-0.5`}>
              Manage your properties, review customer leads, and track viewings.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              onClick={fetchDashboardData}
              disabled={refreshing}
              title="Refresh data"
              className={`p-2 rounded-lg border text-sm font-medium transition-colors ${
                isDark ? 'border-zinc-800 bg-zinc-800/60 hover:bg-zinc-800 text-zinc-300' : 'border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700'
              }`}
            >
              <RotateCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>

            <Link
              to="/add-property"
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors shadow-sm keep-white ${
                isDark ? 'bg-zinc-100 text-zinc-950 hover:bg-white' : 'bg-zinc-900 text-white hover:bg-zinc-800'
              }`}
              style={{ color: isDark ? '#09090b' : '#ffffff' }}
            >
              <Plus className="w-4 h-4 shrink-0" style={{ color: isDark ? '#09090b' : '#ffffff' }} />
              <span style={{ color: isDark ? '#09090b' : '#ffffff' }}>Add Property</span>
            </Link>
          </div>
        </div>

        {/* ── 4 SOLID STAT METRIC CARDS ─────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className={`p-4 rounded-xl border ${cardBg}`}>
            <p className={`text-xs font-semibold ${subText}`}>Total Properties</p>
            <div className="mt-2 flex items-baseline gap-2">
              <span className={`text-2xl font-bold tracking-tight ${isDark ? 'text-zinc-100' : 'text-zinc-950'}`}>{stats.totalProperties}</span>
              <span className={`text-xs ${subText}`}>listings</span>
            </div>
          </div>

          <div className={`p-4 rounded-xl border ${cardBg}`}>
            <p className={`text-xs font-semibold ${subText}`}>Active / Approved</p>
            <div className="mt-2 flex items-baseline gap-2">
              <span className={`text-2xl font-bold tracking-tight ${isDark ? 'text-zinc-100' : 'text-zinc-950'}`}>{stats.activeApproved}</span>
              <span className={`text-xs ${subText}`}>({stats.pendingApproval} pending)</span>
            </div>
          </div>

          <div className={`p-4 rounded-xl border ${cardBg}`}>
            <p className={`text-xs font-semibold ${subText}`}>Inquiries / Leads</p>
            <div className="mt-2 flex items-baseline gap-2">
              <span className={`text-2xl font-bold tracking-tight ${isDark ? 'text-zinc-100' : 'text-zinc-950'}`}>{stats.totalInquiries}</span>
              {stats.newInquiries > 0 && (
                <span className={`text-xs font-semibold px-1.5 py-0.5 rounded border ${isDark ? 'bg-zinc-800 border-zinc-700 text-zinc-200' : 'bg-zinc-100 border-zinc-300 text-zinc-900'}`}>
                  {stats.newInquiries} new
                </span>
              )}
            </div>
          </div>

          <div className={`p-4 rounded-xl border ${cardBg}`}>
            <p className={`text-xs font-semibold ${subText}`}>Scheduled Visits</p>
            <div className="mt-2 flex items-baseline gap-2">
              <span className={`text-2xl font-bold tracking-tight ${isDark ? 'text-zinc-100' : 'text-zinc-950'}`}>{stats.totalVisits}</span>
              <span className={`text-xs ${subText}`}>({stats.pendingVisits} pending)</span>
            </div>
          </div>
        </div>

        {/* ── SOLID MINIMAL TAB NAVIGATION ──────────────────────────────────── */}
        <div className={`border-b ${isDark ? 'border-zinc-800' : 'border-zinc-200'} flex gap-6 overflow-x-auto`}>
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'properties', label: `My Properties (${properties.length})` },
            { id: 'inquiries', label: `Inquiries (${inquiries.length})` },
            { id: 'visits', label: `Visits (${visits.length})` },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`pb-3 text-sm font-medium transition-colors relative whitespace-nowrap cursor-pointer ${
                  isActive
                    ? isDark ? 'text-white' : 'text-zinc-950'
                    : isDark ? 'text-zinc-400 hover:text-zinc-200' : 'text-zinc-500 hover:text-zinc-900'
                }`}
              >
                {tab.label}
                {isActive && (
                  <span className={`absolute bottom-0 left-0 right-0 h-0.5 ${isDark ? 'bg-white' : 'bg-zinc-900'}`} />
                )}
              </button>
            );
          })}
        </div>

        {/* ── TAB 1: OVERVIEW ───────────────────────────────────────────────── */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Cols: Recent Leads */}
            <div className={`lg:col-span-2 p-5 rounded-xl border ${cardBg} space-y-4`}>
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold tracking-tight">Recent Inquiries</h2>
                <button
                  onClick={() => setActiveTab('inquiries')}
                  className={`text-xs font-medium hover:underline ${subText}`}
                >
                  View all ({inquiries.length})
                </button>
              </div>

              {inquiries.length === 0 ? (
                <div className={`py-12 text-center text-sm ${subText}`}>
                  No inquiries received yet. Inquiries submitted on your properties will appear here.
                </div>
              ) : (
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {inquiries.slice(0, 5).map((inq) => (
                    <div key={inq._id} className="py-3.5 space-y-2 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium">{inq.customerName || 'Buyer'}</span>
                          <span className={`text-[11px] px-2 py-0.5 rounded border font-medium ${
                            inq.status === 'New'
                              ? isDark ? 'bg-zinc-800 border-zinc-700 text-zinc-200' : 'bg-zinc-100 border-zinc-300 text-zinc-800'
                              : isDark ? 'bg-zinc-900 border-zinc-800 text-zinc-400' : 'bg-zinc-50 border-zinc-200 text-zinc-600'
                          }`}>
                            {inq.status}
                          </span>
                        </div>
                        <span className={`text-xs ${subText}`}>
                          {new Date(inq.createdAt).toLocaleDateString()}
                        </span>
                      </div>

                      <p className={`text-xs ${subText} line-clamp-1`}>
                        Property: <span className={isDark ? 'text-zinc-200' : 'text-zinc-800'}>{inq.property?.title || 'Unknown'}</span>
                      </p>

                      <p className={`text-xs p-2.5 rounded border ${isDark ? 'bg-zinc-950 border-zinc-800 text-zinc-300' : 'bg-zinc-50 border-zinc-200 text-zinc-700'}`}>
                        "{inq.message}"
                      </p>

                      <div className="flex items-center gap-4 text-xs pt-1">
                        {inq.customerPhone && (
                          <a href={`tel:${sanitizeTel(inq.customerPhone)}`} className={`flex items-center gap-1 hover:underline ${subText}`}>
                            <Phone className="w-3.5 h-3.5" />
                            <span>{inq.customerPhone}</span>
                          </a>
                        )}
                        {inq.customerEmail && (
                          <a href={`mailto:${sanitizeMailto(inq.customerEmail)}`} className={`flex items-center gap-1 hover:underline ${subText}`}>
                            <Mail className="w-3.5 h-3.5" />
                            <span>{inq.customerEmail}</span>
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Right 1 Col: Quick Details */}
            <div className="space-y-4">
              <div className={`p-5 rounded-xl border ${cardBg} space-y-3`}>
                <h3 className="text-sm font-semibold tracking-tight">Agent Account</h3>
                <div className="space-y-1 text-xs">
                  <p className={subText}>Name: <span className={isDark ? 'text-zinc-200' : 'text-zinc-800'}>{user?.name}</span></p>
                  <p className={subText}>Email: <span className={isDark ? 'text-zinc-200' : 'text-zinc-800'}>{user?.email}</span></p>
                  <p className={subText}>Role: <span className="uppercase font-mono">{user?.role}</span></p>
                  {user?.phone && <p className={subText}>Phone: <span className={isDark ? 'text-zinc-200' : 'text-zinc-800'}>{user.phone}</span></p>}
                </div>
              </div>

              <div className={`p-5 rounded-xl border ${cardBg} space-y-2`}>
                <h3 className="text-sm font-semibold tracking-tight">Managing Your Listings</h3>
                <p className={`text-xs ${subText} leading-relaxed`}>
                  You can edit your properties at any time. When you change status to "Sold", the listing remains in your records and updates across the platform.
                </p>
                <Link
                  to="/add-property"
                  className={`inline-block text-xs font-medium pt-1 ${isDark ? 'text-zinc-300 hover:text-white' : 'text-zinc-700 hover:text-zinc-950'} underline`}
                >
                  Create new listing &rarr;
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* ── TAB 2: PROPERTIES (Clean Solid List & Table) ──────────────────── */}
        {activeTab === 'properties' && (
          <div className="space-y-4">
            {/* Search and Filter */}
            <div className={`p-3 rounded-xl border ${cardBg} flex flex-col sm:flex-row gap-3 justify-between items-center`}>
              <div className="relative w-full sm:w-80">
                <Search className={`w-4 h-4 absolute left-3 top-2.5 ${subText}`} />
                <input
                  type="text"
                  placeholder="Search your properties..."
                  value={propertySearch}
                  onChange={(e) => setPropertySearch(e.target.value)}
                  className={`w-full text-xs rounded-lg pl-9 pr-3 py-2 border focus:outline-none ${inputBg}`}
                />
              </div>

              <div className="flex items-center gap-3 w-full sm:w-auto">
                <select
                  value={propertyStatusFilter}
                  onChange={(e) => setPropertyStatusFilter(e.target.value)}
                  className={`text-xs rounded-lg px-3 py-2 border focus:outline-none cursor-pointer ${inputBg}`}
                >
                  <option value="all">All Statuses</option>
                  <option value="approved">Approved</option>
                  <option value="pending">Pending</option>
                  <option value="sold">Sold</option>
                </select>

                <Link
                  to="/add-property"
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shadow-sm keep-white ${
                    isDark ? 'bg-zinc-100 text-zinc-950 hover:bg-white' : 'bg-zinc-900 text-white hover:bg-zinc-800'
                  }`}
                  style={{ color: isDark ? '#09090b' : '#ffffff' }}
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" style={{ color: isDark ? '#09090b' : '#ffffff' }} />
                  <span style={{ color: isDark ? '#09090b' : '#ffffff' }}>New Listing</span>
                </Link>
              </div>
            </div>

            {/* Property Cards */}
            {filteredProperties.length === 0 ? (
              <div className={`p-12 text-center rounded-xl border ${cardBg} space-y-3`}>
                <Building2 className={`w-8 h-8 mx-auto ${subText}`} />
                <p className="text-sm font-medium">No properties found</p>
                <p className={`text-xs ${subText}`}>No listings match your search or filter criteria.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredProperties.map((prop) => {
                  const imageSrc =
                    prop.images?.[0]?.url ||
                    'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?auto=format&fit=crop&w=600&q=80';

                  return (
                    <div
                      key={prop._id}
                      className={`p-4 rounded-xl border ${cardBg} flex flex-col md:flex-row md:items-center justify-between gap-4`}
                    >
                      {/* Left: Thumbnail & Details */}
                      <div className="flex items-start gap-4">
                        <img
                          src={imageSrc}
                          alt={prop.title}
                          className="w-20 h-20 rounded-lg object-cover border border-zinc-200 dark:border-zinc-800 shrink-0"
                        />
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`text-xs font-mono uppercase px-2 py-0.5 rounded border ${
                              isDark ? 'border-zinc-700 bg-zinc-800 text-zinc-300' : 'border-zinc-300 bg-zinc-100 text-zinc-900 font-semibold'
                            }`}>
                              {prop.propertyType}
                            </span>
                            {(prop.status === 'sold' || prop.approvalStatus === 'sold') ? (
                              <span 
                                className="text-[11px] px-2.5 py-0.5 rounded border font-bold uppercase tracking-wider bg-red-600 text-white border-red-500 shadow-sm"
                                style={{ color: '#ffffff' }}
                              >
                                SOLD
                              </span>
                            ) : (
                              <span className={`text-[11px] px-2 py-0.5 rounded border font-semibold ${
                                prop.approvalStatus === 'approved'
                                  ? isDark ? 'border-emerald-800 bg-emerald-950/40 text-emerald-300' : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                  : prop.approvalStatus === 'pending'
                                  ? isDark ? 'border-amber-800 bg-amber-950/40 text-amber-300' : 'border-amber-300 bg-amber-50 text-amber-800'
                                  : isDark ? 'border-zinc-800 bg-zinc-900 text-zinc-400' : 'border-zinc-200 bg-zinc-50 text-zinc-700'
                              }`}>
                                {prop.approvalStatus}
                              </span>
                            )}
                            <span className={`text-[11px] font-medium ${subText}`}>
                              • {prop.status?.replace('_', ' ')}
                            </span>
                          </div>

                          <h3 className={`text-sm font-bold ${isDark ? 'text-zinc-100' : 'text-zinc-950'}`}>{prop.title}</h3>

                          <p className={`text-xs ${subText} flex items-center gap-1 font-medium`}>
                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                            {prop.location?.city ? `${prop.location.city}, ${prop.location.state || 'India'}` : 'Location not specified'}
                          </p>

                          <div className={`flex items-center gap-3 text-xs ${subText} font-medium pt-1`}>
                            <span>{prop.bedrooms || 0} Beds</span>
                            <span>•</span>
                            <span>{prop.bathrooms || 0} Baths</span>
                            <span>•</span>
                            <span>{prop.areaSqft || 0} sqft</span>
                          </div>
                        </div>
                      </div>

                      {/* Right: Price & Actions */}
                      <div className="flex md:flex-col items-center md:items-end justify-between md:justify-center gap-3 pt-2 md:pt-0 border-t md:border-t-0 border-zinc-200 dark:border-zinc-800">
                        <div className="text-left md:text-right">
                          <span className={`text-base font-bold tracking-tight ${isDark ? 'text-zinc-100' : 'text-zinc-950'}`}>
                            ₹{Number(prop.price).toLocaleString('en-IN')}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <Link
                            to={`/property/${prop.slug || prop._id}`}
                            target="_blank"
                            title="View public page"
                            className={`p-2 rounded-lg border text-xs font-medium transition-colors ${
                              isDark ? 'border-zinc-800 bg-zinc-800/40 hover:bg-zinc-800 text-zinc-300' : 'border-zinc-300 bg-white hover:bg-zinc-100 text-zinc-800'
                            }`}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Link>

                          <button
                            onClick={() => openEditModal(prop)}
                            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                              isDark ? 'border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700' : 'border-zinc-300 bg-zinc-100 text-zinc-900 hover:bg-zinc-200'
                            }`}
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>

                          <button
                            onClick={() => handleDeleteProperty(prop._id, prop.title)}
                            title="Delete listing"
                            className={`p-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                              isDark ? 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-red-400 hover:border-red-900' : 'border-zinc-300 bg-white text-zinc-600 hover:text-red-600 hover:border-red-300'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── TAB 3: INQUIRIES & LEADS ───────────────────────────────────────── */}
        {activeTab === 'inquiries' && (
          <div className="space-y-4">
            {/* Filter toolbar */}
            <div className={`p-3 rounded-xl border ${cardBg} flex flex-col sm:flex-row gap-3 justify-between items-center`}>
              <div className="relative w-full sm:w-80">
                <Search className={`w-4 h-4 absolute left-3 top-2.5 ${subText}`} />
                <input
                  type="text"
                  placeholder="Search buyer name, email, message..."
                  value={inquirySearch}
                  onChange={(e) => setInquirySearch(e.target.value)}
                  className={`w-full text-xs rounded-lg pl-9 pr-3 py-2 border focus:outline-none ${inputBg}`}
                />
              </div>

              <select
                value={inquiryStatusFilter}
                onChange={(e) => setInquiryStatusFilter(e.target.value)}
                className={`text-xs rounded-lg px-3 py-2 border focus:outline-none cursor-pointer w-full sm:w-auto ${inputBg}`}
              >
                <option value="all">All Inquiry Statuses</option>
                <option value="New">New</option>
                <option value="Contacted">Contacted</option>
                <option value="Interested">Interested</option>
                <option value="Site Visit Scheduled">Site Visit Scheduled</option>
                <option value="Closed">Closed</option>
              </select>
            </div>

            {/* Inquiries list */}
            {filteredInquiries.length === 0 ? (
              <div className={`p-12 text-center rounded-xl border ${cardBg} space-y-2`}>
                <MessageSquare className={`w-8 h-8 mx-auto ${subText}`} />
                <p className="text-sm font-medium">No inquiries found</p>
                <p className={`text-xs ${subText}`}>When buyers contact you about your properties, their requests appear here.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredInquiries.map((inq) => (
                  <div
                    key={inq._id}
                    className={`p-4 rounded-xl border ${cardBg} space-y-3`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className={`text-sm font-bold ${isDark ? 'text-zinc-100' : 'text-zinc-950'}`}>{inq.customerName || 'Buyer'}</span>
                          <span className={`text-[11px] px-2 py-0.5 rounded border font-semibold ${
                            inq.status === 'New'
                              ? isDark ? 'border-zinc-700 bg-zinc-800 text-zinc-200' : 'border-zinc-300 bg-zinc-100 text-zinc-900'
                              : isDark ? 'border-zinc-800 bg-zinc-900 text-zinc-400' : 'border-zinc-200 bg-zinc-50 text-zinc-700'
                          }`}>
                            {inq.status}
                          </span>
                        </div>
                        <p className={`text-xs ${subText} mt-0.5 font-medium`}>
                          Received: {new Date(inq.createdAt).toLocaleString()}
                        </p>
                      </div>

                      {/* Status selector */}
                      <div className="flex items-center gap-2 self-start sm:self-auto">
                        <span className={`text-xs ${subText} font-medium`}>Status:</span>
                        <select
                          disabled={updatingInquiryId === inq._id}
                          value={inq.status}
                          onChange={(e) => handleInquiryStatusChange(inq._id, e.target.value)}
                          className={`text-xs rounded-lg px-2.5 py-1.5 border focus:outline-none cursor-pointer font-medium ${inputBg}`}
                        >
                          <option value="New">New</option>
                          <option value="Contacted">Contacted</option>
                          <option value="Interested">Interested</option>
                          <option value="Site Visit Scheduled">Site Visit Scheduled</option>
                          <option value="Closed">Closed</option>
                        </select>
                      </div>
                    </div>

                    {/* Property info */}
                    {inq.property && (
                      <div className={`p-2.5 rounded-lg border text-xs flex items-center justify-between gap-3 ${isDark ? 'bg-zinc-950 border-zinc-800' : 'bg-zinc-100 border-zinc-300'}`}>
                        <div>
                          <span className={`font-semibold ${isDark ? 'text-zinc-100' : 'text-zinc-950'}`}>{inq.property.title}</span>
                          <span className={`ml-2 font-medium ${subText}`}>
                            ₹{Number(inq.property.price).toLocaleString('en-IN')}
                          </span>
                        </div>
                        <Link
                          to={`/property/${inq.property.slug || inq.property._id}`}
                          target="_blank"
                          className={`font-semibold hover:underline flex items-center gap-1 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`}
                        >
                          <span>View</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      </div>
                    )}

                    {/* Buyer Message */}
                    <div className={`p-3 rounded-lg border text-xs ${isDark ? 'bg-zinc-950/60 border-zinc-800/80 text-zinc-200' : 'bg-zinc-100 border-zinc-300 text-zinc-900 font-medium'}`}>
                      "{inq.message}"
                    </div>

                    {/* Contacts */}
                    <div className="flex items-center gap-4 text-xs pt-1">
                      {inq.customerPhone && (
                        <a
                          href={`tel:${sanitizeTel(inq.customerPhone)}`}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-semibold ${
                            isDark ? 'border-zinc-800 bg-zinc-800/40 hover:bg-zinc-800 text-zinc-200' : 'border-zinc-300 bg-white hover:bg-zinc-100 text-zinc-900'
                          }`}
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>{inq.customerPhone}</span>
                        </a>
                      )}
                      {inq.customerEmail && (
                        <a
                          href={`mailto:${sanitizeMailto(inq.customerEmail)}`}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-semibold ${
                            isDark ? 'border-zinc-800 bg-zinc-800/40 hover:bg-zinc-800 text-zinc-200' : 'border-zinc-300 bg-white hover:bg-zinc-100 text-zinc-900'
                          }`}
                        >
                          <Mail className="w-3.5 h-3.5" />
                          <span>{inq.customerEmail}</span>
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── TAB 4: VISITS ─────────────────────────────────────────────────── */}
        {activeTab === 'visits' && (
          <div className="space-y-4">
            {visits.length === 0 ? (
              <div className={`p-12 text-center rounded-xl border ${cardBg} space-y-2`}>
                <Calendar className={`w-8 h-8 mx-auto ${subText}`} />
                <p className="text-sm font-medium">No scheduled visits</p>
                <p className={`text-xs ${subText}`}>Tour requests scheduled by clients will be displayed here.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {visits.map((v) => (
                  <div key={v._id} className={`p-4 rounded-xl border ${cardBg} space-y-3`}>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium">
                        {new Date(v.visitDate).toLocaleDateString()} at{' '}
                        {new Date(v.visitDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      <select
                        disabled={updatingVisitId === v._id}
                        value={v.status}
                        onChange={(e) => handleVisitStatusChange(v._id, e.target.value)}
                        className={`text-xs rounded-lg px-2 py-1 border focus:outline-none cursor-pointer ${inputBg}`}
                      >
                        <option value="Pending">Pending</option>
                        <option value="Approved">Approved</option>
                        <option value="Completed">Completed</option>
                        <option value="Cancelled">Cancelled</option>
                      </select>
                    </div>

                    <div>
                      <p className="text-sm font-semibold">{v.customerName || 'Client'}</p>
                      <p className={`text-xs ${subText}`}>Property: {v.property?.title || 'Listing'}</p>
                      {v.notes && <p className={`text-xs mt-1 italic ${subText}`}>"{v.notes}"</p>}
                    </div>

                    <div className="flex items-center gap-3 text-xs pt-1">
                      {v.customerPhone && (
                        <a href={`tel:${sanitizeTel(v.customerPhone)}`} className={`flex items-center gap-1 hover:underline ${subText}`}>
                          <Phone className="w-3.5 h-3.5" />
                          <span>{v.customerPhone}</span>
                        </a>
                      )}
                      {v.customerEmail && (
                        <a href={`mailto:${sanitizeMailto(v.customerEmail)}`} className={`flex items-center gap-1 hover:underline ${subText}`}>
                          <Mail className="w-3.5 h-3.5" />
                          <span>{v.customerEmail}</span>
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      </div>

      {/* ── EDIT PROPERTY MODAL (Solid & Functional) ────────────────────────── */}
      {editingProperty && (
        <div className={`fixed inset-0 z-50 flex items-center justify-center p-4 ${isDark ? 'bg-black/70' : 'bg-slate-900/50 backdrop-blur-xs'}`}>
          <div className={`relative w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border p-6 space-y-5 shadow-xl ${cardBg}`}>
            <div className={`flex items-center justify-between border-b pb-3 ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
              <div>
                <h3 className="text-base font-semibold">Edit Property</h3>
                <p className={`text-xs ${subText}`}>Update listing information and sale status</p>
              </div>
              <button
                onClick={() => setEditingProperty(null)}
                className={`p-1.5 rounded-lg hover:bg-zinc-200 dark:hover:bg-zinc-800 ${subText}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={editFormData.title}
                  onChange={(e) => setEditFormData({ ...editFormData, title: e.target.value })}
                  className={`w-full text-xs rounded-lg px-3 py-2 border focus:outline-none ${inputBg}`}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Price (₹ INR)</label>
                  <input
                    type="number"
                    required
                    value={editFormData.price}
                    onChange={(e) => setEditFormData({ ...editFormData, price: e.target.value })}
                    className={`w-full text-xs rounded-lg px-3 py-2 border focus:outline-none ${inputBg}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Property Type</label>
                  <select
                    value={editFormData.propertyType}
                    onChange={(e) => setEditFormData({ ...editFormData, propertyType: e.target.value })}
                    className={`w-full text-xs rounded-lg px-3 py-2 border focus:outline-none ${inputBg}`}
                  >
                    <option value="house">House</option>
                    <option value="apartment">Apartment</option>
                    <option value="villa">Villa</option>
                    <option value="condo">Condo</option>
                    <option value="penthouse">Penthouse</option>
                    <option value="townhouse">Townhouse</option>
                    <option value="land">Land</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Status</label>
                  <select
                    value={editFormData.status}
                    onChange={(e) => setEditFormData({ ...editFormData, status: e.target.value })}
                    className={`w-full text-xs rounded-lg px-3 py-2 border focus:outline-none ${inputBg}`}
                  >
                    <option value="for_sale">For Sale</option>
                    <option value="for_rent">For Rent</option>
                    <option value="sold">Sold</option>
                    <option value="off_market">Off Market</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">City</label>
                  <input
                    type="text"
                    value={editFormData.city}
                    onChange={(e) => setEditFormData({ ...editFormData, city: e.target.value })}
                    className={`w-full text-xs rounded-lg px-3 py-2 border focus:outline-none ${inputBg}`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 min-[380px]:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Bedrooms</label>
                  <input
                    type="number"
                    value={editFormData.bedrooms}
                    onChange={(e) => setEditFormData({ ...editFormData, bedrooms: e.target.value })}
                    className={`w-full text-xs rounded-lg px-3 py-2 border focus:outline-none ${inputBg}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Bathrooms</label>
                  <input
                    type="number"
                    value={editFormData.bathrooms}
                    onChange={(e) => setEditFormData({ ...editFormData, bathrooms: e.target.value })}
                    className={`w-full text-xs rounded-lg px-3 py-2 border focus:outline-none ${inputBg}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Area (sqft)</label>
                  <input
                    type="number"
                    value={editFormData.areaSqft}
                    onChange={(e) => setEditFormData({ ...editFormData, areaSqft: e.target.value })}
                    className={`w-full text-xs rounded-lg px-3 py-2 border focus:outline-none ${inputBg}`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Description</label>
                <textarea
                  rows={3}
                  value={editFormData.description}
                  onChange={(e) => setEditFormData({ ...editFormData, description: e.target.value })}
                  className={`w-full text-xs rounded-lg px-3 py-2 border focus:outline-none ${inputBg}`}
                />
              </div>

              <div className={`flex items-center justify-end gap-2 pt-3 border-t ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
                <button
                  type="button"
                  onClick={() => setEditingProperty(null)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                    isDark ? 'border-zinc-800 bg-zinc-800 hover:bg-zinc-700 text-zinc-300' : 'border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-700'
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className={`px-4 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm keep-white ${
                    isDark ? 'bg-zinc-100 text-zinc-950 hover:bg-white' : 'bg-zinc-900 text-white hover:bg-zinc-800'
                  }`}
                  style={{ color: isDark ? '#09090b' : '#ffffff' }}
                >
                  {savingEdit ? (
                    <RotateCw className="w-3.5 h-3.5 animate-spin" style={{ color: isDark ? '#09090b' : '#ffffff' }} />
                  ) : (
                    <Check className="w-3.5 h-3.5" style={{ color: isDark ? '#09090b' : '#ffffff' }} />
                  )}
                  <span style={{ color: isDark ? '#09090b' : '#ffffff' }}>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AgentDashboardPage;
