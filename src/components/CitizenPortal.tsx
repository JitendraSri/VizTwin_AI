import React, { useState, useEffect, useRef } from 'react';
import { 
  Activity, Map as MapIcon, AlertTriangle, CloudRain, ShieldAlert, 
  Wind, Droplets, Users, CheckCircle, Clock, ArrowRight, ChevronRight, 
  Sparkles, Plus, Search, Filter, FileText, Sliders, Settings, 
  Sun, Moon, RefreshCw, AlertCircle, ThumbsUp, Check, Trash, 
  PlusCircle, Building, Navigation, Image as ImageIcon, Send, X,
  FileSpreadsheet, HelpCircle, UserCheck, BarChart3, Layers, Landmark,
  BellRing, Star, MapPin, Eye, Edit2, AlertOctagon, ArrowLeft, LogOut
} from 'lucide-react';
import { User, CitizenReport, ReportCategory, ReportSeverity, ReportStatus, InfrastructureProject, RiskScore } from '../types';

interface CitizenPortalProps {
  currentUser: User;
  appState: any;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  triggerToast: (msg: string, type?: string) => void;
  fetchDbState: () => Promise<void>;

  // Report Form Props
  handleSubmitReport: (e: React.FormEvent) => Promise<void>;
  reportTitle: string;
  setReportTitle: (v: string) => void;
  reportCategory: ReportCategory;
  setReportCategory: (v: ReportCategory) => void;
  reportDescription: string;
  setReportDescription: (v: string) => void;
  reportWard: string;
  setReportWard: (v: string) => void;
  reportLat: number;
  setReportLat: (v: number) => void;
  reportLng: number;
  setReportLng: (v: number) => void;
  reportImage: string;
  setReportImage: (v: string) => void;
  isSubmittingReport: boolean;

  // AI Chat Props
  chatMessages: Array<{ sender: 'user' | 'assistant'; text: string }>;
  chatInput: string;
  setChatInput: (v: string) => void;
  handleSendChatMessage: (e: React.FormEvent) => Promise<void>;
  isChatLoading: boolean;

  // Civic Feedback Props
  handleSubmitFeedback: (reportId: string) => Promise<void>;
  feedbackRating: number;
  setFeedbackRating: (v: number) => void;
  feedbackComment: string;
  setFeedbackComment: (v: string) => void;
  isSubmittingFeedback: boolean;
  handleSignOut: () => void;
}

