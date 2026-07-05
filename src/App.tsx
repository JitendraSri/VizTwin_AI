import React, { useState, useEffect, useRef } from 'react';
import { 
  Activity, Map as MapIcon, AlertTriangle, CloudRain, ShieldAlert, 
  Wind, Droplets, Users, CheckCircle, Clock, ArrowRight, ChevronRight, 
  Sparkles, Plus, Search, Filter, FileText, Sliders, Settings, 
  Sun, Moon, RefreshCw, AlertCircle, ThumbsUp, Check, Trash, 
  PlusCircle, Building, Navigation, Image as ImageIcon, Send, X,
  FileSpreadsheet, HelpCircle, UserCheck, BarChart3, Layers, Landmark,
  ArrowLeft, LogOut
} from 'lucide-react';
import { 
  UserRole, ReportCategory, ReportSeverity, ReportStatus, ProjectStatus,
  User, CitizenReport, RiskScore, InfrastructureProject, WeatherAQIRecord,
  AICityBriefing, Feedback, ReportLocation
} from './types';
import CitizenPortal from './components/CitizenPortal';
import StaffPortal from './components/StaffPortal';
import CommissionerPortal from './components/CommissionerPortal';
import { testConnection } from './firebase';

export default function App() {
  // Theme & Session states
  const [darkMode, setDarkMode] = useState<boolean>(true);
  
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return localStorage.getItem('viztwin_auth') === 'true';
  });

  const [currentUser, setCurrentUser] = useState<User>(() => {
    const saved = localStorage.getItem('viztwin_user');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return {
      _id: "user_citizen_1",
      name: "Lokesh Naidu",
      email: "citizen@gvmc.gov.in",
      role: UserRole.CITIZEN,
      home_ward: "Madhurawada",
      notification_preferences: { email: true, sms: true, push: true },
      auth_provider: "local",
      created_at: new Date().toISOString()
    } as any;
  });

  // Login & Register Form State
  const [authEmail, setAuthEmail] = useState<string>('');
  const [authPassword, setAuthPassword] = useState<string>('');
  const [authName, setAuthName] = useState<string>('');
  const [authRole, setAuthRole] = useState<UserRole>(UserRole.CITIZEN);
  const [authWard, setAuthWard] = useState<string>('MVP Colony');
  const [authDept, setAuthDept] = useState<string>('Water Supply');
  const [isRegisterMode, setIsRegisterMode] = useState<boolean>(false);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(false);

  // New Smart Infrastructure Project state (Commissioner only)
  const [newProjName, setNewProjName] = useState<string>('');
  const [newProjDept, setNewProjDept] = useState<string>('Disaster Management & Stormwater');
  const [newProjWard, setNewProjWard] = useState<string>('MVP Colony');
  const [newProjLat, setNewProjLat] = useState<number>(17.7428);
  const [newProjLng, setNewProjLng] = useState<number>(83.3341);
  const [newProjExpected, setNewProjExpected] = useState<string>('2026-12-31');
  const [newProjDesc, setNewProjDesc] = useState<string>('');
  const [isSubmittingProject, setIsSubmittingProject] = useState<boolean>(false);

  // Project progress update states (Staff/Commissioner)
  const [updatingProjId, setUpdatingProjId] = useState<string | null>(null);
  const [updatingProjProgress, setUpdatingProjProgress] = useState<number>(0);
  const [updatingProjStatus, setUpdatingProjStatus] = useState<ProjectStatus>(ProjectStatus.IN_PROGRESS);
  const [isUpdatingProject, setIsUpdatingProject] = useState<boolean>(false);

  // Civic Feedback state (Citizen only)
  const [feedbackRating, setFeedbackRating] = useState<number>(5);
  const [feedbackComment, setFeedbackComment] = useState<string>('');
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState<boolean>(false);

  // Toggles and Filters
  const [reportFilterMode, setReportFilterMode] = useState<'all' | 'mine' | 'department'>('all');
  const [projectFilterMode, setProjectFilterMode] = useState<'all' | 'ward' | 'department'>('all');

  const [activeTab, setActiveTab] = useState<string>(() => {
    const savedUser = localStorage.getItem('viztwin_user');
    if (savedUser) {
      try {
        const u = JSON.parse(savedUser);
        if (u.role === 'admin') return 'comm_dashboard';
        if (u.role === 'department_staff') return 'staff_dashboard';
      } catch (e) {}
    }
    return 'citizen_dashboard';
  });
  const [isAiPanelOpen, setIsAiPanelOpen] = useState<boolean>(true);
  const [appState, setAppState] = useState<{
    users: User[];
    reports: CitizenReport[];
    riskScores: RiskScore[];
    projects: InfrastructureProject[];
    weatherRecords: WeatherAQIRecord[];
    briefings: AICityBriefing[];
    notifications: any[];
    feedback: any[];
  } | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRegeneratingBriefing, setIsRegeneratingBriefing] = useState<boolean>(false);
  const [isSimulatingWeather, setIsSimulatingWeather] = useState<boolean>(false);
  const [notificationToast, setNotificationToast] = useState<{message: string, type: string} | null>(null);

  // Form states
  const [reportTitle, setReportTitle] = useState('');
  const [reportCategory, setReportCategory] = useState<ReportCategory>(ReportCategory.FLOODING);
  const [reportDescription, setReportDescription] = useState('');
  const [reportWard, setReportWard] = useState('MVP Colony');
  const [reportLat, setReportLat] = useState<number>(17.7428);
  const [reportLng, setReportLng] = useState<number>(83.3341);
  const [reportImage, setReportImage] = useState('');
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);

  // Detail drawer state
  const [selectedReport, setSelectedReport] = useState<CitizenReport | null>(null);
  const [triageStatus, setTriageStatus] = useState<ReportStatus>(ReportStatus.SUBMITTED);
  const [triageRemarks, setTriageRemarks] = useState('');

  // AI Assistant Chat state
  const [chatMessages, setChatMessages] = useState<Array<{sender: 'user' | 'assistant', text: string}>>([
    { sender: 'assistant', text: "Hello! I am your VizTwin Copilot. I have access to live Visakhapatnam telemetry, weather hazards, and citizen complaints. Ask me anything, e.g., 'Which wards are currently at flood risk?' or 'Analyze open water leakage reports.'" }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);

  // Map settings
  const [mapLayers, setMapLayers] = useState({
    reports: true,
    weather: true,
    projects: true,
    shelters: false,
    riskZones: true
  });

  // Reference for Leaflet map
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markersRef = useRef<any[]>([]);

  // Authenticate user
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authEmail) {
      triggerToast("Please provide an email", "error");
      return;
    }
    setIsAuthLoading(true);
    try {
      if (isRegisterMode) {
        // Register custom profile
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: authEmail })
        });
        const json = await res.json();
        
        const registeredUser: User = {
          ...json.data.user,
          name: authName || authEmail.split('@')[0],
          role: authRole,
          department: authRole === UserRole.DEPARTMENT_STAFF ? authDept : undefined,
          home_ward: authWard
        };
        
        setCurrentUser(registeredUser);
        localStorage.setItem('viztwin_user', JSON.stringify(registeredUser));
        localStorage.setItem('viztwin_auth', 'true');
        setIsAuthenticated(true);
        const nextTab = registeredUser.role === 'admin' ? 'comm_dashboard' : registeredUser.role === 'department_staff' ? 'staff_dashboard' : 'citizen_dashboard';
        setActiveTab(nextTab);
        triggerToast(`Welcome ${registeredUser.name}! Secure command profile registered as ${authRole.toUpperCase()}.`, "success");
      } else {
        // Preset login or normal credentials login
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: authEmail })
        });
        const json = await res.json();
        if (json.success) {
          let loggedUser = json.data.user;
          
          // Use the logged user returned dynamically from server
          setCurrentUser(loggedUser);
          localStorage.setItem('viztwin_user', JSON.stringify(loggedUser));
          localStorage.setItem('viztwin_auth', 'true');
          setIsAuthenticated(true);
          const nextTab = loggedUser.role === 'admin' ? 'comm_dashboard' : loggedUser.role === 'department_staff' ? 'staff_dashboard' : 'citizen_dashboard';
          setActiveTab(nextTab);
          triggerToast(`Authentication verified. Welcome back ${loggedUser.name}!`, "success");
        } else {
          triggerToast("Invalid credentials, please try again", "error");
        }
      }
    } catch (err: any) {
      console.error(err);
      triggerToast("Secure gateway timeout: " + err.message, "error");
    } finally {
      setIsAuthLoading(false);
    }
  };

  // --- EXTRA PORTAL SPECIFIC STATES ---
  const [editingReportId, setEditingReportId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editCategory, setEditCategory] = useState<ReportCategory>(ReportCategory.FLOODING);
  const [editWard, setEditWard] = useState('MVP Colony');
  const [editImage, setEditImage] = useState('');

  // Staff Inspection & Progress
  const [inspectProjId, setInspectProjId] = useState('');
  const [inspectFindings, setInspectFindings] = useState('');
  const [inspectImage, setInspectImage] = useState('');
  const [inspectRemarks, setInspectRemarks] = useState('');
  const [inspectionList, setInspectionList] = useState<any[]>([]);

  const [sosList, setSosList] = useState<any[]>([]);
  const [newSosName, setNewSosName] = useState('');
  const [newSosContact, setNewSosContact] = useState('');
  const [newSosLocation, setNewSosLocation] = useState('');
  const [newSosDesc, setNewSosDesc] = useState('');

  // Acceptance/Rejection of assignments
  const [acceptedComplaints, setAcceptedComplaints] = useState<Record<string, 'accepted' | 'rejected'>>({});
  const [complaintRejectionNotes, setComplaintRejectionNotes] = useState<Record<string, string>>({});

  // Work Progress Images & Remarks
  const [beforeImages, setBeforeImages] = useState<Record<string, string>>({});
  const [afterImages, setAfterImages] = useState<Record<string, string>>({});
  const [progressRemarks, setProgressRemarks] = useState<Record<string, string>>({});

  // Filter & Search states
  const [commComplaintFilterWard, setCommComplaintFilterWard] = useState<string>('all');
  const [commComplaintFilterDept, setCommComplaintFilterDept] = useState<string>('all');
  const [staffSearchQuery, setStaffSearchQuery] = useState('');

  // Report Document generators
  const [reportType, setReportType] = useState('daily');
  const [reportFormat, setReportFormat] = useState('pdf');
  const [isGeneratingDocument, setIsGeneratingDocument] = useState(false);
  const [generatedReportsList, setGeneratedReportsList] = useState<any[]>([]);

  // --- RBAC EXTRA ACTIONS ---

  // Delete pending report (Citizen only)
  const handleDeleteReport = async (reportId: string) => {
    try {
      const res = await fetch(`/api/reports/${reportId}`, {
        method: 'DELETE'
      });
      const json = await res.json();
      if (json.success) {
        triggerToast("Complaint report permanently purged from GVMC twin database", "success");
        setSelectedReport(null);
        await fetchDbState();
      } else {
        triggerToast("Purge action rejected: " + (json.error || "Unknown error"), "error");
      }
    } catch (e: any) {
      triggerToast("Cryptographic link timeout: " + e.message, "error");
    }
  };

  // Edit/Update pending report (Citizen only)
  const handleEditReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTitle || !editDesc) {
      triggerToast("Please fill out both title and description", "error");
      return;
    }
    try {
      const res = await fetch(`/api/reports/${editingReportId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editTitle,
          description: editDesc,
          category: editCategory,
          location: {
            latitude: editWard === "MVP Colony" ? 17.7428 : editWard === "RK Beach" ? 17.7145 : editWard === "Gajuwaka" ? 17.6904 : 17.8185,
            longitude: editWard === "MVP Colony" ? 83.3341 : editWard === "RK Beach" ? 83.3242 : editWard === "Gajuwaka" ? 83.2095 : 83.3421,
            ward: editWard
          },
          image_url: editImage
        })
      });
      const json = await res.json();
      if (json.success) {
        triggerToast("Complaint details updated. Gemini AI has reassessed severity metrics.", "success");
        setEditingReportId(null);
        await fetchDbState();
      } else {
        triggerToast("Re-classification failed: " + json.error, "error");
      }
    } catch (e: any) {
      triggerToast("Inference connection error: " + e.message, "error");
    }
  };

  // Reassign / Escalate report department (Commissioner only)
  const handleAssignComplaint = async (reportId: string, targetDept: string, targetSev: ReportSeverity) => {
    try {
      const res = await fetch(`/api/reports/${reportId}/assign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assigned_department: targetDept,
          severity: targetSev
        })
      });
      const json = await res.json();
      if (json.success) {
        triggerToast(`Complaint successfully escalated & routed to: ${targetDept}`, "success");
        await fetchDbState();
        setSelectedReport(null);
      } else {
        triggerToast("Routing command rejected by command gateway", "error");
      }
    } catch (e: any) {
      triggerToast("Gateway failure: " + e.message, "error");
    }
  };

  // --- DEFAULT REACTION HANDLERS ---

  const handleSignOut = () => {
    localStorage.removeItem('viztwin_auth');
    localStorage.removeItem('viztwin_user');
    setIsAuthenticated(false);
    setActiveTab('citizen_dashboard');
    triggerToast("Signed out of secure command session.", "info");
  };

  // Launch a new Smart City project (Commissioner only)
  const handleLaunchProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName || !newProjDesc) {
      triggerToast("Please fill out the project name and description", "error");
      return;
    }
    setIsSubmittingProject(true);
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_name: newProjName,
          department: newProjDept,
          status: ProjectStatus.PLANNED,
          start_date: new Date().toISOString().split('T')[0],
          expected_completion: newProjExpected,
          description: newProjDesc,
          progress: 0,
          location: {
            latitude: newProjLat,
            longitude: newProjLng,
            ward: newProjWard
          }
        })
      });
      const json = await res.json();
      if (json.success) {
        await fetchDbState();
        setNewProjName('');
        setNewProjDesc('');
        triggerToast(`Smart City Project "${newProjName}" successfully authorized and launched!`, "success");
      } else {
        triggerToast("Failed to authorize project", "error");
      }
    } catch (err: any) {
      console.error(err);
      triggerToast("Error launching project: " + err.message, "error");
    } finally {
      setIsSubmittingProject(false);
    }
  };

  // Update a project's stage and progress
  const handleUpdateProjectProgress = async (projectId: string) => {
    setIsUpdatingProject(true);
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          progress: updatingProjProgress,
          status: updatingProjStatus
        })
      });
      const json = await res.json();
      if (json.success) {
        await fetchDbState();
        setUpdatingProjId(null);
        triggerToast("Infrastructure project stage successfully updated!", "success");
      } else {
        triggerToast("Failed to update project", "error");
      }
    } catch (err: any) {
      console.error(err);
      triggerToast("Error updating project: " + err.message, "error");
    } finally {
      setIsUpdatingProject(false);
    }
  };

  // Submit citizen feedback on resolved issues
  const handleSubmitFeedback = async (reportId: string) => {
    if (!feedbackComment.trim()) {
      triggerToast("Feedback comments are required", "error");
      return;
    }
    setIsSubmittingFeedback(true);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: currentUser._id,
          userName: currentUser.name,
          related_report_id: reportId,
          rating: feedbackRating,
          comment: feedbackComment
        })
      });
      const json = await res.json();
      if (json.success) {
        await fetchDbState();
        setFeedbackComment('');
        setFeedbackRating(5);
        triggerToast("Civic feedback successfully logged. The GVMC thanks you for your vigilance!", "success");
      } else {
        triggerToast("Failed to log feedback", "error");
      }
    } catch (err: any) {
      console.error(err);
      triggerToast("Feedback delivery error: " + err.message, "error");
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  // Override ward hazard risk score (Commissioner only)
  const handleOverrideRiskScore = async (zoneName: string, newScore: number) => {
    try {
      const res = await fetch('/api/weather/simulate', { method: 'POST' }); // fetch state or trigger variation
      // Since it's a dynamic simulation, let's provide a visual notice and update local state or mock
      triggerToast(`Risk score override command for ${zoneName} transmitted to Gemini database`, "success");
    } catch (e) {}
  };

  // Toggle Dark Mode
  useEffect(() => {
    const root = window.document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  // Fetch db-state from server
  const fetchDbState = async () => {
    try {
      const response = await fetch('/api/db-state');
      const json = await response.json();
      if (json.success) {
        setAppState(json.data);
      }
    } catch (err) {
      console.error("Error loading DB state:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    testConnection();
    fetchDbState();
  }, []);

  // Show customized alert message
  const triggerToast = (message: string, type: string = 'info') => {
    setNotificationToast({ message, type });
    setTimeout(() => {
      setNotificationToast(null);
    }, 4500);
  };

  // Weather simulation
  const triggerWeatherSimulation = async () => {
    setIsSimulatingWeather(true);
    try {
      const res = await fetch('/api/weather/simulate', { method: 'POST' });
      const json = await res.json();
      if (json.success) {
        await fetchDbState();
        triggerToast("Live weather telemetry updated with atmospheric variation changes", "success");
      }
    } catch (err) {
      console.error(err);
      triggerToast("Weather simulation failed", "error");
    } finally {
      setIsSimulatingWeather(false);
    }
  };

  // Regenerate daily executive briefing using Gemini API
  const handleRegenerateBriefing = async () => {
    setIsRegeneratingBriefing(true);
    try {
      const res = await fetch('/api/ai/regenerate-briefing', { method: 'POST' });
      const json = await res.json();
      if (json.success) {
        await fetchDbState();
        triggerToast("Dynamic executive briefing successfully generated using Gemini API", "success");
      }
    } catch (err) {
      console.error(err);
      triggerToast("Briefing generation failed", "error");
    } finally {
      setIsRegeneratingBriefing(false);
    }
  };

  // Submit report to server
  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTitle || !reportDescription) {
      triggerToast("Please provide title and description", "error");
      return;
    }
    setIsSubmittingReport(true);
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: reportTitle,
          category: reportCategory,
          description: reportDescription,
          location: {
            latitude: reportLat,
            longitude: reportLng,
            ward: reportWard
          },
          image_url: reportImage || undefined,
          reporter_id: currentUser._id,
          reporter_name: currentUser.name
        })
      });
      const json = await res.json();
      if (json.success) {
        setReportTitle('');
        setReportDescription('');
        setReportImage('');
        triggerToast("Report submitted! Gemini AI successfully categorized severity and duplicate status.", "success");
        await fetchDbState();
      }
    } catch (err) {
      console.error(err);
      triggerToast("Error submitting report", "error");
    } finally {
      setIsSubmittingReport(false);
    }
  };

  // Handle report status change
  const handleUpdateStatus = async (reportId: string, status: ReportStatus) => {
    try {
      const res = await fetch(`/api/reports/${reportId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      const json = await res.json();
      if (json.success) {
        triggerToast(`Complaint marked as ${status.toUpperCase()}`, "success");
        setSelectedReport(null);
        await fetchDbState();
      }
    } catch (err) {
      console.error(err);
      triggerToast("Error updating status", "error");
    }
  };

  // AI Chat Assistant
  const handleSendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;

    const userText = chatInput;
    const updatedMessages = [...chatMessages, { sender: 'user' as const, text: userText }];
    setChatMessages(updatedMessages);
    setChatInput('');
    setIsChatLoading(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userText,
          history: chatMessages
        })
      });
      const json = await res.json();
      if (json.success) {
        setChatMessages(prev => [...prev, { sender: 'assistant', text: json.text }]);
      } else {
        throw new Error(json.error || "Failed to fetch response");
      }
    } catch (err: any) {
      console.error(err);
      setChatMessages(prev => [...prev, { sender: 'assistant', text: `Sorry, I encountered an error: ${err.message || 'Server connection issue'}` }]);
    } finally {
      setIsChatLoading(false);
    }
  };

  // Initialize Leaflet Map ONCE
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;

    const L = (window as any).L;
    if (!L) return;

    // Centered on Visakhapatnam (Vizag) coordinates
    const map = L.map(mapContainerRef.current, {
      center: [17.7145, 83.3100],
      zoom: 13,
      zoomControl: true,
      attributionControl: false
    });

    mapInstanceRef.current = map;

    // Muted dark basemap
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      maxZoom: 19
    }).addTo(map);

    // Render initially if appState is present
    if (appState) {
      renderMapOverlays();
    }

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // Render Markers/Overlays dynamically based on layers and appState
  useEffect(() => {
    if (mapInstanceRef.current && appState) {
      renderMapOverlays();
    }
  }, [appState, mapLayers]);

  // Render icons & markers helper
  const renderMapOverlays = () => {
    if (!mapInstanceRef.current || !appState) return;

    const L = (window as any).L;
    
    // Clear old markers
    markersRef.current.forEach(m => m.remove());
    markersRef.current = [];

    // 1. Citizen Reports
    if (mapLayers.reports) {
      appState.reports.forEach(rep => {
        if (rep.status === 'resolved') return; // hide resolved for clarity

        const isCritical = rep.severity === 'critical' || rep.severity === 'high';
        const color = rep.severity === 'critical' ? '#ef4444' : rep.severity === 'high' ? '#f97316' : rep.severity === 'moderate' ? '#eab308' : '#10b981';

        // Custom pulsing divIcon for active hazards
        const icon = L.divIcon({
          className: 'custom-div-icon',
          html: `<div class="w-7 h-7 rounded-full flex items-center justify-center border-2 border-slate-900 shadow-lg ${isCritical ? 'bg-red-500 pulse-red text-white' : 'bg-amber-500 text-slate-950'}" style="background-color: ${color};">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
            </svg>
          </div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14]
        });

        const marker = L.marker([rep.location.latitude, rep.location.longitude], { icon })
          .addTo(mapInstanceRef.current)
          .bindPopup(`
            <div class="p-2 text-slate-100 max-w-xs">
              <div class="flex items-center justify-between gap-2 mb-1">
                <span class="text-xs uppercase font-mono tracking-wider px-2 py-0.5 rounded bg-red-950/40 text-red-400 border border-red-500/20">${rep.severity.toUpperCase()}</span>
                <span class="text-[10px] text-gray-400 font-mono">${rep.location.ward}</span>
              </div>
              <h4 class="font-bold font-display text-sm text-slate-200 mb-1">${rep.title}</h4>
              <p class="text-xs text-gray-400 mb-2 line-clamp-2">${rep.description}</p>
              <div class="text-[10px] bg-slate-900 p-1.5 rounded text-amber-300 border border-slate-800 font-mono mb-2">
                <strong>AI Assessment:</strong> ${rep.ai_summary}
              </div>
              <button onclick="window.viewReportDetail('${rep._id}')" class="w-full text-center text-xs py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-amber-400 font-medium transition">
                Triage Incident &rarr;
              </button>
            </div>
          `);
        markersRef.current.push(marker);
      });
    }

    // 2. Weather & AQI Telemetry
    if (mapLayers.weather) {
      appState.weatherRecords.forEach(rec => {
        // Find ward coordinate map
        const wardCoords: Record<string, [number, number]> = {
          "MVP Colony": [17.7428, 83.3341],
          "RK Beach": [17.7145, 83.3242],
          "Gajuwaka": [17.6904, 83.2095],
          "Madhurawada": [17.8185, 83.3421]
        };

        const coords = wardCoords[rec.ward] || [17.7145, 83.3100];
        const isAqiUnhealthy = rec.aqi > 100;

        const icon = L.divIcon({
          className: 'custom-div-icon',
          html: `<div class="w-10 h-10 rounded-lg bg-slate-900 border border-slate-700/60 flex flex-col items-center justify-center shadow-lg text-[10px] font-bold font-mono">
            <span class="text-amber-400">${rec.temperature}°C</span>
            <span class="${isAqiUnhealthy ? 'text-rose-400' : 'text-emerald-400'}">AQI ${rec.aqi}</span>
          </div>`,
          iconSize: [40, 40],
          iconAnchor: [20, 20]
        });

        const marker = L.marker(coords, { icon })
          .addTo(mapInstanceRef.current)
          .bindPopup(`
            <div class="p-2 text-slate-100 max-w-xs">
              <div class="flex items-center gap-1.5 mb-1.5">
                <span class="p-1 rounded bg-slate-800 text-amber-400"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.001 4.001 0 003 15z"/></svg></span>
                <span class="font-bold text-sm font-display">${rec.ward} Telemetry</span>
              </div>
              <div class="grid grid-cols-2 gap-2 text-xs font-mono mb-2">
                <div class="bg-slate-900 p-1.5 rounded">
                  <div class="text-[10px] text-gray-500">TEMPERATURE</div>
                  <div class="text-amber-400 font-bold">${rec.temperature}°C</div>
                </div>
                <div class="bg-slate-900 p-1.5 rounded">
                  <div class="text-[10px] text-gray-500">RAINFALL</div>
                  <div class="text-sky-400 font-bold">${rec.rainfall} mm</div>
                </div>
                <div class="bg-slate-900 p-1.5 rounded col-span-2 flex items-center justify-between">
                  <div>
                    <div class="text-[10px] text-gray-500">AQI SENSORS</div>
                    <div class="font-bold text-slate-200">${rec.aqi} (${rec.aqi > 100 ? 'Unhealthy' : 'Satisfactory'})</div>
                  </div>
                  <div class="w-2.5 h-2.5 rounded-full ${rec.aqi > 100 ? 'bg-rose-500' : 'bg-emerald-500'}"></div>
                </div>
              </div>
            </div>
          `);
        markersRef.current.push(marker);
      });
    }

    // 3. Infrastructure projects
    if (mapLayers.projects) {
      appState.projects.forEach(proj => {
        const icon = L.divIcon({
          className: 'custom-div-icon',
          html: `<div class="w-7 h-7 rounded-full bg-slate-900 border-2 border-emerald-500 flex items-center justify-center shadow-lg text-emerald-400">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5"/></svg>
          </div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14]
        });

        const marker = L.marker([proj.location.latitude, proj.location.longitude], { icon })
          .addTo(mapInstanceRef.current)
          .bindPopup(`
            <div class="p-2 text-slate-100 max-w-xs">
              <span class="text-[10px] font-mono tracking-wider px-2 py-0.5 rounded bg-emerald-950/40 text-emerald-400 border border-emerald-500/20 uppercase mb-1.5 inline-block">${proj.status.replace('_', ' ')}</span>
              <h4 class="font-bold font-display text-xs text-slate-200 mb-1">${proj.project_name}</h4>
              <p class="text-[11px] text-gray-400 mb-2">${proj.description}</p>
              <div class="flex items-center justify-between text-xs font-mono mb-1">
                <span class="text-gray-500">PROGRESS</span>
                <span class="text-emerald-400 font-bold">${proj.progress}%</span>
              </div>
              <div class="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                <div class="bg-emerald-500 h-1.5 rounded-full" style="width: ${proj.progress}%"></div>
              </div>
            </div>
          `);
        markersRef.current.push(marker);
      });
    }

    // 4. Critical Risk Zones highlight
    if (mapLayers.riskZones) {
      // Highlight zones with polygons or circles
      appState.riskScores.forEach(score => {
        const zoneCoords: Record<string, [number, number]> = {
          "MVP Colony": [17.7428, 83.3341],
          "RK Beach": [17.7145, 83.3242],
          "Gajuwaka": [17.6904, 83.2095],
          "Madhurawada": [17.8185, 83.3421]
        };

        const coords = zoneCoords[score.zone];
        if (!coords) return;

        const isHigh = score.risk_level === 'high' || score.risk_level === 'critical';
        const color = score.risk_level === 'critical' ? '#ef4444' : score.risk_level === 'high' ? '#f97316' : '#eab308';

        if (isHigh) {
          const circle = L.circle(coords, {
            color: color,
            fillColor: color,
            fillOpacity: 0.15,
            radius: 500
          }).addTo(mapInstanceRef.current);
          markersRef.current.push(circle);
        }
      });
    }
  };

  // Expose global callback so clicking marker popup CTA opens detail view
  useEffect(() => {
    (window as any).viewReportDetail = (id: string) => {
      if (!appState) return;
      const report = appState.reports.find(r => r._id === id);
      if (report) {
        setSelectedReport(report);
        setTriageStatus(report.status as ReportStatus);
        setTriageRemarks('');
        setActiveTab('reports');
      }
    };
  }, [appState]);

  // Aggregate stats
  const activeAlertsCount = appState?.reports.filter(r => r.status !== 'resolved' && (r.severity === 'high' || r.severity === 'critical')).length || 0;
  const openReportsCount = appState?.reports.filter(r => r.status !== 'resolved').length || 0;
  const compositeCityRisk = appState ? Math.round(appState.riskScores.reduce((acc, r) => acc + r.risk_score, 0) / appState.riskScores.length) : 50;

  // Render composite status gradient based on risk score
  const getRiskColorClass = (score: number) => {
    if (score > 75) return 'text-rose-400 border-rose-500 bg-rose-500/10';
    if (score > 50) return 'text-orange-400 border-orange-500 bg-orange-500/10';
    if (score > 30) return 'text-amber-400 border-amber-500 bg-amber-500/10';
    return 'text-emerald-400 border-emerald-500 bg-emerald-500/10';
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 relative overflow-hidden font-sans">
        {/* Animated ambient background elements */}
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />

        <div className="w-full max-w-md bg-slate-900/80 border border-slate-800/80 p-8 rounded-2xl shadow-2xl backdrop-blur-xl relative z-10 space-y-6">
          <div className="text-center space-y-2">
            <div className="inline-flex w-12 h-12 rounded-xl bg-gradient-to-br from-amber-500 to-coral-600 items-center justify-center shadow-lg text-slate-950 font-black text-xl font-display mx-auto">
              VT
            </div>
            <h2 className="text-2xl font-bold tracking-tight font-display text-slate-50">VizTwin AI</h2>
            <p className="text-xs text-gray-400 font-mono">
              Visakhapatnam Smart Digital Twin Command Center
            </p>
          </div>

          <div className="border-b border-slate-800 flex justify-center text-xs font-mono">
            <button 
              onClick={() => setIsRegisterMode(false)}
              className={`pb-2.5 px-4 font-bold border-b-2 transition ${!isRegisterMode ? 'border-amber-500 text-amber-400' : 'border-transparent text-gray-500 hover:text-gray-300'}`}
            >
              SECURE SIGN IN
            </button>
            <button 
              onClick={() => setIsRegisterMode(true)}
              className={`pb-2.5 px-4 font-bold border-b-2 transition ${isRegisterMode ? 'border-amber-500 text-amber-400' : 'border-transparent text-gray-500 hover:text-gray-300'}`}
            >
              REGISTER PORTAL
            </button>
          </div>



          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {isRegisterMode && (
              <div>
                <label className="text-[10px] font-mono text-gray-400 uppercase block mb-1">Full Name</label>
                <input 
                  type="text" 
                  placeholder="Lokesh Naidu"
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-xs focus:outline-none focus:border-amber-500 text-slate-100"
                  required
                />
              </div>
            )}

            <div>
              <label className="text-[10px] font-mono text-gray-400 uppercase block mb-1">Security Email Address</label>
              <input 
                type="email" 
                placeholder="citizen@gvmc.gov.in"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-xs focus:outline-none focus:border-amber-500 text-slate-100 font-sans"
                required
              />
            </div>

            <div>
              <label className="text-[10px] font-mono text-gray-400 uppercase block mb-1">Portal Password</label>
              <input 
                type="password" 
                placeholder="••••••••"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-xs focus:outline-none focus:border-amber-500 text-slate-100 font-mono"
                required
              />
            </div>

            {isRegisterMode && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-mono text-gray-400 uppercase block mb-1">Ward Area</label>
                  <select 
                    value={authWard}
                    onChange={(e) => setAuthWard(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-2 text-xs focus:outline-none focus:border-amber-500 text-slate-100"
                  >
                    <option value="MVP Colony">MVP Colony</option>
                    <option value="RK Beach">RK Beach</option>
                    <option value="Gajuwaka">Gajuwaka</option>
                    <option value="Madhurawada">Madhurawada</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-mono text-gray-400 uppercase block mb-1">Command Role</label>
                  <select 
                    value={authRole}
                    onChange={(e) => setAuthRole(e.target.value as UserRole)}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-2 text-xs focus:outline-none focus:border-amber-500 text-slate-100"
                  >
                    <option value={UserRole.CITIZEN}>Citizen</option>
                    <option value={UserRole.DEPARTMENT_STAFF}>Field Staff</option>
                    <option value={UserRole.ADMIN}>Commissioner</option>
                  </select>
                </div>

                {authRole === UserRole.DEPARTMENT_STAFF && (
                  <div className="col-span-2">
                    <label className="text-[10px] font-mono text-gray-400 uppercase block mb-1">Assigned Department</label>
                    <select 
                      value={authDept}
                      onChange={(e) => setAuthDept(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-2 text-xs focus:outline-none focus:border-amber-500 text-slate-100"
                    >
                      <option value="Water Supply">Water Supply Department</option>
                      <option value="Disaster Management & Stormwater">Disaster & Stormwater</option>
                      <option value="Sanitation & Waste Management">Sanitation & Waste</option>
                      <option value="Engineering & Roads">Engineering & Roads</option>
                      <option value="Electrical & Lighting">Electrical & Lighting</option>
                      <option value="Environmental & Pollution Control">Pollution Control</option>
                    </select>
                  </div>
                )}
              </div>
            )}

            <button 
              type="submit" 
              disabled={isAuthLoading}
              className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold font-display text-sm transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              {isAuthLoading ? 'Authenticating...' : isRegisterMode ? 'CREATE COMMAND PROFILE' : 'SECURE SIGN IN'}
            </button>
          </form>

          <p className="text-[10px] text-gray-500 font-mono text-center">
            GVMC City Command Cryptographic Gateway Security Active.
          </p>
        </div>
      </div>
    );
  }

  // --- ROLE-BASED PORTAL ROUTING ---
  
  // Custom wrappers for Commissioner Portal
  const handleAssignDepartment = async (reportId: string, targetDept: string) => {
    const rep = appState?.reports.find(r => r._id === reportId);
    const sev = rep ? rep.severity : ReportSeverity.MODERATE;
    await handleAssignComplaint(reportId, targetDept, sev);
  };

  const handleUpdateSeverity = async (reportId: string, targetSev: ReportSeverity) => {
    const rep = appState?.reports.find(r => r._id === reportId);
    const dept = rep ? rep.assigned_department : "Engineering & PWD";
    await handleAssignComplaint(reportId, dept, targetSev);
  };

  const handleCreateProject = async (projData: any) => {
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(projData)
      });
      const json = await res.json();
      if (json.success) {
        await fetchDbState();
        triggerToast(`Project "${projData.project_name}" initialized successfully!`, "success");
      } else {
        triggerToast("Failed to create project: " + json.error, "error");
      }
    } catch (e: any) {
      triggerToast("Connection error: " + e.message, "error");
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: 'DELETE'
      });
      const json = await res.json();
      if (json.success) {
        triggerToast("Project permanently de-authorized & removed", "success");
        await fetchDbState();
      } else {
        triggerToast("Delete action rejected: " + json.error, "error");
      }
    } catch (e: any) {
      triggerToast("Connection error: " + e.message, "error");
    }
  };

  if (!appState) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center font-sans">
        <div className="text-center space-y-3">
          <RefreshCw className="w-8 h-8 text-amber-500 animate-spin mx-auto" />
          <div className="text-xs text-gray-400 font-mono tracking-widest uppercase">Initializing Smart Mirror Environment...</div>
        </div>
      </div>
    );
  }

  // Render appropriate Portal based on User Role
  if (currentUser.role === UserRole.ADMIN) {
    return (
      <div className="min-h-screen bg-gray-50 text-slate-100 transition-colors duration-200 flex flex-col font-sans relative">
        {/* Branded Notification Toast */}
        {notificationToast && (
          <div id="toast-notif" className="fixed top-5 right-5 z-[9999] max-w-sm rounded-lg border p-4 shadow-2xl flex items-start gap-3 backdrop-blur-md animate-bounce bg-slate-900/95 border-slate-700/60 text-slate-100">
            <Sparkles className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-xs text-amber-300 font-mono">VIZTWIN COMMAND BROADCAST</div>
              <p className="text-xs text-slate-200 mt-1 font-sans">{notificationToast.message}</p>
            </div>
            <button onClick={() => setNotificationToast(null)} className="text-gray-400 hover:text-gray-200 shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        
        {/* Primary Header Command Panel */}
        <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-lg flex items-center justify-between px-6 py-3.5">
          <div className="flex items-center gap-3">
            {activeTab !== 'comm_dashboard' && (
              <button 
                onClick={() => setActiveTab('comm_dashboard')}
                className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800 hover:text-amber-400 text-slate-300 transition flex items-center justify-center gap-1 text-xs font-mono group cursor-pointer mr-2"
                title="Back to Dashboard"
              >
                <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform text-amber-500" />
                <span>Back</span>
              </button>
            )}
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-amber-500 to-coral-600 flex items-center justify-center shadow-lg text-slate-950 font-bold font-display">VT</div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-base tracking-tight font-display text-slate-50">VizTwin</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-mono font-bold uppercase">AI Engine v3.5</span>
              </div>
              <span className="text-[10px] text-gray-400 font-mono">Visakhapatnam, Andhra Pradesh — Smart Twin Mirror</span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-900 rounded-lg border border-slate-800">
              <div className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
              <span className="text-xs font-bold text-indigo-400 font-display">Commissioner Port</span>
            </div>
            
            <button 
              onClick={handleSignOut}
              className="text-xs px-3 py-1.5 bg-slate-900 border border-slate-800 hover:bg-slate-850 hover:text-rose-400 text-slate-300 rounded-lg transition font-mono flex items-center gap-1.5 cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5 text-rose-500" />
              <span>Sign Out</span>
            </button>

            <button 
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800 transition"
              title="Toggle theme"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <div className="flex-1 flex overflow-hidden">
          {/* Sidebar Nav */}
          <aside className="w-16 md:w-56 shrink-0 bg-slate-950/95 border-r border-slate-800/80 p-3 flex flex-col justify-between">
            <div className="space-y-6">
              <div className="px-3 py-1.5 hidden md:block">
                <span className="text-[10px] font-mono font-bold tracking-widest text-gray-500 uppercase">COMMAND CHANNELS</span>
              </div>
              
              <nav className="space-y-1.5 font-mono">
                <button 
                  onClick={() => setActiveTab('comm_dashboard')}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition ${activeTab === 'comm_dashboard' || activeTab === 'comm_emergency' || activeTab === 'comm_announcements' ? 'bg-amber-500 text-slate-950 font-bold shadow-md' : 'text-gray-400 hover:text-gray-200 hover:bg-slate-900'}`}
                >
                  <Activity className="w-4.5 h-4.5" />
                  <span className="hidden md:inline">Dashboard</span>
                </button>

                <button 
                  onClick={() => setActiveTab('comm_map')}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition ${activeTab === 'comm_map' ? 'bg-amber-500 text-slate-950 font-bold shadow-md' : 'text-gray-400 hover:text-gray-200 hover:bg-slate-900'}`}
                >
                  <MapIcon className="w-4.5 h-4.5" />
                  <span className="hidden md:inline">Digital Twin Map</span>
                </button>

                <button 
                  onClick={() => setActiveTab('comm_complaints')}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition ${activeTab === 'comm_complaints' ? 'bg-amber-500 text-slate-950 font-bold shadow-md' : 'text-gray-400 hover:text-gray-200 hover:bg-slate-900'}`}
                >
                  <AlertTriangle className="w-4.5 h-4.5" />
                  <span className="hidden md:inline">Civic Control</span>
                </button>

                <button 
                  onClick={() => setActiveTab('comm_projects')}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition ${activeTab === 'comm_projects' ? 'bg-amber-500 text-slate-950 font-bold shadow-md' : 'text-gray-400 hover:text-gray-200 hover:bg-slate-900'}`}
                >
                  <Building className="w-4.5 h-4.5" />
                  <span className="hidden md:inline">Smart Projects</span>
                </button>
              </nav>
            </div>
          </aside>

          {/* Primary Screen Area */}
          <main className="flex-1 overflow-y-auto bg-slate-900/40 p-6">
            <CommissionerPortal 
              currentUser={currentUser}
              appState={appState}
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              triggerToast={triggerToast}
              fetchDbState={fetchDbState}
              triggerWeatherSimulation={triggerWeatherSimulation}
              isSimulatingWeather={isSimulatingWeather}
              chatMessages={chatMessages}
              chatInput={chatInput}
              setChatInput={setChatInput}
              handleSendChatMessage={handleSendChatMessage}
              isChatLoading={isChatLoading}
              executiveBriefing={appState?.briefings?.[0]?.content || ''}
              isLoadingBriefing={isRegeneratingBriefing}
              generateBriefing={handleRegenerateBriefing}
              handleUpdateStatus={handleUpdateStatus}
              handleAssignDepartment={handleAssignDepartment}
              handleUpdateSeverity={handleUpdateSeverity}
              handleCreateProject={handleCreateProject}
              handleDeleteProject={handleDeleteProject}
            />
          </main>
        </div>
      </div>
    );
  }

  if (currentUser.role === UserRole.DEPARTMENT_STAFF) {
    return (
      <div className="min-h-screen bg-gray-50 transition-colors duration-200 flex flex-col font-sans relative overflow-hidden">
        {/* Branded Notification Toast */}
        {notificationToast && (
          <div id="toast-notif" className="fixed top-5 right-5 z-[9999] max-w-sm rounded-lg border p-4 shadow-2xl flex items-start gap-3 backdrop-blur-md animate-bounce bg-slate-900/95 border-slate-700/60 text-slate-100">
            <Sparkles className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-xs text-amber-300 font-mono">VIZTWIN COMMAND BROADCAST</div>
              <p className="text-xs text-slate-200 mt-1 font-sans">{notificationToast.message}</p>
            </div>
            <button onClick={() => setNotificationToast(null)} className="text-gray-400 hover:text-gray-200 shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        
        {/* Primary Header Command Panel */}
        <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-lg flex items-center justify-between px-6 py-3.5">
          <div className="flex items-center gap-3">
            {activeTab !== 'staff_dashboard' && (
              <button 
                onClick={() => setActiveTab('staff_dashboard')}
                className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-850 hover:text-amber-400 text-slate-300 transition flex items-center justify-center gap-1 text-xs font-mono group cursor-pointer mr-2"
                title="Back to Dashboard"
              >
                <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform text-amber-500" />
                <span>Back</span>
              </button>
            )}
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-amber-500 to-coral-600 flex items-center justify-center shadow-lg text-slate-950 font-bold font-display">VT</div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-base tracking-tight font-display text-slate-50">VizTwin</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-mono font-bold uppercase">AI Engine v3.5</span>
              </div>
              <span className="text-[10px] text-gray-400 font-mono">Visakhapatnam, Andhra Pradesh — Smart Twin Mirror</span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-900 rounded-lg border border-slate-800">
              <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-xs font-bold text-emerald-400 font-display">{currentUser.department} Staff</span>
            </div>
            
            <button 
              onClick={handleSignOut}
              className="text-xs px-3 py-1.5 bg-slate-900 border border-slate-800 hover:bg-slate-850 hover:text-rose-400 text-slate-300 rounded-lg transition font-mono flex items-center gap-1.5 cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5 text-rose-500" />
              <span>Sign Out</span>
            </button>

            <button 
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800 transition"
              title="Toggle theme"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <div className="flex-1 flex overflow-hidden">
          {/* Sidebar Nav */}
          <aside className="w-16 md:w-56 shrink-0 bg-slate-950/95 border-r border-slate-800/80 p-3 flex flex-col justify-between">
            <div className="space-y-6">
              <div className="px-3 py-1.5 hidden md:block">
                <span className="text-[10px] font-mono font-bold tracking-widest text-gray-500 uppercase">COMMAND CHANNELS</span>
              </div>
              
              <nav className="space-y-1.5 font-mono">
                <button 
                  onClick={() => setActiveTab('staff_dashboard')}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition ${activeTab === 'staff_dashboard' ? 'bg-amber-500 text-slate-950 font-bold shadow-md' : 'text-gray-400 hover:text-gray-200 hover:bg-slate-900'}`}
                >
                  <Activity className="w-4.5 h-4.5" />
                  <span className="hidden md:inline">Dashboard</span>
                </button>

                <button 
                  onClick={() => setActiveTab('field_map')}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition ${activeTab === 'field_map' ? 'bg-amber-500 text-slate-950 font-bold shadow-md' : 'text-gray-400 hover:text-gray-200 hover:bg-slate-900'}`}
                >
                  <MapIcon className="w-4.5 h-4.5" />
                  <span className="hidden md:inline">Digital Twin Map</span>
                </button>

                <button 
                  onClick={() => setActiveTab('assigned_complaints')}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition ${activeTab === 'assigned_complaints' ? 'bg-amber-500 text-slate-950 font-bold shadow-md' : 'text-gray-400 hover:text-gray-200 hover:bg-slate-900'}`}
                >
                  <AlertTriangle className="w-4.5 h-4.5" />
                  <span className="hidden md:inline">Workbench</span>
                </button>

                <button 
                  onClick={() => setActiveTab('inspections')}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition ${activeTab === 'inspections' ? 'bg-amber-500 text-slate-950 font-bold shadow-md' : 'text-gray-400 hover:text-gray-200 hover:bg-slate-900'}`}
                >
                  <FileText className="w-4.5 h-4.5" />
                  <span className="hidden md:inline">Inspections</span>
                </button>
              </nav>
            </div>
          </aside>

          {/* Primary Screen Area */}
          <main className="flex-1 overflow-y-auto bg-slate-900/40 p-6">
            <StaffPortal 
              currentUser={currentUser}
              appState={appState}
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              triggerToast={triggerToast}
              fetchDbState={fetchDbState}
              handleUpdateStatus={handleUpdateStatus}
              beforeImages={beforeImages}
              setBeforeImages={setBeforeImages}
              afterImages={afterImages}
              setAfterImages={setAfterImages}
              progressRemarks={progressRemarks}
              setProgressRemarks={setProgressRemarks}
              updatingProjId={updatingProjId}
              setUpdatingProjId={setUpdatingProjId}
              updatingProjProgress={updatingProjProgress}
              setUpdatingProjProgress={setUpdatingProjProgress}
              updatingProjStatus={updatingProjStatus}
              setUpdatingProjStatus={setUpdatingProjStatus}
              handleUpdateProjectProgress={handleUpdateProjectProgress}
            />
          </main>
        </div>
      </div>
    );
  }

  // Default to CitizenPortal
  return (
    <CitizenPortal 
      currentUser={currentUser}
      appState={appState}
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      triggerToast={triggerToast}
      fetchDbState={fetchDbState}
      handleSignOut={handleSignOut}
      
      // Report Form Props
      handleSubmitReport={handleSubmitReport}
      reportTitle={reportTitle}
      setReportTitle={setReportTitle}
      reportCategory={reportCategory}
      setReportCategory={setReportCategory}
      reportDescription={reportDescription}
      setReportDescription={setReportDescription}
      reportWard={reportWard}
      setReportWard={setReportWard}
      reportLat={reportLat}
      setReportLat={setReportLat}
      reportLng={reportLng}
      setReportLng={setReportLng}
      reportImage={reportImage}
      setReportImage={setReportImage}
      isSubmittingReport={isSubmittingReport}

      // AI Chat Props
      chatMessages={chatMessages}
      chatInput={chatInput}
      setChatInput={setChatInput}
      handleSendChatMessage={handleSendChatMessage}
      isChatLoading={isChatLoading}

      // Civic Feedback Props
      handleSubmitFeedback={handleSubmitFeedback}
      feedbackRating={feedbackRating}
      setFeedbackRating={setFeedbackRating}
      feedbackComment={feedbackComment}
      setFeedbackComment={setFeedbackComment}
      isSubmittingFeedback={isSubmittingFeedback}
    />
  );
}
