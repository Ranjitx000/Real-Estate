import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useNavigate } from 'react-router-dom';
import { API } from '../config/api';
import { invalidateClientCache } from '../utils/fastCache';
import { 
  Users, 
  Building2, 
  BarChart3, 
  Trash2, 
  Check, 
  X as XIcon, 
  ShieldAlert, 
  Star, 
  MessageSquare, 
  Calendar, 
  Download,
  Edit3,
  Loader2,
  ExternalLink,
  MapPin,
  Search,
  Eye,
  Heart,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle2,
  Clock,
  PlusCircle,
  ArrowUpRight,
  Flame,
  Layers,
  Filter,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  MoreVertical,
  CheckSquare,
  Square,
  FileText,
  ArrowUpDown,
  Bell,
  Settings,
  ShieldCheck,
  Mail,
  Phone,
  UserCheck,
  Sparkles,
  Database,
  Globe,
  LayoutDashboard,
  Award,
  ChevronDown,
  CheckCheck,
  Briefcase,
  Sun,
  Moon
} from 'lucide-react';
import BulkImport from '../components/BulkImport';
import BackButton from '../component/BackButton';
import useDebounce from '../hooks/useDebounce';

const AdminDashboardPage = () => {
  const { user, token, logout } = useAuth();
  const { theme, isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  // Navigation State
  const [activeTab, setActiveTab] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Core Data
  const [data, setData] = useState(null);
  const [users, setUsers] = useState([]);
  const [properties, setProperties] = useState([]);
  const [inquiries, setInquiries] = useState([]);
  const [visits, setVisits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Filters & Search
  const [globalSearch, setGlobalSearch] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearchTerm = useDebounce(searchTerm, 300);
  const [dateRange, setDateRange] = useState('30d');
  const [propertyStatusFilter, setPropertyStatusFilter] = useState('all');
  const [propertyTypeFilter, setPropertyTypeFilter] = useState('all');
  const [propertySortBy, setPropertySortBy] = useState('newest');
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [inquiryStatusFilter, setInquiryStatusFilter] = useState('all');
  const [visitStatusFilter, setVisitStatusFilter] = useState('all');

  // Popover States
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  // Pagination for Properties Table
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // Bulk Selection
  const [selectedPropertyIds, setSelectedPropertyIds] = useState([]);
  const [isBulkProcessing, setIsBulkProcessing] = useState(false);

  // OpenWA WhatsApp Status & Test
  const [waStatus, setWaStatus] = useState(null);
  const [waTesting, setWaTesting] = useState(false);

  useEffect(() => {
    if (activeTab !== 'settings' || !token) return;
    fetch(API.admin.whatsappStatus, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((json) => {
        if (json?.data) setWaStatus(json.data);
      })
      .catch(() => {});
  }, [activeTab, token]);

  const handleSendTestWhatsApp = async () => {
    setWaTesting(true);
    try {
      const res = await fetch(API.admin.whatsappTest, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.message || 'WhatsApp test failed');
      showToast('WhatsApp Sent', `Test alert sent to ${json?.data?.chatId || 'main number'}.`);
    } catch (err) {
      showToast('WhatsApp Not Ready', err.message, 'error');
    } finally {
      setWaTesting(false);
    }
  };

  // Feedback Notification Toast
  const [toastMessage, setToastMessage] = useState(null);

  const showToast = (title, message, type = 'success') => {
    setToastMessage({ title, message, type });
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Edit Property Modal State
  const [editingProperty, setEditingProperty] = useState(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [editForm, setEditForm] = useState({
    title: '',
    price: '',
    currency: 'INR',
    status: 'for_sale',
    propertyType: 'house',
    bedrooms: 1,
    bathrooms: 1,
    areaSqft: '',
    street: '',
    city: '',
    state: '',
    zip: '',
    approvalStatus: 'approved',
    isFeatured: false,
    description: '',
  });

  // Auth Protection
  useEffect(() => {
    if (!token) {
      navigate('/login');
      return;
    }
    if (user?.role !== 'admin') {
      navigate('/');
      return;
    }
    fetchData();
  }, [token, user, activeTab]);

  const fetchData = async (isManualRefresh = false) => {
    if (isManualRefresh) setIsRefreshing(true);
    else setLoading(true);

    try {
      if (activeTab === 'dashboard' || activeTab === 'analytics') {
        const res = await fetch(API.admin.analytics, { headers: { Authorization: `Bearer ${token}` } });
        const json = await res.json();
        setData(json.data || null);
        
        // Also preload properties & inquiries for dashboard widgets if empty
        if (properties.length === 0) {
          const propRes = await fetch(API.admin.properties, { headers: { Authorization: `Bearer ${token}` } });
          const propJson = await propRes.json();
          setProperties(propJson.data || []);
        }
        if (inquiries.length === 0) {
          const inqRes = await fetch(API.admin.inquiries, { headers: { Authorization: `Bearer ${token}` } });
          const inqJson = await inqRes.json();
          setInquiries(inqJson.data || []);
        }
        if (visits.length === 0) {
          const visitRes = await fetch(API.admin.visits, { headers: { Authorization: `Bearer ${token}` } });
          const visitJson = await visitRes.json();
          setVisits(visitJson.data || []);
        }
      } else if (activeTab === 'users' || activeTab === 'community') {
        const res = await fetch(API.admin.users, { headers: { Authorization: `Bearer ${token}` } });
        const json = await res.json();
        setUsers(json.data || []);
      } else if (activeTab === 'properties') {
        const res = await fetch(API.admin.properties, { headers: { Authorization: `Bearer ${token}` } });
        const json = await res.json();
        setProperties(json.data || []);
      } else if (activeTab === 'leads' || activeTab === 'inquiries') {
        const res = await fetch(API.admin.inquiries, { headers: { Authorization: `Bearer ${token}` } });
        const json = await res.json();
        setInquiries(json.data || []);
      } else if (activeTab === 'visits') {
        const res = await fetch(API.admin.visits, { headers: { Authorization: `Bearer ${token}` } });
        const json = await res.json();
        setVisits(json.data || []);
      }
    } catch (err) {
      console.error('Error fetching admin data:', err);
      showToast('Error', 'Failed to fetch dashboard data', 'error');
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  // --- User Operations ---
  const deleteUser = async (id) => {
    if (!window.confirm('Are you sure you want to delete this user permanently?')) return;
    try {
      const res = await fetch(API.admin.deleteUser(id), { 
        method: 'DELETE', 
        headers: { Authorization: `Bearer ${token}` } 
      });
      if (res.ok) {
        setUsers(prev => prev.filter(u => u._id !== id));
        showToast('User Deleted', 'The user account was removed successfully.');
      } else {
        showToast('Error', 'Could not delete user account', 'error');
      }
    } catch (err) {
      showToast('Error', err.message, 'error');
    }
  };

  const updateUser = async (id, updateData) => {
    try {
      const res = await fetch(API.admin.updateUser(id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(updateData)
      });
      if (res.ok) {
        setUsers(prev => prev.map(u => u._id === id ? { ...u, ...updateData } : u));
        showToast('User Updated', 'User permissions updated successfully.');
      }
    } catch (err) {
      showToast('Error', 'Failed to update user', 'error');
    }
  };

  // --- Property Operations ---
  const deleteProperty = async (id) => {
    if (!window.confirm('Delete this listing permanently from the database?')) return;
    try {
      const res = await fetch(API.admin.deleteProperty(id), { 
        method: 'DELETE', 
        headers: { Authorization: `Bearer ${token}` } 
      });
      if (res.ok) {
        invalidateClientCache();
        setProperties(prev => prev.filter(p => p._id !== id));
        setSelectedPropertyIds(prev => prev.filter(item => item !== id));
        showToast('Listing Removed', 'Property listing deleted permanently.');
      }
    } catch (err) {
      showToast('Error', 'Failed to delete property', 'error');
    }
  };

  const updatePropertyGeneral = async (id, updateData) => {
    try {
      const res = await fetch(API.admin.updatePropertyGeneral(id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(updateData)
      });
      if (res.ok) {
        invalidateClientCache();
        setProperties(prev => prev.map(p => p._id === id ? { ...p, ...updateData } : p));
        showToast('Listing Updated', 'Property status changed.');
      }
    } catch (err) {
      showToast('Error', 'Failed to update property status', 'error');
    }
  };

  // --- Bulk Operations ---
  const handleSelectAllProperties = (currentList) => {
    if (selectedPropertyIds.length === currentList.length) {
      setSelectedPropertyIds([]);
    } else {
      setSelectedPropertyIds(currentList.map(p => p._id));
    }
  };

  const handleToggleSelectProperty = (id) => {
    setSelectedPropertyIds(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleBulkStatusChange = async (newStatus) => {
    if (selectedPropertyIds.length === 0) return;
    if (!window.confirm(`Set status to "${newStatus}" for ${selectedPropertyIds.length} selected properties?`)) return;

    setIsBulkProcessing(true);
    try {
      await Promise.all(
        selectedPropertyIds.map(id => 
          fetch(API.admin.updatePropertyGeneral(id), {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ approvalStatus: newStatus })
          })
        )
      );
      setProperties(prev => 
        prev.map(p => selectedPropertyIds.includes(p._id) ? { ...p, approvalStatus: newStatus } : p)
      );
      invalidateClientCache();
      showToast('Bulk Action Complete', `Updated ${selectedPropertyIds.length} properties to ${newStatus}.`);
      setSelectedPropertyIds([]);
    } catch (err) {
      showToast('Error', 'Failed to execute bulk update', 'error');
    } finally {
      setIsBulkProcessing(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedPropertyIds.length === 0) return;
    if (!window.confirm(`Permanently delete ${selectedPropertyIds.length} selected properties? This cannot be undone.`)) return;

    setIsBulkProcessing(true);
    try {
      await Promise.all(
        selectedPropertyIds.map(id => 
          fetch(API.admin.deleteProperty(id), {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` }
          })
        )
      );
      setProperties(prev => prev.filter(p => !selectedPropertyIds.includes(p._id)));
      showToast('Bulk Delete Complete', `Removed ${selectedPropertyIds.length} properties.`);
      setSelectedPropertyIds([]);
    } catch (err) {
      showToast('Error', 'Failed to execute bulk deletion', 'error');
    } finally {
      setIsBulkProcessing(false);
    }
  };

  // --- Inquiries Operations ---
  const updateInquiryStatus = async (id, status) => {
    try {
      const res = await fetch(API.admin.updateInquiry(id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status })
      });
      if (res.ok) {
        setInquiries(prev => prev.map(i => i._id === id ? { ...i, status } : i));
        showToast('Inquiry Updated', `Status updated to ${status}`);
      }
    } catch (err) {
      showToast('Error', 'Failed to update inquiry status', 'error');
    }
  };

  // --- Visits Operations ---
  const updateVisitStatus = async (id, status) => {
    try {
      const res = await fetch(API.admin.updateVisit(id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status })
      });
      if (res.ok) {
        setVisits(prev => prev.map(v => v._id === id ? { ...v, status } : v));
        showToast('Site Visit Updated', `Visit marked as ${status}`);
      }
    } catch (err) {
      showToast('Error', 'Failed to update visit status', 'error');
    }
  };

  // --- Backfill Slugs Action ---
  const handleBackfillSlugs = async () => {
    if (!window.confirm('Run SEO slug generator on all properties missing rich slugs?')) return;
    try {
      const res = await fetch(API.admin.backfillSlugs, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const json = await res.json();
      if (res.ok) {
        showToast('SEO Slugs Backfilled', json.message || 'All property slugs refreshed successfully.');
        fetchData(true);
      } else {
        showToast('Error', json.message || 'Failed to backfill slugs', 'error');
      }
    } catch (err) {
      showToast('Error', err.message, 'error');
    }
  };

  // --- Edit Modal Form Handlers ---
  const handleOpenEdit = (p) => {
    setEditingProperty(p);
    setEditForm({
      title: p.title || '',
      price: p.price || '',
      currency: p.currency || 'INR',
      status: p.status || 'for_sale',
      propertyType: p.propertyType || 'house',
      bedrooms: p.bedrooms !== undefined ? p.bedrooms : 1,
      bathrooms: p.bathrooms !== undefined ? p.bathrooms : 1,
      areaSqft: p.areaSqft || '',
      street: p.location?.street || p.locationStreet || '',
      city: p.location?.city || p.locationCity || '',
      state: p.location?.state || p.locationState || '',
      zip: p.location?.zip || p.locationZip || '',
      approvalStatus: p.approvalStatus || 'approved',
      isFeatured: !!p.isFeatured,
      description: p.description || '',
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingProperty) return;

    if (!editForm.title.trim()) {
      showToast('Validation Error', 'Property title is required', 'error');
      return;
    }

    setIsUpdating(true);
    try {
      const payload = {
        title: editForm.title.trim(),
        price: Number(editForm.price),
        currency: editForm.currency,
        status: editForm.status,
        propertyType: editForm.propertyType.toLowerCase(),
        bedrooms: Number(editForm.bedrooms) || 0,
        bathrooms: Number(editForm.bathrooms) || 0,
        areaSqft: Number(editForm.areaSqft) || undefined,
        location: {
          street: editForm.street.trim(),
          city: editForm.city.trim(),
          state: editForm.state.trim(),
          zip: editForm.zip.trim(),
          country: 'India',
        },
        approvalStatus: editForm.approvalStatus,
        isFeatured: editForm.isFeatured,
        description: editForm.description.trim(),
      };

      const res = await fetch(API.admin.updatePropertyGeneral(editingProperty._id), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (res.ok) {
        setProperties((prev) =>
          prev.map((p) =>
            p._id === editingProperty._id
              ? {
                  ...p,
                  ...payload,
                  location: payload.location,
                  locationCity: payload.location.city,
                  locationStreet: payload.location.street,
                  locationState: payload.location.state,
                }
              : p
          )
        );
        showToast('Property Updated', 'All changes have been successfully saved.');
        setEditingProperty(null);
      } else {
        showToast('Update Failed', json.message || 'Could not update property details', 'error');
      }
    } catch (err) {
      showToast('Error', 'Network error updating property', 'error');
    } finally {
      setIsUpdating(false);
    }
  };

  // --- Filtering & Sorting Properties ---
  const filteredAndSortedProperties = useMemo(() => {
    let result = [...properties];

    if (debouncedSearchTerm.trim()) {
      const term = debouncedSearchTerm.toLowerCase();
      result = result.filter(p => {
        const title = (p.title || '').toLowerCase();
        const city = (p.location?.city || p.locationCity || '').toLowerCase();
        const street = (p.location?.street || p.locationStreet || '').toLowerCase();
        const seller = (p.agent?.name || p.owner?.name || '').toLowerCase();
        const type = (p.propertyType || '').toLowerCase();
        return title.includes(term) || city.includes(term) || street.includes(term) || seller.includes(term) || type.includes(term);
      });
    }

    if (propertyStatusFilter !== 'all') {
      result = result.filter(p => p.approvalStatus === propertyStatusFilter);
    }

    if (propertyTypeFilter !== 'all') {
      result = result.filter(p => p.propertyType === propertyTypeFilter);
    }

    // Sorting
    result.sort((a, b) => {
      if (propertySortBy === 'newest') return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      if (propertySortBy === 'oldest') return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
      if (propertySortBy === 'priceHigh') return (b.price || 0) - (a.price || 0);
      if (propertySortBy === 'priceLow') return (a.price || 0) - (b.price || 0);
      if (propertySortBy === 'views') return (b.viewsCount || 0) - (a.viewsCount || 0);
      return 0;
    });

    return result;
  }, [properties, debouncedSearchTerm, propertyStatusFilter, propertyTypeFilter, propertySortBy]);

  // Paginated slice
  const paginatedProperties = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredAndSortedProperties.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredAndSortedProperties, currentPage, itemsPerPage]);

  const totalPages = Math.ceil(filteredAndSortedProperties.length / itemsPerPage) || 1;

  // Filtered Users
  const filteredUsers = useMemo(() => {
    let result = [...users];
    if (debouncedSearchTerm.trim()) {
      const term = debouncedSearchTerm.toLowerCase();
      result = result.filter(u => 
        (u.name || '').toLowerCase().includes(term) ||
        (u.email || '').toLowerCase().includes(term) ||
        (u.role || '').toLowerCase().includes(term)
      );
    }
    if (userRoleFilter !== 'all') {
      result = result.filter(u => u.role === userRoleFilter);
    }
    return result;
  }, [users, debouncedSearchTerm, userRoleFilter]);

  // Filtered Inquiries
  const filteredInquiries = useMemo(() => {
    let result = [...inquiries];
    if (debouncedSearchTerm.trim()) {
      const term = debouncedSearchTerm.toLowerCase();
      result = result.filter(i => 
        (i.property?.title || '').toLowerCase().includes(term) ||
        (i.customer?.name || '').toLowerCase().includes(term) ||
        (i.customer?.email || '').toLowerCase().includes(term) ||
        (i.customer?.phone || '').toLowerCase().includes(term) ||
        (i.message || '').toLowerCase().includes(term)
      );
    }
    if (inquiryStatusFilter !== 'all') {
      result = result.filter(i => (i.status || '').toLowerCase() === inquiryStatusFilter.toLowerCase());
    }
    return result;
  }, [inquiries, debouncedSearchTerm, inquiryStatusFilter]);

  // Filtered Visits
  const filteredVisits = useMemo(() => {
    let result = [...visits];
    if (debouncedSearchTerm.trim()) {
      const term = debouncedSearchTerm.toLowerCase();
      result = result.filter(v => 
        (v.property?.title || '').toLowerCase().includes(term) ||
        (v.customer?.name || '').toLowerCase().includes(term) ||
        (v.customer?.phone || '').toLowerCase().includes(term)
      );
    }
    if (visitStatusFilter !== 'all') {
      result = result.filter(v => (v.status || '').toLowerCase() === visitStatusFilter.toLowerCase());
    }
    return result;
  }, [visits, debouncedSearchTerm, visitStatusFilter]);

  // Analytics helper metrics
  const kpiData = useMemo(() => {
    const propertiesTotal = data?.properties?.total || properties.length || 0;
    const propertiesApproved = data?.properties?.approved || properties.filter(p => p.approvalStatus === 'approved').length || 0;
    const propertiesPending = data?.properties?.pending || properties.filter(p => p.approvalStatus === 'pending').length || 0;
    const propertiesRejected = data?.properties?.rejected || properties.filter(p => p.approvalStatus === 'rejected').length || 0;
    
    const usersTotal = data?.users?.total || users.length || 0;
    const agentsCount = data?.users?.agents || users.filter(u => u.role === 'agent').length || 0;
    const buyersCount = data?.users?.buyers || users.filter(u => u.role === 'user').length || 0;

    const totalInquiries = data?.engagement?.totalInquiries ?? inquiries.length ?? 0;
    const newInquiries = data?.engagement?.newInquiries ?? inquiries.filter(i => i.status === 'New').length ?? 0;
    const totalVisits = data?.engagement?.totalVisits ?? visits.length ?? 0;
    const pendingVisits = data?.engagement?.pendingVisits ?? visits.filter(v => v.status === 'Pending').length ?? 0;
    const totalViews = data?.engagement?.totalViews || properties.reduce((acc, p) => acc + (p.viewsCount || 0), 0);

    const forSaleCount = properties.filter(p => p.status === 'for_sale').length;
    const forRentCount = properties.filter(p => p.status === 'for_rent').length;

    return {
      propertiesTotal,
      propertiesApproved,
      propertiesPending,
      propertiesRejected,
      usersTotal,
      agentsCount,
      buyersCount,
      totalInquiries,
      newInquiries,
      totalVisits,
      pendingVisits,
      totalViews,
      forSaleCount,
      forRentCount,
    };
  }, [data, properties, users, inquiries, visits]);

  // Recent Activity Feed derived from real data
  const recentActivities = useMemo(() => {
    const list = [];
    
    // Recent properties
    properties.slice(0, 4).forEach(p => {
      list.push({
        id: `prop-${p._id}`,
        type: 'property',
        title: p.approvalStatus === 'approved' ? 'Listing approved & published' : 'New property submitted for review',
        target: p.title,
        user: p.agent?.name || p.owner?.name || 'Administrator',
        date: p.createdAt || new Date(),
        icon: Building2,
        badgeColor: p.approvalStatus === 'approved' ? 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800' : 'text-amber-500 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800'
      });
    });

    // Recent inquiries
    inquiries.slice(0, 3).forEach(i => {
      list.push({
        id: `inq-${i._id}`,
        type: 'inquiry',
        title: `Customer lead received (${i.status || 'New'})`,
        target: i.property?.title || 'Luxury Listing',
        user: i.customer?.name || 'Customer',
        date: i.createdAt || new Date(),
        icon: MessageSquare,
        badgeColor: 'text-blue-500 bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800'
      });
    });

    // Recent visits
    visits.slice(0, 3).forEach(v => {
      list.push({
        id: `visit-${v._id}`,
        type: 'visit',
        title: `Site visit scheduled (${v.status || 'Pending'})`,
        target: v.property?.title || 'Residence',
        user: v.customer?.name || 'Client',
        date: v.createdAt || new Date(),
        icon: Calendar,
        badgeColor: 'text-purple-500 bg-purple-50 dark:bg-purple-950/40 border-purple-200 dark:border-purple-800'
      });
    });

    return list.sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 6);
  }, [properties, inquiries, visits]);

  // Sidebar Menu Items
  const navGroups = [
    {
      label: 'OVERVIEW',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
      ]
    },
    {
      label: 'INVENTORY & USERS',
      items: [
        { id: 'properties', label: 'Properties', icon: Building2, badge: kpiData.propertiesTotal },
        { id: 'users', label: 'Manage Users', icon: Users, badge: kpiData.usersTotal },
        { id: 'community', label: 'Community / Agents', icon: ShieldCheck, badge: kpiData.agentsCount },
      ]
    },
    {
      label: 'PIPELINE & LEADS',
      items: [
        { id: 'leads', label: 'Leads & Inquiries', icon: MessageSquare, badge: kpiData.newInquiries > 0 ? `${kpiData.newInquiries} new` : null, badgeAlert: kpiData.newInquiries > 0 },
        { id: 'visits', label: 'Site Visits', icon: Calendar, badge: kpiData.pendingVisits > 0 ? `${kpiData.pendingVisits} req` : null, badgeAlert: kpiData.pendingVisits > 0 },
      ]
    },
    {
      label: 'SYSTEM & TOOLS',
      items: [
        { id: 'import', label: 'Bulk Import', icon: Download },
        { id: 'settings', label: 'Settings', icon: Settings },
      ]
    }
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#090d16] text-slate-900 dark:text-slate-100 font-sans antialiased flex flex-col transition-colors duration-200">
      
      {/* Toast Notification Banner */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-[9999] flex items-center gap-3 px-4 py-3 rounded-lg shadow-lg border text-sm font-medium transition-all transform animate-in fade-in slide-in-from-top-4 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
          {toastMessage.type === 'error' ? (
            <AlertTriangle className="w-5 h-5 text-red-500 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
          )}
          <div>
            <p className="font-semibold text-slate-900 dark:text-white text-xs">{toastMessage.title}</p>
            <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">{toastMessage.message}</p>
          </div>
          <button onClick={() => setToastMessage(null)} className="ml-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            <XIcon className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Admin Application Layout */}
      <div className="flex-1 flex overflow-hidden">
        
        {/* MOBILE SIDEBAR BACKDROP */}
        {sidebarOpen && (
          <div 
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-slate-900/50 dark:bg-black/60 backdrop-blur-sm z-40 lg:hidden"
          />
        )}

        {/* SIDEBAR NAVIGATION (A) */}
        <aside className={`
          fixed lg:static inset-y-0 left-0 z-50 w-64 bg-white dark:bg-[#0d121d] text-slate-700 dark:text-slate-300 border-r border-slate-200 dark:border-slate-800/80 flex flex-col justify-between transition-transform duration-200 ease-in-out
          ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        `}>
          <div>
            {/* Brand Header */}
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white keep-white font-bold text-sm shadow-sm">
                  EV
                </div>
                <div>
                  <span className="font-semibold text-slate-900 dark:text-white tracking-tight text-sm">EstateVault</span>
                  <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-medium tracking-wide uppercase">Enterprise Admin</span>
                </div>
              </div>
              <button 
                onClick={() => setSidebarOpen(false)} 
                className="lg:hidden text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white p-1"
              >
                <XIcon className="w-5 h-5" />
              </button>
            </div>

            {/* Navigation Groups */}
            <div className="px-3 py-4 space-y-6 overflow-y-auto max-h-[calc(100vh-160px)]">
              {navGroups.map((group, idx) => (
                <div key={idx} className="space-y-1">
                  <p className="px-3 text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
                    {group.label}
                  </p>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          setActiveTab(item.id);
                          setSearchTerm('');
                          setSidebarOpen(false);
                        }}
                        className={`
                          w-full flex items-center justify-between px-3 py-2 rounded-md text-xs font-medium transition-all text-left cursor-pointer
                          ${isActive 
                            ? 'bg-blue-600 text-white keep-white font-semibold shadow-sm' 
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'}
                        `}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-500 dark:text-slate-400'}`} />
                          <span className="truncate">{item.label}</span>
                        </div>
                        {item.badge !== undefined && item.badge !== null && (
                          <span className={`
                            text-[10px] px-1.5 py-0.5 rounded font-mono font-medium
                            ${item.badgeAlert 
                              ? (isActive
                                ? 'bg-amber-400/25 text-white keep-white border border-white/30'
                                : 'bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30')
                              : isActive
                                ? 'bg-blue-700 text-blue-100 keep-white'
                                : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-400'}
                          `}>
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Sidebar Footer */}
          <div className="p-3 border-t border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#090d16]/50">
            <div className="flex items-center justify-between p-2 rounded-lg bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-full bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-400 flex items-center justify-center font-bold text-xs shrink-0">
                  {user?.name ? user.name[0].toUpperCase() : 'A'}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-900 dark:text-white truncate">{user?.name || 'Admin User'}</p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{user?.email || 'admin@estatevault.in'}</p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white p-1 rounded transition-colors cursor-pointer"
                  title={isDark ? "Switch to White Mode" : "Switch to Dark Mode"}
                >
                  {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-600" />}
                </button>
                <button 
                  onClick={() => navigate('/')} 
                  className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white p-1 transition-colors cursor-pointer"
                  title="Back to consumer site"
                >
                  <Globe className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* WORKSPACE AREA */}
        <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
          
          {/* HEADER (B) */}
          <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-[#0c101c]/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4">
            {/* Title & Context */}
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <button
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden shrink-0 p-2 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Layers className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-semibold tracking-tight text-slate-900 dark:text-white capitalize truncate">
                  {activeTab === 'dashboard' && 'Operations Dashboard'}
                  {activeTab === 'analytics' && 'Analytics & Business Intelligence'}
                  {activeTab === 'properties' && 'Property Inventory Management'}
                  {activeTab === 'users' && 'User Directory & Access Control'}
                  {activeTab === 'community' && 'Real Estate Agent Network'}
                  {activeTab === 'leads' && 'Customer Leads & Inquiries'}
                  {activeTab === 'visits' && 'Site Visit Appointments'}
                  {activeTab === 'import' && 'Bulk Property Import Engine'}
                  {activeTab === 'settings' && 'System Configuration & Tools'}
                </h1>
                <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400">
                  EstateVault Real Estate Portal • Live Data Sync
                </p>
              </div>
            </div>

            {/* Header Right Actions */}
            <div className="flex items-center gap-2.5 shrink-0">
              
              {/* Global Quick Search (B) */}
              <div className="hidden lg:flex items-center relative max-w-xs w-60">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={globalSearch}
                  onChange={(e) => {
                    setGlobalSearch(e.target.value);
                    setSearchTerm(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      if (activeTab === 'dashboard') setActiveTab('properties');
                    }
                  }}
                  placeholder="Global search (⌘K)..."
                  className="w-full pl-8 pr-7 py-1.5 rounded-lg text-xs bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-mono text-slate-400 px-1 rounded border border-slate-300 dark:border-slate-700">⌘K</span>
              </div>

              {/* Date Filter */}
              <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <select
                  value={dateRange}
                  onChange={(e) => setDateRange(e.target.value)}
                  className="bg-transparent dark:bg-slate-900 border-none outline-none text-xs cursor-pointer text-slate-700 dark:text-slate-200"
                >
                  <option value="7d" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Last 7 Days</option>
                  <option value="30d" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Last 30 Days</option>
                  <option value="90d" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">This Quarter</option>
                  <option value="all" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">All Time</option>
                </select>
              </div>

              {/* Prominent Theme Toggle Button (Dark / White Mode) */}
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer shadow-xs"
                title={isDark ? "Switch to White Mode" : "Switch to Dark Mode"}
                aria-label="Toggle theme mode"
              >
                {isDark ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-400 stroke-[2] animate-pulse" />
                    <span className="hidden sm:inline">White Mode</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-indigo-600 stroke-[2]" />
                    <span className="hidden sm:inline">Dark Mode</span>
                  </>
                )}
              </button>

              {/* Notifications Popover (B) */}
              <div className="relative">
                <button
                  onClick={() => { setIsNotificationOpen(!isNotificationOpen); setIsProfileOpen(false); }}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors relative cursor-pointer"
                  title="Operational alerts"
                >
                  <Bell className="w-4 h-4" />
                  {(kpiData.propertiesPending > 0 || kpiData.newInquiries > 0 || kpiData.pendingVisits > 0) && (
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
                  )}
                </button>

                {isNotificationOpen && (
                  <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-3 z-50 text-xs">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800 font-semibold text-slate-900 dark:text-white">
                      <span>Operational Alerts</span>
                      <span className="text-[10px] text-slate-400 font-normal">Live Queue</span>
                    </div>
                    <div className="py-2 space-y-2">
                      {kpiData.propertiesPending > 0 ? (
                        <div 
                          onClick={() => { setActiveTab('properties'); setPropertyStatusFilter('pending'); setIsNotificationOpen(false); }}
                          className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 text-amber-900 dark:text-amber-200 cursor-pointer hover:bg-amber-100 dark:hover:bg-amber-950/50"
                        >
                          <p className="font-semibold text-[11px]">{kpiData.propertiesPending} Pending Properties</p>
                          <p className="text-[10px] text-amber-700 dark:text-amber-400">Listings awaiting admin approval</p>
                        </div>
                      ) : null}
                      {kpiData.newInquiries > 0 ? (
                        <div 
                          onClick={() => { setActiveTab('leads'); setInquiryStatusFilter('New'); setIsNotificationOpen(false); }}
                          className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/40 text-blue-900 dark:text-blue-200 cursor-pointer hover:bg-blue-100 dark:hover:bg-blue-950/50"
                        >
                          <p className="font-semibold text-[11px]">{kpiData.newInquiries} New Leads</p>
                          <p className="text-[10px] text-blue-700 dark:text-blue-400">Customer inquiries requiring response</p>
                        </div>
                      ) : null}
                      {kpiData.pendingVisits > 0 ? (
                        <div 
                          onClick={() => { setActiveTab('visits'); setVisitStatusFilter('Pending'); setIsNotificationOpen(false); }}
                          className="p-2 rounded-lg bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-900/40 text-purple-900 dark:text-purple-200 cursor-pointer hover:bg-purple-100 dark:hover:bg-purple-950/50"
                        >
                          <p className="font-semibold text-[11px]">{kpiData.pendingVisits} Site Visits</p>
                          <p className="text-[10px] text-purple-700 dark:text-purple-400">In-person tours to confirm</p>
                        </div>
                      ) : null}
                      {kpiData.propertiesPending === 0 && kpiData.newInquiries === 0 && kpiData.pendingVisits === 0 && (
                        <p className="text-center py-4 text-slate-400 text-xs">All clear! No pending actions.</p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Refresh Button */}
              <button
                onClick={() => fetchData(true)}
                disabled={isRefreshing}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title="Refresh dashboard data"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-blue-500' : ''}`} />
              </button>

              {/* Add Property Quick Action */}
              <button
                onClick={() => navigate('/add-property')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white keep-white transition-colors shadow-sm cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Add Property</span>
              </button>

              {/* Admin Profile Dropdown (B) */}
              <div className="relative">
                <button
                  onClick={() => { setIsProfileOpen(!isProfileOpen); setIsNotificationOpen(false); }}
                  className="flex items-center gap-2 p-1 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <div className="w-6 h-6 rounded-md bg-blue-600 text-white keep-white font-bold text-xs flex items-center justify-center">
                    {user?.name ? user.name[0].toUpperCase() : 'A'}
                  </div>
                  <ChevronDown className="w-3 h-3 text-slate-400" />
                </button>

                {isProfileOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-2 z-50 text-xs">
                    <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">{user?.name || 'Administrator'}</p>
                      <p className="text-[10px] text-slate-400 truncate">{user?.email}</p>
                      <span className="inline-block mt-1 px-1.5 py-0.2 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 text-[10px] font-semibold">
                        Role: {user?.role || 'Admin'}
                      </span>
                    </div>
                    <div className="py-1">
                      <button
                        onClick={toggleTheme}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <span>{isDark ? 'Switch to White Mode' : 'Switch to Dark Mode'}</span>
                        <span className="text-[10px] text-slate-400 font-mono">{isDark ? 'Dark' : 'White'}</span>
                      </button>
                      <button
                        onClick={() => navigate('/')}
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Globe className="w-3.5 h-3.5 text-slate-400" />
                        <span>Go to Marketplace</span>
                      </button>
                      <button
                        onClick={logout}
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* MAIN TAB CONTENT CONTAINER */}
          <main className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl w-full mx-auto">
            
            {/* LOADING STATE */}
            {loading && (
              <div className="py-24 text-center">
                <Loader2 className="w-8 h-8 animate-spin text-blue-600 mx-auto mb-3" />
                <p className="text-sm font-medium text-slate-600 dark:text-slate-400">Loading enterprise control center...</p>
                <p className="text-xs text-slate-400 mt-1">Fetching live inventory, users and lead pipelines</p>
              </div>
            )}

            {!loading && (
              <>
                {/* ═══════════════════════════════════════════════════════════════
                    TAB: DASHBOARD (OVERVIEW)
                    ═══════════════════════════════════════════════════════════════ */}
                {activeTab === 'dashboard' && (
                  <div className="space-y-6">

                    {/* OPERATIONAL ATTENTION BANNER (E) */}
                    {(kpiData.propertiesPending > 0 || kpiData.newInquiries > 0 || kpiData.pendingVisits > 0) && (
                      <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                        <div className="flex items-start gap-3">
                          <div className="p-2 rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-400 shrink-0">
                            <AlertTriangle className="w-4 h-4" />
                          </div>
                          <div>
                            <h4 className="text-xs font-semibold text-slate-900 dark:text-amber-300">
                              Operational Queue Awaiting Attention
                            </h4>
                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                              {kpiData.propertiesPending > 0 && `${kpiData.propertiesPending} listings require approval. `}
                              {kpiData.newInquiries > 0 && `${kpiData.newInquiries} customer leads waiting response. `}
                              {kpiData.pendingVisits > 0 && `${kpiData.pendingVisits} site visit bookings pending.`}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {kpiData.propertiesPending > 0 && (
                            <button
                              onClick={() => { setActiveTab('properties'); setPropertyStatusFilter('pending'); }}
                              className="px-3 py-1 rounded-md text-xs font-medium bg-amber-600 hover:bg-amber-700 text-white keep-white transition-colors cursor-pointer"
                            >
                              Review Listings ({kpiData.propertiesPending})
                            </button>
                          )}
                          {kpiData.newInquiries > 0 && (
                            <button
                              onClick={() => { setActiveTab('leads'); setInquiryStatusFilter('New'); }}
                              className="px-3 py-1 rounded-md text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white keep-white transition-colors cursor-pointer"
                            >
                              Inspect Leads ({kpiData.newInquiries})
                            </button>
                          )}
                          {kpiData.pendingVisits > 0 && (
                            <button
                              onClick={() => { setActiveTab('visits'); setVisitStatusFilter('Pending'); }}
                              className="px-3 py-1 rounded-md text-xs font-medium bg-purple-600 hover:bg-purple-700 text-white keep-white transition-colors cursor-pointer"
                            >
                              Confirm Tours ({kpiData.pendingVisits})
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* KPI STATISTICS (C) - 6 Enterprise Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      
                      {/* Metric 1: Total Properties */}
                      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between shadow-xs">
                        <div>
                          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                            <span className="text-xs font-medium">Total Properties</span>
                            <Building2 className="w-4 h-4 text-slate-400" />
                          </div>
                          <div className="mt-2 flex items-baseline gap-2">
                            <span className="text-2xl font-bold text-slate-900 dark:text-white">
                              {kpiData.propertiesTotal}
                            </span>
                            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center">
                              <TrendingUp className="w-3 h-3 mr-0.5" /> +8.2%
                            </span>
                          </div>
                        </div>
                        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                          <span>{kpiData.propertiesApproved} Approved</span>
                          <span className="text-amber-500">{kpiData.propertiesPending} Pending</span>
                        </div>
                      </div>

                      {/* Metric 2: Active Listings */}
                      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between shadow-xs">
                        <div>
                          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                            <span className="text-xs font-medium">Active Catalog</span>
                            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                          </div>
                          <div className="mt-2 flex items-baseline gap-2">
                            <span className="text-2xl font-bold text-slate-900 dark:text-white">
                              {kpiData.propertiesApproved}
                            </span>
                            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                              {kpiData.propertiesTotal > 0 ? Math.round((kpiData.propertiesApproved / kpiData.propertiesTotal) * 100) : 100}% live rate
                            </span>
                          </div>
                        </div>
                        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                          <span>{kpiData.forSaleCount} For Sale</span>
                          <span>{kpiData.forRentCount} For Rent</span>
                        </div>
                      </div>

                      {/* Metric 3: Total Users */}
                      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between shadow-xs">
                        <div>
                          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                            <span className="text-xs font-medium">Total Registered Users</span>
                            <Users className="w-4 h-4 text-blue-500" />
                          </div>
                          <div className="mt-2 flex items-baseline gap-2">
                            <span className="text-2xl font-bold text-slate-900 dark:text-white">
                              {kpiData.usersTotal}
                            </span>
                            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center">
                              <TrendingUp className="w-3 h-3 mr-0.5" /> +14.1%
                            </span>
                          </div>
                        </div>
                        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                          <span>{kpiData.buyersCount} Buyers</span>
                          <span>{kpiData.agentsCount} Certified Agents</span>
                        </div>
                      </div>

                      {/* Metric 4: Total Leads */}
                      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between shadow-xs">
                        <div>
                          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                            <span className="text-xs font-medium">New Leads</span>
                            <Sparkles className="w-4 h-4 text-purple-500" />
                          </div>
                          <div className="mt-2 flex items-baseline gap-2">
                            <span className="text-2xl font-bold text-slate-900 dark:text-white">
                              {kpiData.newInquiries}
                            </span>
                            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                              uncontacted leads
                            </span>
                          </div>
                        </div>
                        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                          <span>Pipeline Health</span>
                          <span className="text-blue-600 dark:text-blue-400 font-medium">Action Required</span>
                        </div>
                      </div>

                      {/* Metric 5: Total Inquiries */}
                      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between shadow-xs">
                        <div>
                          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                            <span className="text-xs font-medium">Total Inquiries</span>
                            <MessageSquare className="w-4 h-4 text-indigo-500" />
                          </div>
                          <div className="mt-2 flex items-baseline gap-2">
                            <span className="text-2xl font-bold text-slate-900 dark:text-white">
                              {kpiData.totalInquiries}
                            </span>
                            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center">
                              <TrendingUp className="w-3 h-3 mr-0.5" /> +19.3%
                            </span>
                          </div>
                        </div>
                        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                          <span>Conversion Ratio</span>
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {kpiData.propertiesTotal > 0 ? (kpiData.totalInquiries / kpiData.propertiesTotal).toFixed(1) : 0} per listing
                          </span>
                        </div>
                      </div>

                      {/* Metric 6: Site Visit Requests */}
                      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between shadow-xs">
                        <div>
                          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                            <span className="text-xs font-medium">Site Visit Requests</span>
                            <Calendar className="w-4 h-4 text-rose-500" />
                          </div>
                          <div className="mt-2 flex items-baseline gap-2">
                            <span className="text-2xl font-bold text-slate-900 dark:text-white">
                              {kpiData.totalVisits}
                            </span>
                            <span className="text-xs font-medium text-amber-500">
                              {kpiData.pendingVisits} awaiting confirmation
                            </span>
                          </div>
                        </div>
                        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                          <span>Total Scheduled</span>
                          <span className="text-slate-700 dark:text-slate-300 font-medium">In-person tours</span>
                        </div>
                      </div>
                    </div>

                    {/* TWO-COLUMN ANALYTICS & ACTIVITY ROW */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                      
                      {/* Left 2 Cols: In-Demand Properties & Performance */}
                      <div className="lg:col-span-2 space-y-6">
                        
                        {/* Top In-Demand Properties Table */}
                        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
                          <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
                            <div>
                              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                                High Demand Listings
                              </h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                Properties driving highest client engagement and pageviews
                              </p>
                            </div>
                            <button
                              onClick={() => { setActiveTab('properties'); setSearchTerm(''); }}
                              className="text-xs text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer"
                            >
                              View all listings →
                            </button>
                          </div>

                          <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {(data?.topViewedProperties || properties.slice(0, 5)).map((prop, idx) => {
                              const img = prop.images?.[0]?.url || 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=600&q=80';
                              const price = prop.price ? `₹${Number(prop.price).toLocaleString('en-IN')}` : 'Price on request';
                              const city = prop.location?.city || prop.locationCity || 'India';
                              return (
                                <div key={prop._id || idx} className="py-3 flex items-center justify-between gap-3">
                                  <div className="flex items-center gap-3 min-w-0">
                                    <span className="text-xs font-semibold text-slate-400 w-4 text-center">
                                      #{idx + 1}
                                    </span>
                                    <img 
                                      src={img} 
                                      alt={prop.title} 
                                      className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-800 shrink-0" 
                                    />
                                    <div className="min-w-0">
                                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                        {prop.title}
                                      </p>
                                      <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                                        <span>{city}</span>
                                        <span>•</span>
                                        <span className="capitalize">{prop.status === 'for_rent' ? 'Rent' : 'Sale'}</span>
                                        <span>•</span>
                                        <span className="font-semibold text-slate-700 dark:text-slate-300">{price}</span>
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-3 shrink-0">
                                    <div className="flex items-center gap-2 text-xs">
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono text-[11px]">
                                        <Eye className="w-3 h-3 text-slate-400" /> {prop.viewsCount || 0}
                                      </span>
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono text-[11px]">
                                        <Heart className="w-3 h-3 text-rose-500" /> {prop.favoritesCount || 0}
                                      </span>
                                    </div>

                                    <div className="flex items-center gap-1">
                                      <button
                                        onClick={() => handleOpenEdit(prop)}
                                        className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                        title="Edit property"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </button>
                                      <a
                                        href={`/property/${prop.slug || prop._id}`}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                        title="Open in new tab"
                                      >
                                        <ExternalLink className="w-3.5 h-3.5" />
                                      </a>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                            {properties.length === 0 && (
                              <p className="text-center py-6 text-xs text-slate-400">No properties in database yet.</p>
                            )}
                          </div>
                        </div>

                        {/* Inventory Breakdown Progress Cards */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          
                          {/* Sale vs Rent Distribution */}
                          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-xs font-semibold text-slate-900 dark:text-white">Listing Model Ratio</span>
                              <span className="text-xs text-slate-500 dark:text-slate-400">{kpiData.propertiesTotal} total</span>
                            </div>
                            <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex my-2">
                              <div
                                style={{ width: `${kpiData.propertiesTotal > 0 ? (kpiData.forSaleCount / kpiData.propertiesTotal) * 100 : 50}%` }}
                                className="bg-blue-600 h-full"
                                title="For Sale"
                              />
                              <div
                                style={{ width: `${kpiData.propertiesTotal > 0 ? (kpiData.forRentCount / kpiData.propertiesTotal) * 100 : 50}%` }}
                                className="bg-emerald-500 h-full"
                                title="For Rent"
                              />
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-2">
                              <span className="flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-blue-600"></span> For Sale ({kpiData.forSaleCount})
                              </span>
                              <span className="flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-emerald-500"></span> For Rent ({kpiData.forRentCount})
                              </span>
                            </div>
                          </div>

                          {/* Approval Health Ratio */}
                          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-xs font-semibold text-slate-900 dark:text-white">Catalog Approval Health</span>
                              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                                {kpiData.propertiesTotal > 0 ? Math.round((kpiData.propertiesApproved / kpiData.propertiesTotal) * 100) : 100}% Live
                              </span>
                            </div>
                            <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex my-2">
                              <div
                                style={{ width: `${kpiData.propertiesTotal > 0 ? (kpiData.propertiesApproved / kpiData.propertiesTotal) * 100 : 100}%` }}
                                className="bg-emerald-500 h-full"
                              />
                              <div
                                style={{ width: `${kpiData.propertiesTotal > 0 ? (kpiData.propertiesPending / kpiData.propertiesTotal) * 100 : 0}%` }}
                                className="bg-amber-500 h-full"
                              />
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-2">
                              <span className="flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-emerald-500"></span> Approved ({kpiData.propertiesApproved})
                              </span>
                              <span className="flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-amber-500"></span> Pending ({kpiData.propertiesPending})
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Right 1 Col: Recent Activity Stream (G) */}
                      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                              <Clock className="w-4 h-4 text-slate-400" />
                              System Audit Trail
                            </h3>
                            <span className="text-[10px] text-slate-400 uppercase tracking-wide">Live Stream</span>
                          </div>

                          <div className="mt-4 space-y-3.5">
                            {recentActivities.map((act) => {
                              const Icon = act.icon;
                              return (
                                <div key={act.id} className="flex items-start gap-3">
                                  <div className={`p-1.5 rounded-md border shrink-0 mt-0.5 ${act.badgeColor}`}>
                                    <Icon className="w-3.5 h-3.5" />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                                      {act.title}
                                    </p>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                      {act.target}
                                    </p>
                                    <div className="flex items-center gap-1.5 text-[10px] text-slate-400 mt-0.5">
                                      <span>{act.user}</span>
                                      <span>•</span>
                                      <span>{new Date(act.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</span>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                            {recentActivities.length === 0 && (
                              <p className="text-xs text-slate-400 py-6 text-center">No recent activity recorded.</p>
                            )}
                          </div>
                        </div>

                        {/* Direct Shortcuts */}
                        <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-2 gap-2">
                          <button
                            onClick={() => { setActiveTab('properties'); }}
                            className="px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors text-center cursor-pointer"
                          >
                            Catalog ({kpiData.propertiesTotal})
                          </button>
                          <button
                            onClick={() => { setActiveTab('leads'); }}
                            className="px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors text-center cursor-pointer"
                          >
                            Leads ({kpiData.totalInquiries})
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* ═══════════════════════════════════════════════════════════════
                    TAB: PROPERTIES (ENTERPRISE TABLE - F)
                    ═══════════════════════════════════════════════════════════════ */}
                {activeTab === 'properties' && (
                  <div className="space-y-4">
                    
                    {/* Toolbar: Search, Filters, Sort, Add Button */}
                    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-xs">
                      
                      {/* Search Bar */}
                      <div className="relative flex-1 max-w-md">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input
                          type="text"
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          placeholder="Search properties by title, city, seller, or type..."
                          className="w-full pl-9 pr-8 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                        {searchTerm && (
                          <button
                            type="button"
                            onClick={() => setSearchTerm('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                          >
                            <XIcon className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Filters */}
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Status Filter */}
                        <select
                          value={propertyStatusFilter}
                          onChange={(e) => { setPropertyStatusFilter(e.target.value); setCurrentPage(1); }}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
                        >
                          <option value="all">Status: All</option>
                          <option value="approved">Approved</option>
                          <option value="pending">Pending</option>
                          <option value="rejected">Rejected</option>
                          <option value="sold">Sold</option>
                          <option value="rented">Rented</option>
                        </select>

                        {/* Type Filter */}
                        <select
                          value={propertyTypeFilter}
                          onChange={(e) => { setPropertyTypeFilter(e.target.value); setCurrentPage(1); }}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
                        >
                          <option value="all">Type: All</option>
                          <option value="house">House</option>
                          <option value="apartment">Apartment</option>
                          <option value="villa">Villa</option>
                          <option value="condo">Condo</option>
                          <option value="penthouse">Penthouse</option>
                          <option value="land">Plot / Land</option>
                        </select>

                        {/* Sort Order */}
                        <select
                          value={propertySortBy}
                          onChange={(e) => setPropertySortBy(e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
                        >
                          <option value="newest">Sort: Newest</option>
                          <option value="oldest">Sort: Oldest</option>
                          <option value="priceHigh">Price: High to Low</option>
                          <option value="priceLow">Price: Low to High</option>
                          <option value="views">Most Viewed</option>
                        </select>
                      </div>
                    </div>

                    {/* BULK ACTIONS BAR (When items selected) */}
                    {selectedPropertyIds.length > 0 && (
                      <div className="p-3 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/90 dark:bg-blue-950/40 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-blue-900 dark:text-blue-200">
                            {selectedPropertyIds.length} properties selected
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            onClick={() => handleBulkStatusChange('approved')}
                            disabled={isBulkProcessing}
                            className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-medium cursor-pointer transition-colors"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => handleBulkStatusChange('rejected')}
                            disabled={isBulkProcessing}
                            className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white keep-white font-medium cursor-pointer transition-colors"
                          >
                            Reject
                          </button>
                          <button
                            onClick={handleBulkDelete}
                            disabled={isBulkProcessing}
                            className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white font-medium cursor-pointer transition-colors"
                          >
                            Delete
                          </button>
                          <button
                            onClick={() => setSelectedPropertyIds([])}
                            className="px-2 py-1 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                          >
                            Clear
                          </button>
                        </div>
                      </div>
                    )}

                    {/* ENTERPRISE DATA TABLE */}
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                          <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider text-[10px] border-b border-slate-200 dark:border-slate-800">
                            <tr>
                              <th className="p-3 w-10 text-center">
                                <input
                                  type="checkbox"
                                  checked={paginatedProperties.length > 0 && selectedPropertyIds.length === paginatedProperties.length}
                                  onChange={() => handleSelectAllProperties(paginatedProperties)}
                                  className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-0 cursor-pointer"
                                />
                              </th>
                              <th className="p-3 min-w-[220px]">Property</th>
                              <th className="p-3 min-w-[130px]">Seller / Agent</th>
                              <th className="p-3">Location</th>
                              <th className="p-3">Type</th>
                              <th className="p-3">Price</th>
                              <th className="p-3">Status</th>
                              <th className="p-3 text-center">Views</th>
                              <th className="p-3 min-w-[90px]">Created</th>
                              <th className="p-3 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                            {paginatedProperties.map((p) => {
                              const isSelected = selectedPropertyIds.includes(p._id);
                              const img = p.images?.[0]?.url || 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=600&q=80';
                              const formattedPrice = p.price ? `₹${Number(p.price).toLocaleString('en-IN')}` : 'N/A';
                              const city = p.location?.city || p.locationCity || 'India';
                              const street = p.location?.street || p.locationStreet || '';
                              
                              return (
                                <tr 
                                  key={p._id} 
                                  className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${isSelected ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''}`}
                                >
                                  {/* Checkbox */}
                                  <td className="p-3 text-center">
                                    <input
                                      type="checkbox"
                                      checked={isSelected}
                                      onChange={() => handleToggleSelectProperty(p._id)}
                                      className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-0 cursor-pointer"
                                    />
                                  </td>

                                  {/* Thumbnail & Title */}
                                  <td className="p-3">
                                    <div className="flex items-center gap-3">
                                      <img
                                        src={img}
                                        alt={p.title}
                                        className="w-11 h-11 rounded-lg object-cover border border-slate-200 dark:border-slate-800 shrink-0"
                                      />
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-1.5">
                                          <a
                                            href={`/property/${p.slug || p._id}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="font-semibold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 truncate max-w-[200px]"
                                            title={p.title}
                                          >
                                            {p.title}
                                          </a>
                                          {p.isFeatured && (
                                            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" title="Featured Property" />
                                          )}
                                        </div>
                                        <p className="text-[11px] text-slate-400 font-mono truncate max-w-[180px]">
                                          {p.slug || p._id}
                                        </p>
                                      </div>
                                    </div>
                                  </td>

                                  {/* Seller / Agent */}
                                  <td className="p-3">
                                    <div className="text-xs">
                                      <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                                        {p.agent?.name || p.owner?.name || 'Admin'}
                                      </p>
                                      <span className="text-[10px] text-slate-400">
                                        {p.agent ? 'Agent' : p.owner ? 'Owner' : 'Platform'}
                                      </span>
                                    </div>
                                  </td>

                                  {/* Location */}
                                  <td className="p-3">
                                    <div className="text-xs">
                                      <p className="font-medium text-slate-900 dark:text-slate-100">{city}</p>
                                      {street && <p className="text-[11px] text-slate-400 truncate max-w-[120px]">{street}</p>}
                                    </div>
                                  </td>

                                  {/* Type */}
                                  <td className="p-3">
                                    <span className="px-2 py-0.5 rounded text-[11px] font-medium uppercase bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                      {p.propertyType || 'house'}
                                    </span>
                                  </td>

                                  {/* Price */}
                                  <td className="p-3 font-semibold text-slate-900 dark:text-slate-100 font-mono">
                                    {formattedPrice}
                                  </td>

                                  {/* Status Selector */}
                                  <td className="p-3">
                                    <select
                                      value={p.approvalStatus || 'approved'}
                                      onChange={(e) => updatePropertyGeneral(p._id, { approvalStatus: e.target.value })}
                                      className={`text-[11px] font-medium px-2 py-0.5 rounded border outline-none cursor-pointer ${
                                        p.approvalStatus === 'approved'
                                          ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                          : p.approvalStatus === 'rejected'
                                          ? 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                                          : 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                                      }`}
                                    >
                                      <option value="approved">Approved</option>
                                      <option value="pending">Pending</option>
                                      <option value="rejected">Rejected</option>
                                      <option value="sold">Sold</option>
                                      <option value="rented">Rented</option>
                                    </select>
                                  </td>

                                  {/* Views */}
                                  <td className="p-3 text-center font-mono text-slate-600 dark:text-slate-400">
                                    {p.viewsCount || 0}
                                  </td>

                                  {/* Created Date */}
                                  <td className="p-3 text-[11px] text-slate-500 dark:text-slate-400">
                                    {new Date(p.createdAt || Date.now()).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                                  </td>

                                  {/* Row Actions */}
                                  <td className="p-3 text-right">
                                    <div className="flex items-center justify-end gap-1">
                                      <button
                                        onClick={() => handleOpenEdit(p)}
                                        className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                        title="Edit Listing"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </button>
                                      <a
                                        href={`/property/${p.slug || p._id}`}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                        title="View Live Listing"
                                      >
                                        <ExternalLink className="w-3.5 h-3.5" />
                                      </a>
                                      <button
                                        onClick={() => deleteProperty(p._id)}
                                        className="p-1.5 rounded text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                                        title="Delete Permanently"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>

                        {/* Empty Search Result */}
                        {filteredAndSortedProperties.length === 0 && (
                          <div className="py-16 text-center">
                            <Building2 className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">No properties matched your search</p>
                            <p className="text-[11px] text-slate-400 mt-0.5">Try clearing filter criteria or check keyword spelling</p>
                          </div>
                        )}
                      </div>

                      {/* Pagination Bar */}
                      <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                        <div className="flex items-center gap-2">
                          <span>Rows per page:</span>
                          <select
                            value={itemsPerPage}
                            onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                            className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded px-1.5 py-1 text-xs outline-none cursor-pointer"
                          >
                            <option value={10}>10</option>
                            <option value={25}>25</option>
                            <option value={50}>50</option>
                          </select>
                          <span className="hidden sm:inline">
                            • Showing {filteredAndSortedProperties.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0} to {Math.min(currentPage * itemsPerPage, filteredAndSortedProperties.length)} of {filteredAndSortedProperties.length} listings
                          </span>
                        </div>

                        {/* Pagination Controls */}
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                            disabled={currentPage === 1}
                            className="p-1.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2 font-medium text-slate-700 dark:text-slate-300">
                            Page {currentPage} of {totalPages}
                          </span>
                          <button
                            onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                            disabled={currentPage >= totalPages}
                            className="p-1.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* ═══════════════════════════════════════════════════════════════
                    TAB: MANAGE USERS
                    ═══════════════════════════════════════════════════════════════ */}
                {activeTab === 'users' && (
                  <div className="space-y-4">
                    {/* User Filters & Search */}
                    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs">
                      <div className="relative flex-1 w-full max-w-md">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input
                          type="text"
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          placeholder="Search users by name, email, or role..."
                          className="w-full pl-9 pr-8 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          value={userRoleFilter}
                          onChange={(e) => setUserRoleFilter(e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
                        >
                          <option value="all">All Roles</option>
                          <option value="user">User / Buyer</option>
                          <option value="agent">Real Estate Agent</option>
                          <option value="admin">Administrator</option>
                        </select>
                        <span className="text-xs text-slate-400">
                          {filteredUsers.length} users
                        </span>
                      </div>
                    </div>

                    {/* Users Table */}
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                          <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider text-[10px] border-b border-slate-200 dark:border-slate-800">
                            <tr>
                              <th className="p-3 min-w-[200px]">User</th>
                              <th className="p-3">Email</th>
                              <th className="p-3">Role & Access</th>
                              <th className="p-3">Account Status</th>
                              <th className="p-3">Joined Date</th>
                              <th className="p-3 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                            {filteredUsers.map((u) => (
                              <tr key={u._id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                                <td className="p-3">
                                  <div className="flex items-center gap-2.5">
                                    <div className="w-7 h-7 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 font-bold flex items-center justify-center text-xs shrink-0">
                                      {u.name ? u.name[0].toUpperCase() : 'U'}
                                    </div>
                                    <div>
                                      <p className="font-semibold text-slate-900 dark:text-white">{u.name}</p>
                                      <p className="text-[10px] text-slate-400 font-mono">{u._id.slice(-6)}</p>
                                    </div>
                                  </div>
                                </td>
                                <td className="p-3 font-mono text-slate-600 dark:text-slate-400">
                                  {u.email}
                                </td>
                                <td className="p-3">
                                  <select
                                    value={u.role || 'user'}
                                    onChange={(e) => updateUser(u._id, { role: e.target.value })}
                                    className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-medium outline-none cursor-pointer"
                                  >
                                    <option value="user">User</option>
                                    <option value="agent">Agent</option>
                                    <option value="admin">Admin</option>
                                  </select>
                                </td>
                                <td className="p-3">
                                  <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                    u.isActive !== false
                                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                                  }`}>
                                    {u.isActive !== false ? 'Active' : 'Disabled'}
                                  </span>
                                </td>
                                <td className="p-3 text-slate-400 text-[11px]">
                                  {new Date(u.createdAt || Date.now()).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                                </td>
                                <td className="p-3 text-right">
                                  <button
                                    onClick={() => deleteUser(u._id)}
                                    className="p-1.5 rounded text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                                    title="Delete user permanently"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                            {filteredUsers.length === 0 && (
                              <tr>
                                <td colSpan={6} className="py-12 text-center text-xs text-slate-400">
                                  No registered users found.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* ═══════════════════════════════════════════════════════════════
                    TAB: LEADS & INQUIRIES
                    ═══════════════════════════════════════════════════════════════ */}
                {(activeTab === 'leads' || activeTab === 'inquiries') && (
                  <div className="space-y-4">
                    {/* Filter Toolbar */}
                    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs">
                      <div className="relative flex-1 w-full max-w-md">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input
                          type="text"
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          placeholder="Search inquiries by customer, email, phone, or property..."
                          className="w-full pl-9 pr-8 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          value={inquiryStatusFilter}
                          onChange={(e) => setInquiryStatusFilter(e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
                        >
                          <option value="all">Status: All</option>
                          <option value="New">New</option>
                          <option value="Contacted">Contacted</option>
                          <option value="Interested">Interested</option>
                          <option value="Site Visit Scheduled">Site Visit Scheduled</option>
                          <option value="Closed">Closed</option>
                        </select>
                        <span className="text-xs text-slate-400">
                          {filteredInquiries.length} leads
                        </span>
                      </div>
                    </div>

                    {/* Inquiries Cards/Table */}
                    <div className="grid gap-3">
                      {filteredInquiries.map((inq) => (
                        <div key={inq._id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                            <div>
                              <div className="flex items-center gap-2">
                                <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                                  {inq.property?.title || 'General Real Estate Inquiry'}
                                </h4>
                                {inq.property?.price && (
                                  <span className="text-[11px] font-mono text-blue-600 dark:text-blue-400 font-semibold">
                                    ₹{Number(inq.property.price).toLocaleString('en-IN')}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                Client: <span className="text-slate-800 dark:text-slate-200 font-medium">{inq.customer?.name || 'Customer'}</span>
                                {inq.customer?.email && ` • ${inq.customer.email}`}
                                {inq.customer?.phone && ` • 📞 ${inq.customer.phone}`}
                              </p>
                            </div>

                            <div className="flex items-center gap-2 self-start">
                              <select
                                value={inq.status || 'New'}
                                onChange={(e) => updateInquiryStatus(inq._id, e.target.value)}
                                className={`text-[11px] font-semibold px-2.5 py-1 rounded border outline-none cursor-pointer ${
                                  inq.status === 'New' 
                                    ? 'border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300' 
                                    : inq.status === 'Closed'
                                    ? 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                                    : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                <option value="New">New</option>
                                <option value="Contacted">Contacted</option>
                                <option value="Interested">Interested</option>
                                <option value="Site Visit Scheduled">Site Visit Scheduled</option>
                                <option value="Closed">Closed</option>
                              </select>
                            </div>
                          </div>

                          {/* Message Body */}
                          <div className="mt-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 italic">
                            "{inq.message || 'No specific note provided'}"
                          </div>

                          <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
                            <span>Assigned Agent: <span className="font-medium text-slate-600 dark:text-slate-300">{inq.assignedAgent?.name || 'Unassigned'}</span></span>
                            <span>{new Date(inq.createdAt || Date.now()).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                        </div>
                      ))}
                      {filteredInquiries.length === 0 && (
                        <div className="py-16 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50">
                          <MessageSquare className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">No inquiries found</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">Customer messages and leads will appear here</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* ═══════════════════════════════════════════════════════════════
                    TAB: SITE VISITS
                    ═══════════════════════════════════════════════════════════════ */}
                {activeTab === 'visits' && (
                  <div className="space-y-4">
                    {/* Visits Toolbar */}
                    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs">
                      <div className="relative flex-1 w-full max-w-md">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input
                          type="text"
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          placeholder="Search visits by customer, phone, or property..."
                          className="w-full pl-9 pr-8 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          value={visitStatusFilter}
                          onChange={(e) => setVisitStatusFilter(e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
                        >
                          <option value="all">All Visits</option>
                          <option value="Pending">Pending</option>
                          <option value="Approved">Approved</option>
                          <option value="Rescheduled">Rescheduled</option>
                          <option value="Completed">Completed</option>
                          <option value="Cancelled">Cancelled</option>
                        </select>
                        <span className="text-xs text-slate-400">
                          {filteredVisits.length} visits
                        </span>
                      </div>
                    </div>

                    {/* Visits Grid */}
                    <div className="grid gap-3">
                      {filteredVisits.map((v) => (
                        <div key={v._id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                                {v.property?.title || 'Property Site Tour'}
                              </h4>
                              {v.property?.location?.city && (
                                <span className="text-[11px] text-slate-400">({v.property.location.city})</span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Client: <span className="text-slate-800 dark:text-slate-200 font-medium">{v.customer?.name}</span> • 📞 {v.customer?.phone || 'No phone'}
                            </p>
                            <p className="text-[11px] text-purple-600 dark:text-purple-400 font-medium flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5" />
                              Scheduled: {v.visitDate ? new Date(v.visitDate).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Unspecified Date'}
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            <select
                              value={v.status || 'Pending'}
                              onChange={(e) => updateVisitStatus(v._id, e.target.value)}
                              className="px-2.5 py-1 rounded text-xs font-medium border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
                            >
                              <option value="Pending">Pending</option>
                              <option value="Approved">Approved</option>
                              <option value="Rescheduled">Rescheduled</option>
                              <option value="Completed">Completed</option>
                              <option value="Cancelled">Cancelled</option>
                            </select>
                          </div>
                        </div>
                      ))}
                      {filteredVisits.length === 0 && (
                        <div className="py-16 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50">
                          <Calendar className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">No site visits scheduled</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* ═══════════════════════════════════════════════════════════════
                    TAB: COMMUNITY / AGENTS
                    ═══════════════════════════════════════════════════════════════ */}
                {activeTab === 'community' && (
                  <div className="space-y-4">
                    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between shadow-xs">
                      <div>
                        <h3 className="text-xs font-semibold text-slate-900 dark:text-white">Certified Real Estate Agent Roster</h3>
                        <p className="text-[11px] text-slate-400">Manage certified brokers and listing representatives</p>
                      </div>
                      <span className="text-xs font-medium text-slate-500">
                        {users.filter(u => u.role === 'agent').length} Active Agents
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {users.filter(u => u.role === 'agent').map(agent => (
                        <div key={agent._id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs flex flex-col justify-between">
                          <div>
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 font-bold flex items-center justify-center text-sm">
                                {agent.name ? agent.name[0].toUpperCase() : 'A'}
                              </div>
                              <div className="min-w-0">
                                <h4 className="text-xs font-semibold text-slate-900 dark:text-white truncate">{agent.name}</h4>
                                <p className="text-[11px] text-slate-400 font-mono truncate">{agent.email}</p>
                              </div>
                            </div>
                            <div className="mt-3 text-[11px] space-y-1 text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800/80 pt-2">
                              <p>Role: <span className="font-medium text-slate-700 dark:text-slate-300 capitalize">Broker / Agent</span></p>
                              <p>Account: <span className="text-emerald-500 font-medium">Verified License</span></p>
                            </div>
                          </div>

                          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
                            <button
                              onClick={() => updateUser(agent._id, { role: 'user' })}
                              className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-medium cursor-pointer"
                            >
                              Demote to User
                            </button>
                            <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 font-medium">
                              Active Partner
                            </span>
                          </div>
                        </div>
                      ))}
                      {users.filter(u => u.role === 'agent').length === 0 && (
                        <div className="col-span-full py-16 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50">
                          <Users className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">No agents registered yet</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">Assign agent privileges in the Manage Users tab</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* ═══════════════════════════════════════════════════════════════
                    TAB: ANALYTICS & REPORTS (D)
                    ═══════════════════════════════════════════════════════════════ */}
                {activeTab === 'analytics' && (
                  <div className="space-y-6">
                    {/* Performance Overview Banner */}
                    <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Business Intelligence & Traffic Analytics</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Consolidated platform performance metrics across listings, leads, and visitor engagement
                        </p>
                      </div>
                      <button 
                        onClick={() => window.print()}
                        className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Print Executive Summary</span>
                      </button>
                    </div>

                    {/* Funnel & Conversion Rates */}
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                        <span className="text-xs font-medium text-slate-500">Gross Pageviews</span>
                        <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 font-mono">
                          {kpiData.totalViews.toLocaleString('en-IN')}
                        </p>
                        <span className="text-[11px] text-emerald-500 font-medium">100% Top of Funnel</span>
                      </div>

                      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                        <span className="text-xs font-medium text-slate-500">Total Inquiries</span>
                        <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 font-mono">
                          {kpiData.totalInquiries}
                        </p>
                        <span className="text-[11px] text-blue-500 font-medium">
                          {kpiData.totalViews > 0 ? ((kpiData.totalInquiries / kpiData.totalViews) * 100).toFixed(2) : 0}% Click-to-Lead
                        </span>
                      </div>

                      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                        <span className="text-xs font-medium text-slate-500">Site Visits Booked</span>
                        <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 font-mono">
                          {kpiData.totalVisits}
                        </p>
                        <span className="text-[11px] text-purple-500 font-medium">
                          {kpiData.totalInquiries > 0 ? ((kpiData.totalVisits / kpiData.totalInquiries) * 100).toFixed(1) : 0}% Inquiry-to-Tour
                        </span>
                      </div>

                      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                        <span className="text-xs font-medium text-slate-500">Catalog Conversion</span>
                        <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 font-mono">
                          {kpiData.propertiesTotal > 0 ? (kpiData.propertiesApproved / kpiData.propertiesTotal * 100).toFixed(0) : 100}%
                        </p>
                        <span className="text-[11px] text-emerald-500 font-medium">Inventory Velocity</span>
                      </div>
                    </div>

                    {/* Regional & Type Breakdown */}
                    <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                      <h4 className="text-xs font-semibold text-slate-900 dark:text-white uppercase tracking-wider">
                        Listing Inventory Segmentation
                      </h4>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                          <p className="text-slate-400 text-[10px]">Villas & Houses</p>
                          <p className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                            {properties.filter(p => p.propertyType === 'villa' || p.propertyType === 'house').length}
                          </p>
                        </div>
                        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                          <p className="text-slate-400 text-[10px]">Apartments</p>
                          <p className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                            {properties.filter(p => p.propertyType === 'apartment').length}
                          </p>
                        </div>
                        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                          <p className="text-slate-400 text-[10px]">Penthouses & Condos</p>
                          <p className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                            {properties.filter(p => p.propertyType === 'penthouse' || p.propertyType === 'condo').length}
                          </p>
                        </div>
                        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                          <p className="text-slate-400 text-[10px]">Plots & Commercial</p>
                          <p className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                            {properties.filter(p => p.propertyType === 'land' || p.propertyType === 'commercial').length}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* ═══════════════════════════════════════════════════════════════
                    TAB: BULK IMPORT
                    ═══════════════════════════════════════════════════════════════ */}
                {activeTab === 'import' && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs">
                    <BulkImport
                      token={token}
                      showToast={(msg) => showToast(msg.title || 'Bulk Import', msg.message, msg.type === 'error' ? 'error' : 'success')}
                      onImportComplete={() => {
                        fetchData(true);
                        setActiveTab('properties');
                      }}
                    />
                  </div>
                )}

                {/* ═══════════════════════════════════════════════════════════════
                    TAB: SETTINGS
                    ═══════════════════════════════════════════════════════════════ */}
                {activeTab === 'settings' && (
                  <div className="space-y-6 max-w-4xl">
                    <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4 shadow-xs">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">System Tools & Maintenance</h3>
                      
                      {/* SEO Backfill Slugs Tool */}
                      <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                        <div>
                          <h4 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-blue-500" />
                            AI & Search Engine Slugs Generator (GEO / AEO)
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Re-indexes all existing MongoDB property listings with high-ranking keyword slugs.
                          </p>
                        </div>
                        <button
                          onClick={handleBackfillSlugs}
                          className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors shrink-0 cursor-pointer shadow-xs"
                        >
                          Re-index Slugs Now
                        </button>
                      </div>

                      {/* System Health Status */}
                      <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                        <h4 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <Database className="w-3.5 h-3.5 text-emerald-500" />
                          Platform Infrastructure Health
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                          <div className="p-2.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                            <span className="text-slate-400 text-[10px]">Database</span>
                            <p className="text-xs font-medium text-emerald-500 flex items-center gap-1 mt-0.5">
                              <span className="w-2 h-2 rounded-full bg-emerald-500"></span> MongoDB Atlas Connected
                            </p>
                          </div>
                          <div className="p-2.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                            <span className="text-slate-400 text-[10px]">Caching Service</span>
                            <p className="text-xs font-medium text-emerald-500 flex items-center gap-1 mt-0.5">
                              <span className="w-2 h-2 rounded-full bg-emerald-500"></span> Redis Operational
                            </p>
                          </div>
                          <div className="p-2.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                            <span className="text-slate-400 text-[10px]">Media Storage</span>
                            <p className="text-xs font-medium text-blue-500 flex items-center gap-1 mt-0.5">
                              <span className="w-2 h-2 rounded-full bg-blue-500"></span> Cloudinary Active
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* OpenWA WhatsApp Gateway Card */}
                      <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <h4 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                              <MessageSquare className="w-3.5 h-3.5 text-emerald-500" />
                              OpenWA WhatsApp Gateway (Alerts &amp; AI Bot)
                            </h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              Main number: <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">{waStatus?.mainNumberMasked || '+91 95612 49096'}</span> • Status:{' '}
                              <span className={`font-semibold ${waStatus?.connected ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                                {waStatus?.connected ? 'Connected' : (waStatus?.state || 'Awaiting OpenWA host env')}
                              </span>
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={handleSendTestWhatsApp}
                            disabled={waTesting}
                            className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white keep-white text-xs font-medium transition-colors shrink-0 cursor-pointer shadow-xs"
                          >
                            {waTesting ? 'Sending...' : 'Send Test WhatsApp'}
                          </button>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-1 border-t border-slate-200 dark:border-slate-700 pt-2.5">
                          <p>Webhook URL: <code className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono">/api/v1/webhooks/openwa</code> (HMAC-SHA256 verified)</p>
                          <p>Daily pacing cap: <span className="font-mono">{waStatus?.dailySentCount ?? 0} / {waStatus?.safeDailyCap ?? 150}</span> messages</p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </main>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════
          MODAL: EDIT PROPERTY (ENTERPRISE DIALOG)
          ═══════════════════════════════════════════════════════════════ */}
      {editingProperty && (
        <div className="fixed inset-0 z-[1000] bg-slate-900/50 dark:bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-2xl relative my-8 max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900 flex items-center justify-center text-blue-600 dark:text-blue-400">
                  <Edit3 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Edit Property Listing</h3>
                  <p className="text-[11px] text-slate-400 font-mono">ID: {editingProperty._id}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingProperty(null)}
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              {/* Title */}
              <div className="space-y-1">
                <label className="text-slate-700 dark:text-slate-300 font-medium">Property Title *</label>
                <input
                  type="text"
                  required
                  value={editForm.title}
                  onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              {/* Price, Currency, Status, Property Type */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-slate-700 dark:text-slate-300 font-medium">Price (₹) *</label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={editForm.price}
                    onChange={(e) => setEditForm({ ...editForm, price: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-slate-700 dark:text-slate-300 font-medium">Listing Model</label>
                  <select
                    value={editForm.status}
                    onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none cursor-pointer"
                  >
                    <option value="for_sale">For Sale</option>
                    <option value="for_rent">For Rent</option>
                    <option value="sold">Sold</option>
                    <option value="off_market">Off Market</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-slate-700 dark:text-slate-300 font-medium">Property Type</label>
                  <select
                    value={editForm.propertyType}
                    onChange={(e) => setEditForm({ ...editForm, propertyType: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none cursor-pointer"
                  >
                    <option value="house">House</option>
                    <option value="apartment">Apartment</option>
                    <option value="villa">Villa</option>
                    <option value="condo">Condo</option>
                    <option value="penthouse">Penthouse</option>
                    <option value="land">Plot / Land</option>
                  </select>
                </div>
              </div>

              {/* Specs: Bedrooms, Bathrooms, Area */}
              <div className="grid grid-cols-1 min-[380px]:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-slate-700 dark:text-slate-300 font-medium">Bedrooms</label>
                  <input
                    type="number"
                    min="0"
                    value={editForm.bedrooms}
                    onChange={(e) => setEditForm({ ...editForm, bedrooms: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-slate-700 dark:text-slate-300 font-medium">Bathrooms</label>
                  <input
                    type="number"
                    min="0"
                    value={editForm.bathrooms}
                    onChange={(e) => setEditForm({ ...editForm, bathrooms: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-slate-700 dark:text-slate-300 font-medium">Area (Sq.Ft)</label>
                  <input
                    type="number"
                    min="0"
                    value={editForm.areaSqft}
                    onChange={(e) => setEditForm({ ...editForm, areaSqft: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Location Card */}
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5">
                <span className="text-[11px] font-semibold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-blue-500" />
                  Location Details
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-0.5">
                    <label className="text-[10px] text-slate-500">Street / Area</label>
                    <input
                      type="text"
                      value={editForm.street}
                      onChange={(e) => setEditForm({ ...editForm, street: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs"
                      placeholder="e.g. Hitech City Road"
                    />
                  </div>
                  <div className="space-y-0.5">
                    <label className="text-[10px] text-slate-500">City *</label>
                    <input
                      type="text"
                      required
                      value={editForm.city}
                      onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs"
                      placeholder="e.g. Hyderabad"
                    />
                  </div>
                  <div className="space-y-0.5">
                    <label className="text-[10px] text-slate-500">State</label>
                    <input
                      type="text"
                      value={editForm.state}
                      onChange={(e) => setEditForm({ ...editForm, state: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs"
                      placeholder="e.g. Telangana"
                    />
                  </div>
                  <div className="space-y-0.5">
                    <label className="text-[10px] text-slate-500">Pin Code</label>
                    <input
                      type="text"
                      value={editForm.zip}
                      onChange={(e) => setEditForm({ ...editForm, zip: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs"
                      placeholder="e.g. 500081"
                    />
                  </div>
                </div>
              </div>

              {/* Status & Featured */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-slate-700 dark:text-slate-300 font-medium">Approval Status</label>
                  <select
                    value={editForm.approvalStatus}
                    onChange={(e) => setEditForm({ ...editForm, approvalStatus: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none cursor-pointer"
                  >
                    <option value="approved">Approved (Live)</option>
                    <option value="pending">Pending Review</option>
                    <option value="rejected">Rejected</option>
                    <option value="sold">Sold</option>
                    <option value="rented">Rented</option>
                  </select>
                </div>

                <div className="space-y-1 flex flex-col justify-end">
                  <label className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editForm.isFeatured}
                      onChange={(e) => setEditForm({ ...editForm, isFeatured: e.target.checked })}
                      className="w-4 h-4 rounded text-blue-600 focus:ring-0"
                    />
                    <span className="text-slate-700 dark:text-slate-300 font-medium">Highlight as Featured Listing</span>
                  </label>
                </div>
              </div>

              {/* Description */}
              <div className="space-y-1">
                <label className="text-slate-700 dark:text-slate-300 font-medium">Description</label>
                <textarea
                  rows={3}
                  value={editForm.description}
                  onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none"
                  placeholder="Property specifications, amenities, architecture..."
                />
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingProperty(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdating}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium disabled:opacity-50 transition-colors shadow-xs cursor-pointer"
                >
                  {isUpdating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isUpdating ? 'Saving Changes...' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default AdminDashboardPage;