export default function CitizenPortal({
  currentUser,
  appState,
  activeTab,
  setActiveTab,
  triggerToast,
  fetchDbState,
  handleSubmitReport,
  reportTitle,
  setReportTitle,
  reportCategory,
  setReportCategory,
  reportDescription,
  setReportDescription,
  reportWard,
  setReportWard,
  reportLat,
  setReportLat,
  reportLng,
  setReportLng,
  reportImage,
  setReportImage,
  isSubmittingReport,
  chatMessages,
  chatInput,
  setChatInput,
  handleSendChatMessage,
  isChatLoading,
  handleSubmitFeedback,
  feedbackRating,
  setFeedbackRating,
  feedbackComment,
  setFeedbackComment,
  isSubmittingFeedback,
  handleSignOut
}: CitizenPortalProps) {

  // Leaflet references
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markersRef = useRef<any[]>([]);

  // Map settings
  const [mapLayers, setMapLayers] = useState({
    reports: true,
    weather: true,
    projects: true,
    riskZones: true
  });

  // Complaint Management States
  const [selectedReportForFeedback, setSelectedReportForFeedback] = useState<CitizenReport | null>(null);
  const [editingReport, setEditingReport] = useState<CitizenReport | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCategory, setEditCategory] = useState<ReportCategory>(ReportCategory.FLOODING);
  const [editWard, setEditWard] = useState('MVP Colony');
  const [editImage, setEditImage] = useState('');
  const [isUpdatingReport, setIsUpdatingReport] = useState(false);

  // SOS Emergency states
  const [sosName, setSosName] = useState(currentUser.name);
  const [sosContact, setSosContact] = useState('');
  const [sosLocation, setSosLocation] = useState(currentUser.home_ward);
  const [sosDescription, setSosDescription] = useState('');
  const [isSendingSos, setIsSendingSos] = useState(false);
  const [localSosList, setLocalSosList] = useState<any[]>([]);

  useEffect(() => {
    fetch('/api/sos-calls')
      .then(res => res.json())
      .then(json => {
        if (json.success && json.data) {
          // Filter to only show SOS alerts submitted by this citizen
          const filtered = json.data.filter((sos: any) => sos.name === currentUser.name);
          setLocalSosList(filtered);
        }
      })
      .catch(err => console.error("Error fetching citizen SOS calls:", err));
  }, [currentUser.name]);

  // Selected report detail view
  const [viewingReportDetails, setViewingReportDetails] = useState<CitizenReport | null>(null);

  // Submitting SOS Distress Alert
  const handleTriggerSOS = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sosContact || !sosDescription) {
      triggerToast("Contact number and situation description are required for emergency dispatch", "error");
      return;
    }
    setIsSendingSos(true);
    try {
      const res = await fetch('/api/sos-calls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: sosName,
          contact: sosContact,
          location: sosLocation,
          description: sosDescription
        })
      });
      const json = await res.json();
      if (json.success) {
        setLocalSosList([json.data, ...localSosList]);
        triggerToast("CRITICAL ALERT BROADCASTED. GVMC Dispatch Team notified with GPS Lock.", "success");
        setSosDescription('');
      } else {
        triggerToast("SOS transmission failed: " + json.error, "error");
      }
    } catch (err: any) {
      triggerToast("SOS transmission failed: " + err.message, "error");
    } finally {
      setIsSendingSos(false);
    }
  };

  // Editing a pending report
  const handleStartEdit = (rep: CitizenReport) => {
    setEditingReport(rep);
    setEditTitle(rep.title);
    setEditDescription(rep.description);
    setEditCategory(rep.category as ReportCategory);
    setEditWard(rep.location.ward);
    setEditImage(rep.image_url || '');
  };

  const handleUpdateReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReport) return;
    setIsUpdatingReport(true);
    try {
      let lat = 17.7428;
      let lng = 83.3341;
      if (editWard === "RK Beach") { lat = 17.7145; lng = 83.3242; }
      else if (editWard === "Gajuwaka") { lat = 17.6904; lng = 83.2095; }
      else if (editWard === "Madhurawada") { lat = 17.8185; lng = 83.3421; }

      const res = await fetch(`/api/reports/${editingReport._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editTitle,
          description: editDescription,
          category: editCategory,
          location: {
            latitude: lat,
            longitude: lng,
            ward: editWard
          },
          image_url: editImage || undefined
        })
      });
      const json = await res.json();
      if (json.success) {
        triggerToast("Complaint details updated successfully.", "success");
        setEditingReport(null);
        await fetchDbState();
      } else {
        triggerToast(json.error || "Failed to update report", "error");
      }
    } catch (err: any) {
      triggerToast("Update error: " + err.message, "error");
    } finally {
      setIsUpdatingReport(false);
    }
  };

  // Deleting a pending report
  const handleDeleteReport = async (reportId: string) => {
    if (!window.confirm("Are you sure you want to retract/delete this complaint? This cannot be undone.")) return;
    try {
      const res = await fetch(`/api/reports/${reportId}`, {
        method: 'DELETE'
      });
      const json = await res.json();
      if (json.success) {
        triggerToast("Complaint retracted. Deleted from GVMC active log.", "success");
        if (viewingReportDetails?._id === reportId) setViewingReportDetails(null);
        await fetchDbState();
      } else {
        triggerToast(json.error || "Only pending reports in SUBMITTED state can be deleted", "error");
      }
    } catch (err: any) {
      triggerToast("Retract error: " + err.message, "error");
    }
  };

  // Render Leaflet map
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (activeTab !== 'citizen_map') return;

    const L = (window as any).L;
    if (!L) return;

    // Avoid double initialization
    if (mapInstanceRef.current) {
      mapInstanceRef.current.invalidateSize();
    } else {
      mapInstanceRef.current = L.map(mapContainerRef.current, {
        center: [17.7145, 83.3100],
        zoom: 12.5,
        zoomControl: true,
        scrollWheelZoom: true
      });

      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; OpenStreetMap contributors &copy; CARTO'
      }).addTo(mapInstanceRef.current);
    }

    const map = mapInstanceRef.current;

    // Clear old markers
    markersRef.current.forEach(m => m.remove());
    markersRef.current = [];

    // 1. Render Reports Markers
    if (mapLayers.reports && appState.reports) {
      appState.reports.forEach((rep: CitizenReport) => {
        if (!rep.location?.latitude || !rep.location?.longitude) return;

        const isMine = rep.reporter_id === currentUser._id;
        const color = rep.status === 'resolved' ? '#10B981' : rep.severity === 'critical' ? '#EF4444' : rep.severity === 'high' ? '#F97316' : '#F59E0B';

        const customHtml = `
          <div class="relative flex items-center justify-center">
            <span class="absolute inline-flex h-6 w-6 rounded-full opacity-35 animate-ping" style="background-color: ${color};"></span>
            <div class="relative w-5 h-5 rounded-full border border-slate-900 shadow-lg flex items-center justify-center text-slate-150 font-bold" style="background-color: ${color};">
              <span class="text-[9px] text-slate-950 font-black">!</span>
            </div>
          </div>
        `;

        const icon = L.divIcon({
          html: customHtml,
          className: 'custom-div-icon',
          iconSize: [24, 24],
          iconAnchor: [12, 12]
        });

        const popupContent = `
          <div class="p-2.5 font-sans min-w-[200px] text-slate-100 bg-slate-900 border border-slate-850 rounded-lg">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[9px] font-mono font-bold tracking-widest px-1.5 py-0.5 rounded uppercase ${isMine ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-slate-800 text-slate-300'}">
                ${isMine ? 'MY COMPLAINT' : 'CITIZEN REPORT'}
              </span>
              <span class="text-[10px] text-gray-400 font-mono">${rep.location.ward}</span>
            </div>
            <h4 class="font-bold text-xs mt-1.5 text-slate-250">${rep.title}</h4>
            <p class="text-[10px] text-gray-400 mt-1 line-clamp-2">${rep.description}</p>
            <div class="mt-2 text-[9px] font-mono text-gray-500 flex items-center justify-between">
              <span>Status: <strong class="text-amber-400 uppercase">${rep.status.replace('_', ' ')}</strong></span>
              <span>Severity: <strong class="text-red-400 uppercase">${rep.severity}</strong></span>
            </div>
          </div>
        `;

        const m = L.marker([rep.location.latitude, rep.location.longitude], { icon })
          .addTo(map)
          .bindPopup(popupContent);

        m.on('click', () => {
          setViewingReportDetails(rep);
        });

        markersRef.current.push(m);
      });
    }

    // 2. Render Risk Zones (Sectors Circle bounds)
    if (mapLayers.riskZones && appState.riskScores) {
      appState.riskScores.forEach((risk: any) => {
        let lat = 17.7428;
        let lng = 83.3341;
        if (risk.zone === "RK Beach") { lat = 17.7145; lng = 83.3242; }
        else if (risk.zone === "Gajuwaka") { lat = 17.6904; lng = 83.2095; }
        else if (risk.zone === "Madhurawada") { lat = 17.8185; lng = 83.3421; }

        const color = risk.risk_level === 'high' ? '#EF4444' : risk.risk_level === 'moderate' ? '#F59E0B' : '#10B981';

        const circle = L.circle([lat, lng], {
          color,
          fillColor: color,
          fillOpacity: 0.12,
          radius: 650
        }).addTo(map);

        circle.bindPopup(`
          <div class="p-2 font-sans text-slate-100 bg-slate-900 border border-slate-850 rounded-lg max-w-xs">
            <div class="font-bold text-xs flex items-center justify-between">
              <span>${risk.zone} AI Analysis</span>
              <span class="text-[10px] px-1.5 rounded font-mono font-bold" style="background-color: ${color}20; color: ${color};">${risk.risk_level.toUpperCase()}</span>
            </div>
            <div class="text-[10px] text-slate-350 mt-1 font-mono">Dynamic Risk Index: <strong>${risk.risk_score}/100</strong></div>
            <p class="text-[10px] text-gray-400 mt-1.5">${risk.prediction_summary}</p>
          </div>
        `);

        markersRef.current.push(circle);
      });
    }

    // 3. Render Infrastructure Projects
    if (mapLayers.projects && appState.projects) {
      appState.projects.forEach((proj: InfrastructureProject) => {
        if (!proj.location?.latitude || !proj.location?.longitude) return;

        const customHtml = `
          <div class="relative flex items-center justify-center">
            <div class="w-6 h-6 rounded bg-indigo-600 border border-indigo-400 shadow-2xl flex items-center justify-center text-white">
              <span class="text-[8px] font-bold">🏗️</span>
            </div>
          </div>
        `;

        const icon = L.divIcon({
          html: customHtml,
          className: 'custom-div-icon',
          iconSize: [24, 24],
          iconAnchor: [12, 12]
        });

        const popupContent = `
          <div class="p-2.5 font-sans min-w-[200px] text-slate-100 bg-slate-900 border border-slate-850 rounded-lg">
            <span class="text-[9px] font-mono bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-1.5 py-0.5 rounded uppercase">
              Smart Infrastructure
            </span>
            <h4 class="font-bold text-xs mt-1.5 text-slate-200">${proj.project_name}</h4>
            <p class="text-[10px] text-gray-400 mt-1">${proj.description}</p>
            <div class="mt-2.5 flex items-center justify-between text-[10px] font-mono text-gray-500">
              <span>Completion: <strong class="text-slate-300">${proj.progress}%</strong></span>
              <span class="text-indigo-400 uppercase font-bold">${proj.status}</span>
            </div>
          </div>
        `;

        const m = L.marker([proj.location.latitude, proj.location.longitude], { icon })
          .addTo(map)
          .bindPopup(popupContent);

        markersRef.current.push(m);
      });
    }

  }, [activeTab, mapLayers, appState]);

  // Aggregate metrics
  const myReportsCount = appState.reports?.filter((r: any) => r.reporter_id === currentUser._id).length || 0;
  const myResolvedReports = appState.reports?.filter((r: any) => r.reporter_id === currentUser._id && r.status === 'resolved') || [];

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-gray-50">
      
      {/* Tab Selector Nav Header */}
      <div className="bg-slate-950 border-b border-slate-800/80 px-6 py-2.5 flex items-center justify-between shrink-0 overflow-x-auto gap-4">
        <div className="flex items-center gap-3">
          {activeTab !== 'citizen_dashboard' && (
            <button 
              onClick={() => setActiveTab('citizen_dashboard')}
              className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-850 hover:text-amber-400 text-slate-300 transition flex items-center justify-center gap-1 text-xs font-mono group cursor-pointer"
              title="Back to Dashboard"
            >
              <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform text-amber-500" />
              <span>Back</span>
            </button>
          )}
          <div className="flex items-center gap-2">
            <Landmark className="w-5 h-5 text-amber-500" />
            <span className="font-display font-black text-sm text-slate-100 tracking-tight uppercase">Citizen Gateway</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button 
            onClick={() => setActiveTab('citizen_dashboard')}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition uppercase ${activeTab === 'citizen_dashboard' ? 'bg-amber-500 text-slate-950 shadow-md' : 'text-gray-400 hover:text-gray-200 hover:bg-slate-900'}`}
          >
            Overview
          </button>
          <button 
            onClick={() => setActiveTab('citizen_map')}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition uppercase ${activeTab === 'citizen_map' ? 'bg-amber-500 text-slate-950 shadow-md' : 'text-gray-400 hover:text-gray-200 hover:bg-slate-900'}`}
          >
            Digital Twin Map
          </button>
          <button 
            onClick={() => setActiveTab('citizen_report')}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition uppercase ${activeTab === 'citizen_report' ? 'bg-amber-500 text-slate-950 shadow-md' : 'text-gray-400 hover:text-gray-200 hover:bg-slate-900'}`}
          >
            File Complaint
          </button>
          <button 
            onClick={() => setActiveTab('citizen_myreports')}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition uppercase ${activeTab === 'citizen_myreports' ? 'bg-amber-500 text-slate-950 shadow-md' : 'text-gray-400 hover:text-gray-200 hover:bg-slate-900'}`}
          >
            My Reports ({myReportsCount})
          </button>
          <button 
            onClick={() => setActiveTab('citizen_insights')}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition uppercase ${activeTab === 'citizen_insights' ? 'bg-amber-500 text-slate-950 shadow-md' : 'text-gray-400 hover:text-gray-200 hover:bg-slate-900'}`}
          >
            Telemetry Insights
          </button>
          <button 
            onClick={() => setActiveTab('citizen_sos')}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition uppercase bg-rose-950/40 text-rose-400 border border-rose-900/40 hover:bg-rose-900/20 ${activeTab === 'citizen_sos' ? 'bg-rose-500 text-slate-950 font-bold border-rose-600' : ''}`}
          >
            Emergency SOS
          </button>
          <button 
            onClick={() => setActiveTab('citizen_copilot')}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition uppercase bg-slate-900 text-amber-400 border border-slate-800 ${activeTab === 'citizen_copilot' ? 'bg-amber-500 text-slate-950 border-amber-600' : ''}`}
          >
            AI Copilot
          </button>

          <div className="w-[1px] h-6 bg-slate-800 mx-1 hidden sm:block" />

          <button 
            onClick={handleSignOut}
            className="px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition uppercase bg-red-950/40 hover:bg-red-900/30 text-rose-400 border border-red-900/40 hover:text-rose-300 flex items-center gap-1 cursor-pointer"
            title="Sign Out"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Sign Out</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        
        {/* ==================== 1. OVERVIEW / DASHBOARD ==================== */}
        {activeTab === 'citizen_dashboard' && (
          <div className="space-y-6">
            {/* Ambient Hero Greeting card */}
            <div className="relative overflow-hidden p-6 rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-950 via-slate-950 to-slate-900">
              <div className="absolute top-0 right-0 w-80 h-80 bg-amber-500/10 blur-[100px] rounded-full pointer-events-none" />
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="text-[10px] font-mono text-emerald-400 font-bold tracking-widest uppercase">SECURE RESIDENT PORTAL ACTIVE</span>
                  </div>
                  <h1 className="text-xl md:text-2xl font-black font-display text-slate-100">Namaskar, {currentUser.name}</h1>
                  <p className="text-xs text-gray-400 max-w-xl">
                    Welcome to Visakhapatnam Smart Citizen Portal. Monitor localized ward risk index scores, stream IoT air quality telemetry, and transmit critical civic complaints directly to GVMC Emergency Response Teams.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button 
                    onClick={() => setActiveTab('citizen_report')}
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold font-display text-xs tracking-wide transition flex items-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    FILE COMPLAINT
                  </button>
                  <button 
                    onClick={() => setActiveTab('citizen_sos')}
                    className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold font-display text-xs tracking-wide transition flex items-center gap-2 cursor-pointer border border-rose-500 animate-pulse"
                  >
                    <ShieldAlert className="w-4 h-4" />
                    EMERGENCY SOS
                  </button>
                </div>
              </div>
            </div>

            {/* Micro Dashboard Widgets */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 bg-slate-950 border border-slate-850 rounded-xl flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-mono text-gray-500 uppercase">My Active Reports</span>
                  <div className="text-2xl font-black font-display text-slate-100 mt-1">
                    {appState.reports?.filter((r: any) => r.reporter_id === currentUser._id && r.status !== 'resolved').length || 0}
                  </div>
                </div>
                <div className="w-10 h-10 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
                  <AlertTriangle className="w-5 h-5" />
                </div>
              </div>

              <div className="p-4 bg-slate-950 border border-slate-850 rounded-xl flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-mono text-gray-500 uppercase">My Home Ward</span>
                  <div className="text-sm font-bold font-display text-slate-100 mt-1">{currentUser.home_ward}</div>
                </div>
                <div className="w-10 h-10 rounded-full bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
                  <MapPin className="w-5 h-5" />
                </div>
              </div>

              <div className="p-4 bg-slate-950 border border-slate-850 rounded-xl flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-mono text-gray-500 uppercase">Global City Index</span>
                  <div className="text-2xl font-black font-display text-slate-100 mt-1">94%</div>
                </div>
                <div className="w-10 h-10 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                  <Activity className="w-5 h-5" />
                </div>
              </div>

              <div className="p-4 bg-slate-950 border border-slate-850 rounded-xl flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-mono text-gray-500 uppercase">Mudasarlova Storage</span>
                  <div className="text-2xl font-black font-display text-slate-100 mt-1">64%</div>
                </div>
                <div className="w-10 h-10 rounded-full bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
                  <Droplets className="w-5 h-5" />
                </div>
              </div>
            </div>

            {/* Map Mini Preview and Quick Tips */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 p-5 bg-slate-950 border border-slate-850 rounded-xl space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                  <div className="flex items-center gap-2">
                    <MapIcon className="w-4 h-4 text-amber-500" />
                    <h3 className="font-display font-bold text-sm text-slate-200">Visakhapatnam Digital Twin Mirror</h3>
                  </div>
                  <button 
                    onClick={() => setActiveTab('citizen_map')}
                    className="text-xs font-mono text-amber-400 hover:text-amber-300 flex items-center gap-1.5"
                  >
                    LAUNCH FULL SCREEN MAP <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
                <p className="text-xs text-gray-400">
                  The spatial model maps all active community complaints, rainfall thresholds, and public infrastructure assets live. Explore risks in real-time.
                </p>
                <div className="h-44 bg-slate-900 border border-slate-800 rounded-lg flex flex-col items-center justify-center text-center p-4">
                  <Layers className="w-8 h-8 text-slate-600 mb-2" />
                  <span className="text-xs text-slate-400 font-bold">Dynamic Spatial Layers Ready</span>
                  <span className="text-[10px] text-gray-500 mt-1 font-mono">MVP Colony • RK Beach • Gajuwaka • Madhurawada</span>
                </div>
              </div>

              <div className="p-5 bg-slate-950 border border-slate-850 rounded-xl space-y-4">
                <div className="border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <BellRing className="w-4 h-4 text-rose-500" />
                    <h3 className="font-display font-bold text-sm text-slate-200">Active Broadcasters</h3>
                  </div>
                </div>
                <div className="space-y-3 max-h-56 overflow-y-auto">
                  {(appState.notifications || []).slice(0, 3).map((notif: any) => (
                    <div key={notif._id} className="p-3 bg-slate-900/60 rounded-lg border border-slate-850 flex gap-2.5 items-start">
                      <div className="w-1.5 h-1.5 rounded-full bg-red-400 shrink-0 mt-1.5 animate-pulse" />
                      <div>
                        <div className="text-[10px] text-gray-400 font-mono flex items-center gap-2">
                          <span>{new Date(notif.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                          <span className="text-rose-400 font-bold uppercase">{notif.priority}</span>
                        </div>
                        <p className="text-xs text-slate-200 font-sans mt-0.5 font-medium leading-relaxed">{notif.message}</p>
                      </div>
                    </div>
                  ))}
                  {(!appState.notifications || appState.notifications.length === 0) && (
                    <div className="text-center text-xs text-gray-500 font-mono py-6">No emergency broadcasts today.</div>
                  )}
                </div>
              </div>
            </div>

            {/* My Active Reports Quick Feed */}
            <div className="p-5 bg-slate-950 border border-slate-850 rounded-xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="font-display font-bold text-sm text-slate-200">Track My Personal Civic Reports</h3>
                <button onClick={() => setActiveTab('citizen_myreports')} className="text-xs font-mono text-amber-400 hover:text-amber-300">
                  VIEW ALL {myReportsCount} REPORTS
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(appState.reports || [])
                  .filter((r: any) => r.reporter_id === currentUser._id)
                  .slice(0, 4)
                  .map((rep: CitizenReport) => (
                    <div key={rep._id} className="p-4 bg-slate-900/60 rounded-xl border border-slate-850 flex gap-3 hover:border-slate-750 transition">
                      {rep.image_url && (
                        <img src={rep.image_url} alt="evidence" className="w-20 h-20 object-cover rounded-lg shrink-0 border border-slate-800" />
                      )}
                      <div className="flex-1 space-y-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className={`text-[9px] font-mono px-2 py-0.5 rounded border uppercase ${
                            rep.severity === 'critical' ? 'bg-red-950 text-red-400 border-red-500/20' : 
                            rep.severity === 'high' ? 'bg-orange-950 text-orange-400 border-orange-500/20' :
                            'bg-amber-950 text-amber-400 border-amber-500/20'
                          }`}>
                            {rep.severity}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">{rep.location.ward}</span>
                        </div>
                        <h4 className="font-bold text-xs text-slate-200 truncate">{rep.title}</h4>
                        <p className="text-[11px] text-gray-400 line-clamp-1">{rep.description}</p>
                        <div className="flex items-center justify-between pt-1 border-t border-slate-800/40 text-[10px] font-mono text-gray-500">
                          <span>Status: <strong className="text-amber-400 uppercase">{rep.status.replace('_', ' ')}</strong></span>
                          <span>{new Date(rep.timestamps.created_at).toLocaleDateString()}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                {myReportsCount === 0 && (
                  <div className="col-span-2 text-center text-xs text-gray-500 font-mono py-8">
                    You have not submitted any complaints yet. Use the "File Complaint" channel to report community issues.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== 2. DIGITAL TWIN MAP ==================== */}
        {activeTab === 'citizen_map' && (
          <div className="space-y-4 h-full flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950 p-4 rounded-xl border border-slate-850 shrink-0">
              <div className="space-y-0.5">
                <h3 className="font-display font-bold text-sm text-slate-200">Interactive Digital Twin GIS</h3>
                <p className="text-xs text-gray-400">Map includes real-time sensor streams, coastal risk circles, and municipal engineering project sites.</p>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-slate-300">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={mapLayers.reports} onChange={() => setMapLayers(p => ({ ...p, reports: !p.reports }))} className="accent-amber-500" />
                  <span>Complaints</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={mapLayers.riskZones} onChange={() => setMapLayers(p => ({ ...p, riskZones: !p.riskZones }))} className="accent-amber-500" />
                  <span>AI Risk Zones</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={mapLayers.projects} onChange={() => setMapLayers(p => ({ ...p, projects: !p.projects }))} className="accent-amber-500" />
                  <span>Projects</span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1 min-h-0">
              {/* Map Container */}
              <div className="lg:col-span-2 relative border border-slate-850 rounded-xl overflow-hidden bg-slate-950 min-h-[400px] flex flex-col">
                <div ref={mapContainerRef} className="w-full flex-1 z-10" />
                <div className="absolute bottom-4 left-4 z-20 bg-slate-950/95 border border-slate-800 p-2.5 rounded-lg shadow-2xl space-y-1.5 max-w-[150px] text-[10px] font-mono">
                  <div className="font-bold text-gray-400 border-b border-slate-850 pb-1">LEGEND</div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-red-500" />
                    <span>Critical Severity</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-orange-500" />
                    <span>High Severity</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                    <span>Moderate Severity</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded bg-indigo-600" />
                    <span>GVMC Project</span>
                  </div>
                </div>
              </div>

              {/* Selection Detailed Panel */}
              <div className="p-5 bg-slate-950 border border-slate-850 rounded-xl overflow-y-auto max-h-[600px] space-y-5">
                <h3 className="font-display font-bold text-sm text-slate-200 border-b border-slate-850 pb-2">Marker Triage Detail</h3>
                
                {viewingReportDetails ? (
                  <div className="space-y-4">
                    {viewingReportDetails.image_url && (
                      <img src={viewingReportDetails.image_url} alt="incident" className="w-full h-36 object-cover rounded-lg border border-slate-800" />
                    )}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[9px] font-mono px-2 py-0.5 rounded border uppercase ${
                          viewingReportDetails.severity === 'critical' ? 'bg-red-950 text-red-400 border-red-500/20 font-bold' : 'bg-slate-800 text-slate-300'
                        }`}>
                          {viewingReportDetails.severity.toUpperCase()}
                        </span>
                        <span className="text-xs text-gray-400 font-mono font-bold">{viewingReportDetails.location.ward}</span>
                      </div>

                      <h4 className="font-bold text-sm text-slate-250 font-display leading-tight">{viewingReportDetails.title}</h4>
                      <p className="text-xs text-gray-400 leading-relaxed">{viewingReportDetails.description}</p>
                    </div>

                    <div className="p-3 bg-slate-900/80 rounded-lg border border-slate-850 space-y-2 font-mono text-[11px]">
                      <div className="flex items-center gap-1.5 text-amber-400 font-bold">
                        <Sparkles className="w-4 h-4" />
                        <span>AI EVALUATION STATUS</span>
                      </div>
                      <p className="text-slate-300 leading-relaxed text-[10px]">{viewingReportDetails.ai_summary}</p>
                      {viewingReportDetails.duplicate_of && (
                        <div className="text-[10px] text-red-400 font-bold border border-red-900/30 bg-red-950/20 p-1 rounded">
                          ⚠️ Possible Duplicate identified of: {viewingReportDetails.duplicate_of}
                        </div>
                      )}
                    </div>

                    <div className="border-t border-slate-850 pt-3 space-y-1.5 text-xs font-mono">
                      <div className="flex justify-between">
                        <span className="text-gray-500">Department:</span>
                        <span className="text-slate-300 font-bold">{viewingReportDetails.assigned_department || 'Unassigned'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Status:</span>
                        <span className="text-amber-400 uppercase font-bold">{viewingReportDetails.status.replace('_', ' ')}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Submitted On:</span>
                        <span className="text-slate-400">{new Date(viewingReportDetails.timestamps.created_at).toLocaleDateString()}</span>
                      </div>
                    </div>

                    {viewingReportDetails.reporter_id === currentUser._id && (
                      <div className="flex gap-2 pt-2">
                        {viewingReportDetails.status === 'submitted' && (
                          <>
                            <button 
                              onClick={() => {
                                handleStartEdit(viewingReportDetails);
                                setActiveTab('citizen_myreports');
                              }}
                              className="flex-1 py-1.5 rounded bg-slate-900 hover:bg-slate-850 text-slate-200 text-xs font-mono font-bold flex items-center justify-center gap-1.5 border border-slate-800"
                            >
                              <Edit2 className="w-3.5 h-3.5 text-amber-500" />
                              Edit
                            </button>
                            <button 
                              onClick={() => handleDeleteReport(viewingReportDetails._id)}
                              className="flex-1 py-1.5 rounded bg-rose-950/20 hover:bg-rose-950/40 text-rose-400 text-xs font-mono font-bold flex items-center justify-center gap-1.5 border border-rose-900/30"
                            >
                              <Trash className="w-3.5 h-3.5" />
                              Retract
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center text-xs text-gray-500 font-mono py-12 flex flex-col items-center justify-center space-y-2">
                    <Navigation className="w-8 h-8 text-slate-700 animate-pulse" />
                    <span>No marker selected.</span>
                    <span className="max-w-[180px] text-[10px] text-gray-600">Click any complaint marker or circle zone on the Digital Twin Map to load real-time state.</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== 3. FILE COMPLAINT ==================== */}
        {activeTab === 'citizen_report' && (
          <div className="max-w-2xl mx-auto p-6 bg-slate-950 border border-slate-850 rounded-2xl space-y-5">
            <div className="border-b border-slate-800 pb-3 flex items-center gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
              <div>
                <h2 className="font-display font-black text-base text-slate-150 uppercase tracking-tight">TRANSMIT SECURE CIVIC COMPLAINT</h2>
                <p className="text-[11px] text-gray-400">Gemini AI models automatically classify reports to determine threat priority and check for duplicates.</p>
              </div>
            </div>

            <form onSubmit={handleSubmitReport} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="text-[10px] font-mono text-gray-400 uppercase tracking-wider block">Incident Heading</label>
                <input 
                  type="text" 
                  placeholder="e.g. Major water pipeline leakage near MVP Sector-4 junction"
                  value={reportTitle}
                  onChange={(e) => setReportTitle(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-amber-500 font-sans text-xs"
                  required
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-gray-400 uppercase block">Category Focus</label>
                  <select 
                    value={reportCategory}
                    onChange={(e) => setReportCategory(e.target.value as ReportCategory)}
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-amber-500 font-sans"
                  >
                    <option value={ReportCategory.FLOODING}>Flooding & Stormwater Waterlogging</option>
                    <option value={ReportCategory.WATER_LEAKAGE}>Water Supply & Pipe Leakages</option>
                    <option value={ReportCategory.STREETLIGHT}>Streetlight Failures & Dark Zones</option>
                    <option value={ReportCategory.GARBAGE}>Uncollected Garbage & Waste Accumulation</option>
                    <option value={ReportCategory.ROAD_DAMAGE}>Road Cracks, Potholes & Pavement Collapses</option>
                    <option value={ReportCategory.POLLUTION}>Pollution Hazards & Environmental Offenses</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-gray-400 uppercase block">GVMC Ward Area</label>
                  <select 
                    value={reportWard}
                    onChange={(e) => {
                      const w = e.target.value;
                      setReportWard(w);
                      if (w === "MVP Colony") { setReportLat(17.7428); setReportLng(83.3341); }
                      else if (w === "RK Beach") { setReportLat(17.7145); setReportLng(83.3242); }
                      else if (w === "Gajuwaka") { setReportLat(17.6904); setReportLng(83.2095); }
                      else if (w === "Madhurawada") { setReportLat(17.8185); setReportLng(83.3421); }
                    }}
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-amber-500"
                  >
                    <option value="MVP Colony">MVP Colony</option>
                    <option value="RK Beach">RK Beach</option>
                    <option value="Gajuwaka">Gajuwaka</option>
                    <option value="Madhurawada">Madhurawada</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-gray-400 uppercase block">Latitude Coordinate</label>
                  <input 
                    type="number" 
                    step="0.0001"
                    value={reportLat}
                    onChange={(e) => setReportLat(parseFloat(e.target.value))}
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 font-mono text-xs focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-gray-400 uppercase block">Longitude Coordinate</label>
                  <input 
                    type="number" 
                    step="0.0001"
                    value={reportLng}
                    onChange={(e) => setReportLng(parseFloat(e.target.value))}
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 font-mono text-xs focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-mono text-gray-400 uppercase block">Comprehensive Description</label>
                <textarea 
                  rows={4}
                  placeholder="Provide precise location, landmarks, size or scale of leakage/flooding, and risk to local homes or motorists..."
                  value={reportDescription}
                  onChange={(e) => setReportDescription(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-amber-500 font-sans text-xs"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-mono text-gray-400 uppercase block">Photo Evidence Url (Optional)</label>
                <input 
                  type="text" 
                  placeholder="https://images.unsplash.com/photo-..."
                  value={reportImage}
                  onChange={(e) => setReportImage(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-amber-500 font-sans text-xs"
                />
              </div>

              <button 
                type="submit" 
                disabled={isSubmittingReport}
                className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:bg-slate-800 text-slate-950 font-bold font-display text-xs tracking-wider transition uppercase flex items-center justify-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                {isSubmittingReport ? 'AI Model Running Inference & Evaluation...' : 'Transmit Complaint to Gemini AI'}
              </button>
            </form>
          </div>
        )}

        {/* ==================== 4. MY REPORTS TAB ==================== */}
        {activeTab === 'citizen_myreports' && (
          <div className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <h2 className="font-display font-black text-base text-slate-150 uppercase tracking-tight">Personal Active Log</h2>
                <p className="text-xs text-gray-400">View, update, or retract filed complaints. Rate resolution quality once resolved.</p>
              </div>
              <button 
                onClick={() => {
                  setReportTitle('');
                  setReportDescription('');
                  setActiveTab('citizen_report');
                }}
                className="px-3.5 py-1.5 rounded bg-amber-500 text-slate-950 font-bold font-display text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> FILE NEW COMPLAINT
              </button>
            </div>

            {/* Editing Section overlay */}
            {editingReport && (
              <div className="p-5 bg-slate-950 border border-amber-500/40 rounded-xl space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <div className="flex items-center gap-2">
                    <Edit2 className="w-4 h-4 text-amber-500" />
                    <h3 className="text-sm font-bold font-display text-amber-400 uppercase">Edit Complaint #{editingReport._id}</h3>
                  </div>
                  <button onClick={() => setEditingReport(null)} className="text-gray-400 hover:text-gray-200">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleUpdateReportSubmit} className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[10px] font-mono text-gray-400 uppercase">Title</label>
                      <input 
                        type="text" 
                        value={editTitle} 
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-slate-100"
                        required 
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-mono text-gray-400 uppercase">Ward Zone</label>
                      <select 
                        value={editWard} 
                        onChange={(e) => setEditWard(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-slate-100"
                      >
                        <option value="MVP Colony">MVP Colony</option>
                        <option value="RK Beach">RK Beach</option>
                        <option value="Gajuwaka">Gajuwaka</option>
                        <option value="Madhurawada">Madhurawada</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-gray-400 uppercase">Detailed Description</label>
                    <textarea 
                      rows={3} 
                      value={editDescription} 
                      onChange={(e) => setEditDescription(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-slate-100"
                      required 
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-gray-400 uppercase">Photo link</label>
                    <input 
                      type="text" 
                      value={editImage} 
                      onChange={(e) => setEditImage(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-slate-100"
                    />
                  </div>

                  <div className="flex gap-2">
                    <button 
                      type="submit" 
                      disabled={isUpdatingReport}
                      className="px-4 py-2 rounded bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold"
                    >
                      {isUpdatingReport ? 'Saving...' : 'SAVE MODIFICATIONS'}
                    </button>
                    <button 
                      type="button" 
                      onClick={() => setEditingReport(null)}
                      className="px-4 py-2 rounded bg-slate-900 text-slate-300 hover:bg-slate-850"
                    >
                      CANCEL
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* List of my reports */}
            <div className="space-y-4">
              {(appState.reports || [])
                .filter((r: any) => r.reporter_id === currentUser._id)
                .map((rep: CitizenReport) => {
                  const hasFeedbackGiven = appState.feedback?.some((f: any) => f.related_report_id === rep._id);

                  return (
                    <div key={rep._id} className="p-5 bg-slate-950 border border-slate-850 rounded-xl space-y-4">
                      <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                        <div className="flex gap-3 items-start">
                          {rep.image_url && (
                            <img src={rep.image_url} alt="incident" className="w-16 h-16 object-cover rounded-lg shrink-0 border border-slate-800" />
                          )}
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className={`text-[9px] font-mono px-2 py-0.5 rounded border uppercase ${
                                rep.severity === 'critical' ? 'bg-red-950 text-red-400 border-red-500/20' : 'bg-slate-800 text-slate-300'
                              }`}>
                                {rep.severity}
                              </span>
                              <span className="text-xs text-gray-400 font-mono">{rep.location.ward}</span>
                            </div>
                            <h3 className="font-bold text-sm text-slate-200">{rep.title}</h3>
                            <p className="text-xs text-gray-400 line-clamp-2 max-w-2xl">{rep.description}</p>
                          </div>
                        </div>

                        <div className="text-right flex md:flex-col items-center md:items-end justify-between gap-1">
                          <span className={`px-2.5 py-1 rounded text-xs font-mono font-bold uppercase tracking-wider ${
                            rep.status === 'resolved' ? 'bg-emerald-950 text-emerald-400 border border-emerald-900' :
                            rep.status === 'in_progress' ? 'bg-sky-950 text-sky-400 border border-sky-900' :
                            'bg-slate-900 text-amber-400 border border-slate-800'
                          }`}>
                            {rep.status.replace('_', ' ')}
                          </span>
                          <span className="text-[10px] text-gray-500 font-mono mt-1">{new Date(rep.timestamps.created_at).toLocaleDateString()}</span>
                        </div>
                      </div>

                      {/* AI Briefing section */}
                      <div className="p-3 bg-slate-900/60 rounded-lg border border-slate-850 text-xs flex gap-2.5">
                        <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        <div>
                          <strong className="text-amber-300 font-mono block text-[10px] mb-0.5">GEMINI AI RECONNAISSANCE ANALYSIS:</strong>
                          <p className="text-slate-300 leading-relaxed text-[11px]">{rep.ai_summary}</p>
                        </div>
                      </div>

                      {/* Actions row: edit/delete or rate feedback */}
                      <div className="pt-3 border-t border-slate-850 flex flex-wrap items-center justify-between gap-3">
                        <div className="text-[11px] font-mono text-gray-500">
                          Assigned GVMC Department: <strong className="text-slate-300">{rep.assigned_department || 'Unassigned'}</strong>
                        </div>

                        <div className="flex items-center gap-2">
                          {rep.status === 'submitted' && (
                            <>
                              <button 
                                onClick={() => handleStartEdit(rep)}
                                className="px-3 py-1 rounded bg-slate-900 hover:bg-slate-850 text-slate-200 text-xs font-mono font-bold flex items-center gap-1.5 border border-slate-800 cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5 text-amber-500" /> EDIT
                              </button>
                              <button 
                                onClick={() => handleDeleteReport(rep._id)}
                                className="px-3 py-1 rounded bg-rose-950/20 hover:bg-rose-950/40 text-rose-400 text-xs font-mono font-bold flex items-center gap-1.5 border border-rose-900/30 cursor-pointer"
                              >
                                <Trash className="w-3.5 h-3.5" /> RETRACT
                              </button>
                            </>
                          )}

                          {rep.status === 'resolved' && (
                            <div className="flex items-center gap-3">
                              {hasFeedbackGiven ? (
                                <span className="text-xs font-mono text-emerald-400 font-bold flex items-center gap-1">
                                  <CheckCircle className="w-3.5 h-3.5" /> FEEDBACK REGISTERED
                                </span>
                              ) : (
                                <button 
                                  onClick={() => setSelectedReportForFeedback(rep)}
                                  className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                                >
                                  <ThumbsUp className="w-3.5 h-3.5" /> SUBMIT CIVIC SATISFACTION RATING
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Inline Feedback Box overlay */}
                      {selectedReportForFeedback?._id === rep._id && (
                        <div className="p-4 bg-slate-900 border border-emerald-500/30 rounded-lg space-y-3">
                          <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                            <span className="text-xs font-bold text-emerald-400 font-mono">RATE GVMC RESOLUTION QUALITY</span>
                            <button onClick={() => setSelectedReportForFeedback(null)} className="text-gray-400 hover:text-gray-200">
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs text-slate-400 font-mono">Civic Score:</span>
                            {[1, 2, 3, 4, 5].map(star => (
                              <button 
                                key={star} 
                                type="button"
                                onClick={() => setFeedbackRating(star)} 
                                className="text-amber-400 hover:scale-110 transition"
                              >
                                <Star className={`w-5 h-5 ${feedbackRating >= star ? 'fill-amber-400' : 'text-gray-600'}`} />
                              </button>
                            ))}
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-mono text-gray-500 uppercase block">Citizen remarks</label>
                            <textarea 
                              rows={2}
                              value={feedbackComment}
                              onChange={(e) => setFeedbackComment(e.target.value)}
                              placeholder="Describe your satisfaction with response speed, engineering quality, or communication cleanliness..."
                              className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-100"
                              required
                            />
                          </div>
                          <button 
                            type="button"
                            disabled={isSubmittingFeedback}
                            onClick={async () => {
                              await handleSubmitFeedback(rep._id);
                              setSelectedReportForFeedback(null);
                            }}
                            className="px-4 py-2 rounded bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-xs tracking-wider transition"
                          >
                            {isSubmittingFeedback ? 'Logging...' : 'LOG RESPONSE SATISFACTION'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              {myReportsCount === 0 && (
                <div className="text-center text-xs text-gray-500 font-mono py-12 border border-slate-850 rounded-xl bg-slate-950">
                  No registered incidents found under command profile citizen ID.
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== 5. ENVIRONMENTAL TELEMETRY & INSIGHTS ==================== */}
        {activeTab === 'citizen_insights' && (
          <div className="space-y-6">
            <div className="border-b border-slate-800 pb-3">
              <h2 className="font-display font-black text-base text-slate-150 uppercase tracking-tight">IoT Sensor Streams</h2>
              <p className="text-xs text-gray-400 font-mono">Visakhapatnam high-density telemetry records by city department grids.</p>
            </div>

            {/* Environmental Weather and AQI Grids */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {(appState.weatherRecords || []).map((wea: any) => (
                <div key={wea._id} className="p-4 bg-slate-950 border border-slate-850 rounded-xl space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <span className="font-bold text-xs text-slate-200">{wea.ward}</span>
                    <span className={`text-[10px] px-1.5 rounded font-mono font-bold ${
                      wea.aqi > 100 ? 'bg-red-950 text-red-400 border border-red-900/30' : 
                      wea.aqi > 50 ? 'bg-amber-950 text-amber-400 border border-amber-900/30' : 
                      'bg-emerald-950 text-emerald-400 border border-emerald-900/30'
                    }`}>
                      AQI {wea.aqi}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                    <div className="bg-slate-900 p-2 rounded">
                      <span className="text-[10px] text-gray-500 block uppercase">Temperature</span>
                      <strong className="text-slate-350 text-sm">{wea.temperature}°C</strong>
                    </div>
                    <div className="bg-slate-900 p-2 rounded">
                      <span className="text-[10px] text-gray-500 block uppercase">Humidity</span>
                      <strong className="text-slate-350 text-sm">{wea.humidity}%</strong>
                    </div>
                    <div className="bg-slate-900 p-2 rounded col-span-2 flex items-center justify-between">
                      <div>
                        <span className="text-[10px] text-gray-500 block uppercase">Precipitation Rain</span>
                        <strong className="text-slate-350">{wea.rainfall} mm/hr</strong>
                      </div>
                      <CloudRain className="w-4 h-4 text-sky-400 shrink-0" />
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-slate-800/40 text-[10px] font-mono text-gray-500">
                    <div className="flex justify-between">
                      <span>PM2.5 Sensor:</span>
                      <strong className="text-slate-300">{wea.pm2_5} µg/m³</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>PM10 Sensor:</span>
                      <strong className="text-slate-300">{wea.pm10} µg/m³</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>CO Telemetry:</span>
                      <strong className="text-slate-300">{wea.co} ppm</strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Active Infrastructure Projects */}
            <div className="p-5 bg-slate-950 border border-slate-850 rounded-xl space-y-4">
              <div className="border-b border-slate-800 pb-2">
                <h3 className="font-display font-bold text-sm text-slate-200">Active Smart Infrastructure Engineering Works</h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(appState.projects || []).map((proj: InfrastructureProject) => (
                  <div key={proj._id} className="p-4 bg-slate-900/60 rounded-lg border border-slate-850 space-y-3">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <span className="text-[9px] font-mono bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-1.5 py-0.5 rounded uppercase">
                          {proj.department}
                        </span>
                        <h4 className="font-bold text-xs text-slate-200 mt-1.5">{proj.project_name}</h4>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-bold ${
                        proj.status === 'completed' ? 'bg-emerald-950 text-emerald-400' : 'bg-slate-950 text-sky-400'
                      }`}>
                        {proj.status}
                      </span>
                    </div>

                    <p className="text-xs text-gray-400 leading-relaxed">{proj.description}</p>

                    <div className="space-y-1 pt-1.5 border-t border-slate-850/40 text-xs">
                      <div className="flex justify-between font-mono text-[10px] text-gray-500">
                        <span>Physical Progress:</span>
                        <strong className="text-slate-300">{proj.progress}%</strong>
                      </div>
                      <div className="w-full bg-slate-950 h-2 rounded overflow-hidden">
                        <div className="bg-indigo-500 h-full transition-all" style={{ width: `${proj.progress}%` }} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================== 6. SOS EMERGENCY DISTRESS ==================== */}
        {activeTab === 'citizen_sos' && (
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="p-5 bg-rose-950/20 border border-rose-900/40 rounded-xl flex items-start gap-3.5">
              <AlertOctagon className="w-6 h-6 text-rose-500 shrink-0 mt-0.5 animate-pulse" />
              <div className="space-y-1">
                <h2 className="font-display font-black text-sm text-rose-400 uppercase tracking-tight">GVMC EMERGENCY RESPONSE PORTAL</h2>
                <p className="text-xs text-gray-400 leading-relaxed">
                  Only use this portal to broadcast direct life-safety distress alarms. Logging a rescue ticket pins your coordinates on the Emergency Command Center.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
              {/* Distress submission */}
              <div className="md:col-span-2 p-5 bg-slate-950 border border-slate-850 rounded-xl space-y-4">
                <h3 className="font-display font-bold text-sm text-slate-250 border-b border-slate-850 pb-2 flex items-center gap-2 text-rose-500">
                  <ShieldAlert className="w-4 h-4 animate-bounce" />
                  TRIGGER GPS RESCUE LOCK
                </h3>

                <form onSubmit={handleTriggerSOS} className="space-y-4 text-xs">
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-gray-400 uppercase">Contact Phone Number</label>
                    <input 
                      type="text" 
                      placeholder="+91 94401 XXXXX"
                      value={sosContact}
                      onChange={(e) => setSosContact(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-slate-100 font-mono focus:border-rose-500"
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-gray-400 uppercase">Distress Location</label>
                    <select 
                      value={sosLocation} 
                      onChange={(e) => setSosLocation(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-2 text-slate-100 focus:border-rose-500"
                    >
                      <option value="MVP Colony">MVP Colony Sector-1 to 5</option>
                      <option value="RK Beach">RK Beach Area</option>
                      <option value="Gajuwaka">Gajuwaka Industrial</option>
                      <option value="Madhurawada">Madhurawada Tech Corridor</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-gray-400 uppercase">Emergency Situation details</label>
                    <textarea 
                      rows={3}
                      placeholder="e.g. High water flooding has entered our living room. Power lines look snapped on road outside."
                      value={sosDescription}
                      onChange={(e) => setSosDescription(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-slate-100 focus:border-rose-500"
                      required
                    />
                  </div>

                  <button 
                    type="submit" 
                    disabled={isSendingSos}
                    className="w-full py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:bg-slate-800 text-white font-bold font-display text-xs tracking-wider transition uppercase flex items-center justify-center gap-2 cursor-pointer shadow-lg animate-pulse border border-rose-500"
                  >
                    <BellRing className="w-4 h-4 shrink-0" />
                    {isSendingSos ? 'BROADCASTING DISTRESS...' : 'BROADCAST RED ALERT ALARM'}
                  </button>
                </form>
              </div>

              {/* Distress records log */}
              <div className="md:col-span-3 p-5 bg-slate-950 border border-slate-850 rounded-xl space-y-4">
                <h3 className="font-display font-bold text-sm text-slate-200 border-b border-slate-850 pb-2">Distress dispatch transmission history</h3>

                <div className="space-y-3 max-h-96 overflow-y-auto">
                  {localSosList.map((sos: any) => (
                    <div key={sos.id} className="p-4 bg-slate-900/60 rounded-lg border border-slate-850 flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-red-400 animate-pulse" />
                          <span className="text-[10px] text-rose-400 font-mono font-bold uppercase">STATUS: {sos.status.toUpperCase()}</span>
                          <span className="text-[10px] text-gray-500 font-mono">| {sos.location}</span>
                        </div>
                        <h4 className="font-bold text-xs text-slate-250 mt-1">{sos.name} • {sos.contact}</h4>
                        <p className="text-xs text-gray-400 leading-relaxed">{sos.description}</p>
                        <span className="text-[10px] text-gray-600 font-mono block pt-1">{new Date(sos.timestamp).toLocaleString()}</span>
                      </div>
                    </div>
                  ))}
                  {localSosList.length === 0 && (
                    <div className="text-center text-xs text-gray-500 font-mono py-12 flex flex-col items-center justify-center space-y-1">
                      <CheckCircle className="w-8 h-8 text-slate-700 mb-1" />
                      <span>No active rescue distress tickets registered under this session.</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== 7. AI COPILOT CHAT ==================== */}
        {activeTab === 'citizen_copilot' && (
          <div className="max-w-3xl mx-auto h-[600px] bg-slate-950 border border-slate-850 rounded-2xl flex flex-col overflow-hidden">
            <div className="bg-slate-900 px-5 py-4 border-b border-slate-800 flex items-center gap-2.5 shrink-0">
              <Sparkles className="w-5 h-5 text-amber-400" />
              <div>
                <h3 className="font-display font-black text-sm text-slate-200 uppercase tracking-tight">VIZTWIN COMMAND ASSISTANT</h3>
                <span className="text-[9px] text-gray-400 font-mono uppercase">Streaming telemetry logs from GVMC database</span>
              </div>
            </div>

            {/* Quick Queries bar */}
            <div className="bg-slate-950 px-4 py-2 border-b border-slate-850 flex items-center gap-1.5 overflow-x-auto shrink-0 text-[10px] font-mono">
              <span className="text-gray-500 font-bold uppercase shrink-0 mr-1">QUICK INQUIRY:</span>
              <button 
                onClick={() => setChatInput("Are there any active flood risks today in MVP Colony?")}
                className="px-2.5 py-1 bg-slate-900 border border-slate-800 hover:border-amber-500/30 rounded text-slate-300 shrink-0"
              >
                MVP Flood Risk
              </button>
              <button 
                onClick={() => setChatInput("What is the current AQI status in Gajuwaka?")}
                className="px-2.5 py-1 bg-slate-900 border border-slate-800 hover:border-amber-500/30 rounded text-slate-300 shrink-0"
              >
                Gajuwaka AQI
              </button>
              <button 
                onClick={() => setChatInput("Verify Mudasarlova reservoir water capacity and pipe leakage status.")}
                className="px-2.5 py-1 bg-slate-900 border border-slate-800 hover:border-amber-500/30 rounded text-slate-300 shrink-0"
              >
                Reservoir Storage
              </button>
            </div>

            {/* Chat message logs */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-950/40">
              {chatMessages.map((msg, i) => (
                <div key={i} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`p-3.5 rounded-xl max-w-xl text-xs leading-relaxed space-y-1.5 shadow-md ${
                    msg.sender === 'user' 
                      ? 'bg-amber-500 text-slate-950 font-semibold' 
                      : 'bg-slate-900 text-slate-100 border border-slate-850'
                  }`}>
                    <span className="text-[9px] font-mono uppercase tracking-wider block opacity-60">
                      {msg.sender === 'user' ? 'Citizen' : 'VizTwin Intelligence Platform'}
                    </span>
                    <p className="whitespace-pre-line text-xs font-sans leading-relaxed">{msg.text}</p>
                  </div>
                </div>
              ))}
              {isChatLoading && (
                <div className="flex justify-start">
                  <div className="bg-slate-900 border border-slate-850 p-3 rounded-xl flex items-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5 text-amber-400 animate-spin" />
                    <span className="text-xs text-gray-400 font-mono">Analyzing city sensor state...</span>
                  </div>
                </div>
              )}
            </div>

            {/* Chat Input form */}
            <form onSubmit={handleSendChatMessage} className="p-4 bg-slate-900 border-t border-slate-800 flex gap-2 shrink-0">
              <input 
                type="text" 
                placeholder="Query telemetry e.g. 'Show environmental parameters for RK Beach'..."
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-4 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                required
              />
              <button 
                type="submit" 
                disabled={isChatLoading}
                className="px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:bg-slate-800 text-slate-950 font-bold text-xs tracking-wider uppercase transition flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                SEND
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
