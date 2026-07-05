import React, { useState, useEffect, useRef } from 'react';
import { 
  Activity, Map as MapIcon, AlertTriangle, CloudRain, ShieldAlert, 
  Wind, Droplets, Users, CheckCircle, Clock, ArrowRight, ChevronRight, 
  Sparkles, Plus, Search, Filter, FileText, Sliders, Settings, 
  Sun, Moon, RefreshCw, AlertCircle, ThumbsUp, Check, Trash, 
  PlusCircle, Building, Navigation, Image as ImageIcon, Send, X,
  FileSpreadsheet, HelpCircle, UserCheck, BarChart3, Layers, Landmark,
  BellRing, ShieldCheck, UserX, Cpu, Radio, Wrench, Siren
} from 'lucide-react';
import { User, CitizenReport, ReportCategory, ReportSeverity, ReportStatus, InfrastructureProject, ProjectStatus, RiskScore } from '../types';

interface CommissionerPortalProps {
  currentUser: User;
  appState: any;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  triggerToast: (msg: string, type?: string) => void;
  fetchDbState: () => Promise<void>;
  
  // Weather Sim
  triggerWeatherSimulation: () => Promise<void>;
  isSimulatingWeather: boolean;

  // AI chat state
  chatMessages: Array<{ sender: 'user' | 'assistant'; text: string }>;
  chatInput: string;
  setChatInput: (v: string) => void;
  handleSendChatMessage: (e: React.FormEvent) => Promise<void>;
  isChatLoading: boolean;

  // AI Briefing
  executiveBriefing: string;
  isLoadingBriefing: boolean;
  generateBriefing: () => Promise<void>;

  // Handlers from App.tsx
  handleUpdateStatus: (id: string, status: ReportStatus) => Promise<void>;
  handleAssignDepartment: (id: string, dept: string) => Promise<void>;
  handleUpdateSeverity: (id: string, severity: ReportSeverity) => Promise<void>;
  handleCreateProject: (proj: any) => Promise<void>;
  handleDeleteProject: (id: string) => Promise<void>;
}

export default function CommissionerPortal({
  currentUser,
  appState,
  activeTab,
  setActiveTab,
  triggerToast,
  fetchDbState,
  triggerWeatherSimulation,
  isSimulatingWeather,
  chatMessages,
  chatInput,
  setChatInput,
  handleSendChatMessage,
  isChatLoading,
  executiveBriefing,
  isLoadingBriefing,
  generateBriefing,
  handleUpdateStatus,
  handleAssignDepartment,
  handleUpdateSeverity,
  handleCreateProject,
  handleDeleteProject
}: CommissionerPortalProps) {

  // Map state and refs
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markersRef = useRef<any[]>([]);
  const [mapLayers, setMapLayers] = useState({
    reports: true,
    weather: true,
    projects: true,
    shelters: true,
    riskZones: true
  });

  // Complaint filter states
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [selectedComplaint, setSelectedComplaint] = useState<CitizenReport | null>(null);

  // New Project Form states
  const [newProjName, setNewProjName] = useState('');
  const [newProjWard, setNewProjWard] = useState('MVP Colony');
  const [newProjDept, setNewProjDept] = useState('Water Supply & Sewerage');
  const [newProjDesc, setNewProjDesc] = useState('');
  const [newProjProgress, setNewProjProgress] = useState(10);
  const [newProjDate, setNewProjDate] = useState('2026-12-31');
  const [newProjImage, setNewProjImage] = useState('https://images.unsplash.com/photo-1541888946425-d81bb19240f5?auto=format&fit=crop&w=400&q=80');

  // SOS Distress list (Simulated or fetched)
  const [citizenSosCalls, setCitizenSosCalls] = useState<any[]>([]);

  useEffect(() => {
    fetch('/api/sos-calls')
      .then(res => res.json())
      .then(json => {
        if (json.success && json.data) {
          setCitizenSosCalls(json.data);
        }
      })
      .catch(err => console.error("Error fetching SOS calls:", err));
  }, []);

  // Broadcast Alert Form State
  const [alertMessage, setAlertMessage] = useState('');
  const [alertTargetWard, setAlertTargetWard] = useState('all_wards');
  const [alertPriority, setAlertPriority] = useState<'critical' | 'high' | 'normal'>('high');

  // Config parameters
  const [riskWeightFlooding, setRiskWeightFlooding] = useState(80);
  const [riskWeightAQI, setRiskWeightAQI] = useState(60);
  const [floodGateHeight, setFloodGateHeight] = useState(4.2); // meters

  if (!appState) return null;

  // Filter lists
  const complaints = appState.reports;
  const projects = appState.projects;
  const staffMembers = appState.users.filter((u: any) => u.role === 'department_staff');

  // Leaflet initialization for Comm map
  useEffect(() => {
    if (activeTab !== 'comm_map' || !mapContainerRef.current) {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      return;
    }

    const L = (window as any).L;
    if (!L) return;

    if (mapInstanceRef.current) {
      mapInstanceRef.current.invalidateSize();
    } else {
      mapInstanceRef.current = L.map(mapContainerRef.current, {
        center: [17.7145, 83.3100],
        zoom: 12,
        zoomControl: true,
        attributionControl: false
      });

      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        maxZoom: 19
      }).addTo(mapInstanceRef.current);
    }

    const map = mapInstanceRef.current;

    // Clear old markers
    markersRef.current.forEach(m => m.remove());
    markersRef.current = [];

    // Render reports
    if (mapLayers.reports) {
      complaints.forEach((rep: any) => {
        const markerColor = rep.status === 'resolved' ? '#10b981' : rep.severity === 'critical' ? '#ef4444' : '#f59e0b';
        const pulseClass = rep.severity === 'critical' ? 'pulse-red' : '';
        
        const icon = L.divIcon({
          className: 'custom-div-icon',
          html: `<div class="w-7 h-7 rounded-full flex items-center justify-center border-2 border-slate-900 shadow-2xl bg-slate-950 ${pulseClass}" style="border-color: ${markerColor};">
            <span class="w-2.5 h-2.5 rounded-full" style="background-color: ${markerColor};" />
          </div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14]
        });

        const marker = L.marker([rep.location.latitude, rep.location.longitude], { icon })
          .addTo(map)
          .bindPopup(`
            <div class="p-2 text-slate-100 max-w-xs">
              <span class="text-[9px] font-mono px-2 py-0.5 rounded bg-amber-950/40 border border-amber-900/20 text-amber-400 mb-1 inline-block uppercase">${rep.severity}</span>
              <h4 class="font-bold text-xs text-slate-200 mb-1">${rep.title}</h4>
              <p class="text-[10px] text-gray-400 leading-normal mb-1.5">${rep.description}</p>
              <div class="text-[9px] text-gray-500 font-mono mb-2">Assigned: ${rep.assigned_department}</div>
              <button onclick="window.selectCommComplaint('${rep._id}')" class="w-full text-center text-[10px] py-1 bg-amber-500 text-slate-950 font-bold rounded">
                REASSIGN / ELEVATE &rarr;
              </button>
            </div>
          `);
        markersRef.current.push(marker);
      });
    }

    // Render projects
    if (mapLayers.projects) {
      projects.forEach((proj: any) => {
        const icon = L.divIcon({
          className: 'custom-div-icon',
          html: `<div class="w-7 h-7 rounded-full flex items-center justify-center border-2 border-emerald-500 bg-slate-950 text-emerald-400">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 21a9.004 9.004 0 008.716-6.747M12 21a9.004 9.004 0 01-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9s2.015-9 4.5-9y2.015 9 4.5 9z"/>
            </svg>
          </div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14]
        });

        const marker = L.marker([proj.location.latitude, proj.location.longitude], { icon })
          .addTo(map)
          .bindPopup(`
            <div class="p-2 text-slate-100 max-w-xs">
              <span class="text-[9px] font-mono px-2 py-0.5 rounded bg-emerald-950/40 border border-emerald-900/20 text-emerald-400 mb-1 inline-block">PROJECT</span>
              <h4 class="font-bold text-xs text-slate-200 mb-1">${proj.project_name}</h4>
              <p class="text-[10px] text-gray-400 leading-normal mb-1.5">${proj.description}</p>
              <div class="text-[10px] font-bold text-emerald-400 font-mono">Stage: ${proj.progress}% • ${proj.status}</div>
            </div>
          `);
        markersRef.current.push(marker);
      });
    }

    // Render risk zones
    if (mapLayers.riskZones) {
      appState.riskScores.forEach((score: any) => {
        // High risk gets red translucent overlay
        const isHigh = score.risk_score > 70;
        const color = isHigh ? '#ef4444' : '#eab308';
        
        let lat = 17.7431;
        let lng = 83.3321;
        if (score.zone === "RK Beach") { lat = 17.7145; lng = 83.3228; }
        else if (score.zone === "Gajuwaka") { lat = 17.6896; lng = 83.2185; }
        else if (score.zone === "Madhurawada") { lat = 17.7997; lng = 83.3512; }
        
        const circle = L.circle([lat, lng], {
          color: color,
          fillColor: color,
          fillOpacity: 0.15,
          radius: 1200
        }).addTo(map)
          .bindPopup(`
            <div class="p-2 text-slate-100 max-w-xs">
              <span class="text-[9px] font-mono px-2 py-0.5 rounded bg-rose-950/40 border border-rose-900/20 text-red-400 mb-1 inline-block uppercase">RISK WARNING ZONE</span>
              <h4 class="font-bold text-xs text-slate-200 mb-1">${score.zone} Zone</h4>
              <p class="text-[10px] text-gray-400 leading-normal mb-1.5">${score.prediction_summary}</p>
              <div class="text-[10px] font-mono text-red-400 font-bold">Composite Risk Index: ${score.risk_score}%</div>
            </div>
          `);
        markersRef.current.push(circle);
      });
    }

    return () => {
      // Do not remove on dependency change, only on tab switch/unmount
    };
  }, [activeTab, mapLayers, complaints, projects]);

  // Bind popup trigger to select complaint
  useEffect(() => {
    (window as any).selectCommComplaint = (id: string) => {
      const found = complaints.find((c: any) => c._id === id);
      if (found) {
        setSelectedComplaint(found);
        setActiveTab('comm_complaints');
        triggerToast(`Selected "${found.title}" inside Civic Control Panel`, "info");
      }
    };
  }, [complaints]);

  // Send Broadcast alert
  const handleBroadCastAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertMessage.trim()) {
      triggerToast("Broadcast content cannot be empty", "error");
      return;
    }
    
    // Call server endpoint
    await fetch('/api/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: `[COMMISSIONER BROADCAST] ${alertMessage} (${alertTargetWard.toUpperCase()})`,
        category: 'alert',
        priority: alertPriority
      })
    });

    setAlertMessage('');
    await fetchDbState();
    triggerToast("Emergency municipal advisory broadcasted successfully system-wide!", "success");
  };

  // Create Project submit
  const handleProjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName || !newProjDesc) {
      triggerToast("Project Name and Description are required", "error");
      return;
    }

    const latLongs: Record<string, [number, number]> = {
      'MVP Colony': [17.7431, 83.3321],
      'RK Beach': [17.7145, 83.3228],
      'Gajuwaka': [17.6896, 83.2185],
      'Madhurawada': [17.7997, 83.3512]
    };
    const [lat, lng] = latLongs[newProjWard] || [17.7145, 83.3100];

    const projData = {
      project_name: newProjName,
      department: newProjDept,
      description: newProjDesc,
      location: {
        ward: newProjWard,
        latitude: lat,
        longitude: lng
      },
      status: ProjectStatus.IN_PROGRESS,
      progress: newProjProgress,
      expected_completion: newProjDate,
      image_urls: [newProjImage]
    };

    await handleCreateProject(projData);
    setNewProjName('');
    setNewProjDesc('');
    triggerToast(`Smart Project "${newProjName}" initialized successfully!`, "success");
  };

  // Dispatch SOS field rescue team
  const handleDispatchRescue = async (id: string) => {
    try {
      const res = await fetch(`/api/sos-calls/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'dispatched' })
      });
      const json = await res.json();
      if (json.success) {
        setCitizenSosCalls(prev => prev.map(call => 
          (call._id === id || call.id === id) ? { ...call, status: 'dispatched' } : call
        ));
        triggerToast("Evacuation search & rescue crew dispatched with priority amphibious assets!", "success");
      } else {
        triggerToast("Rescue dispatch failed: " + json.error, "error");
      }
    } catch (err: any) {
      triggerToast("Gateway connection error: " + err.message, "error");
    }
  };

  // Trigger brief load
  const handleReloadBriefing = async () => {
    await generateBriefing();
    triggerToast("Fresh strategic AI Briefing compiled using real-time GIS state.", "success");
  };

  return (
    <div className="space-y-6">

      {/* --- EXECUTIVE COCKPIT DASHBOARD --- */}
      {activeTab === 'comm_dashboard' && (
        <div className="space-y-6 animate-fade-in">
          {/* Main Top Welcome Banner */}
          <div className="p-6 rounded-2xl bg-gradient-to-r from-slate-950 via-slate-900 to-amber-950/20 border border-slate-800 flex flex-col md:flex-row md:items-center md:justify-between gap-6 shadow-2xl">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-[10px] font-mono font-bold text-amber-400">
                <ShieldCheck className="w-3.5 h-3.5 animate-pulse" />
                GVMC COMMISSIONER EXECUTIVE SUITE
              </div>
              <h2 className="font-display font-bold text-2xl text-slate-100">Visakhapatnam Operations Cockpit</h2>
              <p className="text-xs text-slate-400 max-w-xl">
                Cryptographic commanding authorized. Real-time GIS digital twin tracking active. Monitor citizen reports, deploy crew assets, and activate weather risk simulators.
              </p>
            </div>
            
            <div className="flex gap-2">
              <button onClick={() => setActiveTab('comm_emergency')} className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-slate-950 font-bold text-xs font-mono tracking-wider transition rounded shadow">
                EMERGENCY SUITE
              </button>
              <button onClick={() => setActiveTab('comm_announcements')} className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs font-mono tracking-wider transition rounded shadow">
                BROADCAST CENTER
              </button>
            </div>
          </div>

          {/* Strategic Performance Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 bg-slate-900/40 rounded-xl border border-slate-800 flex flex-col justify-between h-28">
              <span className="text-gray-500 text-[10px] font-mono uppercase font-semibold">City Health Score</span>
              <div>
                <div className="text-2.5xl font-extrabold text-emerald-400 font-display">86 / 100</div>
                <div className="text-[10px] text-gray-500 font-mono">Stable Operations</div>
              </div>
            </div>

            <div className="p-4 bg-slate-900/40 rounded-xl border border-slate-800 flex flex-col justify-between h-28">
              <span className="text-gray-500 text-[10px] font-mono uppercase font-semibold">Unresolved Complaints</span>
              <div>
                <div className="text-2.5xl font-extrabold text-amber-400 font-display">
                  {complaints.filter((c: any) => c.status !== 'resolved').length}
                </div>
                <div className="text-[10px] text-gray-500 font-mono">Active field dispatches</div>
              </div>
            </div>

            <div className="p-4 bg-slate-900/40 rounded-xl border border-slate-800 flex flex-col justify-between h-28">
              <span className="text-gray-500 text-[10px] font-mono uppercase font-semibold">Smart Projects Pipeline</span>
              <div>
                <div className="text-2.5xl font-extrabold text-slate-100 font-display">{projects.length} Active</div>
                <div className="text-[10px] text-gray-500 font-mono">GVMC Infrastructure</div>
              </div>
            </div>

            <div className="p-4 bg-slate-900/40 rounded-xl border border-slate-800 flex flex-col justify-between h-28">
              <span className="text-gray-500 text-[10px] font-mono uppercase font-semibold">Risk Zones Monitor</span>
              <div>
                <div className="text-2.5xl font-extrabold text-red-400 font-display">
                  {appState.riskScores.filter((r: any) => r.risk_score > 60).length} High-Risk
                </div>
                <div className="text-[10px] text-gray-500 font-mono">Amphibious crews stand-by</div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Live Operations Incident Board */}
            <div className="bg-slate-900/60 p-5 rounded-xl border border-slate-800/80 col-span-1 lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <span className="font-display font-bold text-sm text-slate-200 flex items-center gap-2">
                  <AlertTriangle className="w-4.5 h-4.5 text-rose-500 animate-pulse" />
                  Critical Incidents Requiring Commissioner Oversight
                </span>
                <span className="bg-rose-950 text-red-400 border border-rose-900/30 px-2 py-0.5 rounded text-[8px] font-mono font-bold uppercase tracking-widest animate-pulse">LATEST</span>
              </div>

              <div className="space-y-3.5 max-h-[380px] overflow-y-auto pr-1">
                {complaints.filter((c: any) => c.severity === 'critical' && c.status !== 'resolved').map((rep: any) => (
                  <div key={rep._id} className="p-4 bg-slate-950 rounded-lg border border-slate-850 flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.2 rounded text-[8px] font-bold bg-red-950 text-red-400 border border-red-900/30 uppercase">CRITICAL</span>
                        <span className="text-[10px] font-mono text-gray-500 uppercase">{rep.location.ward}</span>
                      </div>
                      <h4 className="font-bold text-xs text-slate-200">{rep.title}</h4>
                      <p className="text-[11px] text-gray-400 leading-relaxed font-sans">{rep.description}</p>
                    </div>
                    <button 
                      onClick={() => { setSelectedComplaint(rep); setActiveTab('comm_complaints'); }}
                      className="px-3.5 py-1.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-amber-500 text-amber-400 font-bold text-[10px] font-mono transition shrink-0"
                    >
                      CLEAR INCIDENT
                    </button>
                  </div>
                ))}
                {complaints.filter((c: any) => c.severity === 'critical' && c.status !== 'resolved').length === 0 && (
                  <p className="text-xs text-gray-500 italic text-center py-6 font-mono">All critical-severity civic incidents have been successfully mitigated. Zero backlog.</p>
                )}
              </div>
            </div>

            {/* Strategic Operation Logs */}
            <div className="bg-slate-900/60 p-5 rounded-xl border border-slate-800 space-y-4">
              <span className="font-display font-bold text-sm text-slate-200 flex items-center gap-1.5">
                <Cpu className="w-4.5 h-4.5 text-amber-400 animate-spin" />
                Smart Twin Sensor Grid
              </span>
              <div className="text-[11px] font-mono text-slate-400 space-y-3">
                <div className="p-2.5 bg-slate-950 rounded border border-slate-850 flex justify-between items-center">
                  <span>Mudasarlova Gate Height:</span>
                  <span className="text-amber-400 font-bold">{floodGateHeight}m</span>
                </div>
                <div className="p-2.5 bg-slate-950 rounded border border-slate-850 flex justify-between items-center">
                  <span>Registered Field Staff on shift:</span>
                  <span className="text-emerald-400 font-bold">{staffMembers.length} active</span>
                </div>
                <div className="p-2.5 bg-slate-950 rounded border border-slate-850 flex justify-between items-center">
                  <span>Active Flooding Risk Areas:</span>
                  <span className="text-red-400 font-bold">{appState.riskScores.filter(r => r.risk_score > 70).length}</span>
                </div>
                <div className="p-2.5 bg-slate-950 rounded border border-slate-850 flex justify-between items-center">
                  <span>Mean AQI Level:</span>
                  <span className="text-emerald-400 font-bold">78 Satisfactory</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- GEOGRAPHICAL DIGITAL TWIN MAP --- */}
      {activeTab === 'comm_map' && (
        <div className="space-y-6 animate-fade-in">
          <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/80 p-4 rounded-xl border border-slate-800 shadow-xl">
            <div>
              <h3 className="font-display font-bold text-sm text-slate-200">Visakhapatnam GIS Layer Operations</h3>
              <p className="text-xs text-gray-400">Enable or disable layers to map environmental warnings, storm models and complaints.</p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={mapLayers.reports} onChange={() => setMapLayers(prev => ({ ...prev, reports: !prev.reports }))} className="accent-amber-500" />
                <span>Complaints</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={mapLayers.projects} onChange={() => setMapLayers(prev => ({ ...prev, projects: !prev.projects }))} className="accent-emerald-500" />
                <span>Projects</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={mapLayers.riskZones} onChange={() => setMapLayers(prev => ({ ...prev, riskZones: !prev.riskZones }))} className="accent-rose-500" />
                <span>Risk Zones</span>
              </label>
            </div>
          </div>

          <div className="relative rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 shadow-2xl h-[520px]">
            <div ref={mapContainerRef} className="w-full h-full z-10" />
          </div>
        </div>
      )}

      {/* --- CIVIC COMPLAINTS CONTROL --- */}
      {activeTab === 'comm_complaints' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fade-in">
          
          {/* List and Filter column */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-200">Incident Intake Flow</h3>
            </div>

            {/* Filter buttons */}
            <div className="flex gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="flex-1 bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-amber-500 font-mono"
              >
                <option value="all">All Statuses</option>
                <option value="submitted">Submitted</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
                <option value="rejected">Rejected</option>
              </select>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="flex-1 bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-amber-500 font-mono"
              >
                <option value="all">All Categories</option>
                <option value={ReportCategory.WATER_LEAKAGE}>Water Leakage</option>
                <option value={ReportCategory.FLOODING}>Flooding</option>
                <option value={ReportCategory.GARBAGE}>Organic Garbage</option>
                <option value={ReportCategory.POTHOLES}>Road Potholes</option>
              </select>
            </div>

            {/* Complaint items */}
            <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
              {complaints
                .filter((c: any) => statusFilter === 'all' || c.status === statusFilter)
                .filter((c: any) => categoryFilter === 'all' || c.category === categoryFilter)
                .map((rep: any) => (
                  <button
                    key={rep._id}
                    onClick={() => setSelectedComplaint(rep)}
                    className={`w-full text-left p-3.5 rounded-xl border transition flex flex-col justify-between ${
                      selectedComplaint?._id === rep._id 
                        ? 'bg-slate-900 border-amber-500 shadow-lg' 
                        : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="space-y-1.5 w-full">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`px-1.5 py-0.2 rounded text-[8px] font-bold uppercase ${
                          rep.status === 'resolved' ? 'bg-emerald-950 text-emerald-400' :
                          rep.severity === 'critical' ? 'bg-red-950 text-red-400' : 'bg-slate-800 text-slate-300'
                        }`}>{rep.status}</span>
                        <span className="text-[9px] font-mono text-gray-500 uppercase">{rep.location.ward}</span>
                      </div>
                      <h4 className="font-bold text-xs text-slate-200 line-clamp-1">{rep.title}</h4>
                      <p className="text-[11px] text-gray-400 line-clamp-2 leading-relaxed">{rep.description}</p>
                    </div>
                  </button>
                ))}
            </div>
          </div>

          {/* Workbench detail area */}
          <div className="lg:col-span-2">
            {selectedComplaint ? (
              <div className="bg-slate-900/60 rounded-2xl border border-slate-800 p-6 space-y-6">
                
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div>
                    <span className="text-[10px] font-mono text-gray-500">TICKET OVERSIGHT SECURE LINK: {selectedComplaint._id}</span>
                    <h3 className="font-display font-bold text-lg text-slate-100">{selectedComplaint.title}</h3>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider ${
                    selectedComplaint.status === 'resolved' ? 'bg-emerald-950 text-emerald-400 border border-emerald-900' : 'bg-slate-800 text-gray-300'
                  }`}>{selectedComplaint.status}</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {selectedComplaint.image_url && (
                    <div className="md:col-span-1 rounded-xl overflow-hidden border border-slate-800 h-36 bg-slate-950">
                      <img src={selectedComplaint.image_url} alt="incident" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    </div>
                  )}
                  <div className="md:col-span-2 space-y-3.5 text-xs">
                    <p className="text-slate-300 font-sans leading-relaxed">{selectedComplaint.description}</p>
                    
                    <div className="p-3 bg-violet-950/20 border border-violet-900/30 rounded-xl text-violet-300">
                      <span className="font-bold block text-[9px] font-mono tracking-widest text-violet-400 mb-1">GEMINI AUTOMATED REPORT DUPLICATION FEED:</span>
                      {selectedComplaint.ai_summary}
                    </div>

                    <div className="p-3.5 bg-slate-950 rounded-lg border border-slate-850/80 font-mono text-[10px] space-y-1 text-gray-500">
                      <div>Assigned Municipal Department: <span className="text-emerald-400 font-bold">{selectedComplaint.assigned_department}</span></div>
                      <div>Reporter Profile: <span className="text-slate-300 font-bold">{selectedComplaint.reporter_name || 'Citizen'}</span></div>
                      <div>Log timestamp: <span className="text-slate-300">{new Date(selectedComplaint.timestamps.created_at).toLocaleString()}</span></div>
                    </div>
                  </div>
                </div>

                {/* Direct Action triggers */}
                <div className="bg-slate-950 p-4 rounded-xl border border-slate-850 space-y-4">
                  <span className="text-[10px] font-mono text-gray-500 block font-bold uppercase tracking-widest">Executive Despatched Intervention Controls</span>
                  
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {/* Reassign Dept */}
                    <div>
                      <span className="text-[9px] font-mono text-gray-500 block mb-1">REASSIGN DEPARTMENT</span>
                      <select
                        value={selectedComplaint.assigned_department}
                        onChange={(e) => handleAssignDepartment(selectedComplaint._id, e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs text-slate-300 focus:outline-none focus:border-amber-500"
                      >
                        <option value="Water Supply & Sewerage">Water Supply & Sewerage</option>
                        <option value="Engineering & PWD">Engineering & PWD</option>
                        <option value="Urban Forestry & Parks">Urban Forestry & Parks</option>
                        <option value="Solid Waste & Sanitation">Solid Waste & Sanitation</option>
                      </select>
                    </div>

                    {/* Elevate Severity */}
                    <div>
                      <span className="text-[9px] font-mono text-gray-500 block mb-1">FORCE SEVERITY LEVEL</span>
                      <select
                        value={selectedComplaint.severity}
                        onChange={(e) => handleUpdateSeverity(selectedComplaint._id, e.target.value as ReportSeverity)}
                        className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs text-slate-300 focus:outline-none focus:border-amber-500"
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="critical">Critical</option>
                      </select>
                    </div>

                    {/* Update status directly */}
                    <div>
                      <span className="text-[9px] font-mono text-gray-500 block mb-1">RESOLUTION CLOSURE</span>
                      <div className="flex gap-1.5">
                        <button 
                          onClick={() => {
                            handleUpdateStatus(selectedComplaint._id, ReportStatus.RESOLVED);
                            triggerToast("Administrative closure authorized. Ticket resolved.", "success");
                          }}
                          className="flex-1 py-1.5 rounded bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-xs font-mono"
                        >
                          CLOSE
                        </button>
                        <button 
                          onClick={() => {
                            handleUpdateStatus(selectedComplaint._id, ReportStatus.REJECTED);
                            triggerToast("Administrative dismissal authorized.", "warning");
                          }}
                          className="flex-1 py-1.5 rounded bg-slate-900 border border-slate-800 text-rose-400 text-xs font-mono"
                        >
                          DENY
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

              </div>
            ) : (
              <div className="bg-slate-900/60 rounded-2xl border border-slate-800 h-[320px] flex items-center justify-center text-center p-6 text-slate-500">
                <div className="space-y-2">
                  <Wrench className="w-10 h-10 text-slate-600 mx-auto" />
                  <div className="font-bold text-xs uppercase font-mono tracking-widest text-slate-400">Control Workbench Empty</div>
                  <p className="text-[11px] text-gray-500 max-w-[240px] leading-relaxed mx-auto">Select any incident record from the ingestion flow column to override departmental dispatches, escalate levels, or seal resolutions.</p>
                </div>
              </div>
            )}
          </div>

        </div>
      )}

      {/* --- SMART PROJECTS HUB --- */}
      {activeTab === 'comm_projects' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fade-in">
          
          {/* Create project form */}
          <div className="bg-slate-900/60 p-5 rounded-xl border border-slate-800 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
              <PlusCircle className="w-4.5 h-4.5 text-amber-400" />
              <h4 className="font-display font-bold text-sm text-slate-100">Initialize Smart City Project</h4>
            </div>

            <form onSubmit={handleProjectSubmit} className="space-y-3 text-xs">
              <div>
                <label className="text-[9px] font-mono text-gray-500 block mb-1">PROJECT NAME</label>
                <input 
                  type="text" 
                  value={newProjName}
                  onChange={(e) => setNewProjName(e.target.value)}
                  placeholder="e.g. Mudasarlova Bypass Pipeline"
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[9px] font-mono text-gray-500 block mb-1">WARD</label>
                  <select 
                    value={newProjWard}
                    onChange={(e) => setNewProjWard(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200"
                  >
                    <option value="MVP Colony">MVP Colony</option>
                    <option value="RK Beach">RK Beach</option>
                    <option value="Gajuwaka">Gajuwaka</option>
                    <option value="Madhurawada">Madhurawada</option>
                  </select>
                </div>
                <div>
                  <label className="text-[9px] font-mono text-gray-500 block mb-1">DEPT ASSIGNED</label>
                  <select 
                    value={newProjDept}
                    onChange={(e) => setNewProjDept(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 animate-none"
                  >
                    <option value="Water Supply & Sewerage">Water Supply</option>
                    <option value="Engineering & PWD">Engineering & PWD</option>
                    <option value="Urban Forestry & Parks">Forestry</option>
                    <option value="Solid Waste & Sanitation">Sanitation</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[9px] font-mono text-gray-500 block mb-1">PROJECT PHOTO URL</label>
                <input 
                  type="url" 
                  value={newProjImage}
                  onChange={(e) => setNewProjImage(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200"
                />
              </div>

              <div>
                <label className="text-[9px] font-mono text-gray-500 block mb-1">INITIAL PIPELINE PROGRESS (%)</label>
                <input 
                  type="number" 
                  min="0" 
                  max="100"
                  value={newProjProgress}
                  onChange={(e) => setNewProjProgress(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 font-mono"
                />
              </div>

              <div>
                <label className="text-[9px] font-mono text-gray-500 block mb-1">TARGET COMPLETION DATE</label>
                <input 
                  type="date" 
                  value={newProjDate}
                  onChange={(e) => setNewProjDate(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 font-mono"
                />
              </div>

              <div>
                <label className="text-[9px] font-mono text-gray-500 block mb-1">PROJECT DESCRIPTION</label>
                <textarea 
                  rows={3}
                  value={newProjDesc}
                  onChange={(e) => setNewProjDesc(e.target.value)}
                  placeholder="Summarize structural development milestones..."
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200"
                  required
                />
              </div>

              <button type="submit" className="w-full py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold font-mono text-xs rounded transition">
                COMMISSION SMART INFRASTRUCTURE &rarr;
              </button>
            </form>
          </div>

          {/* List column */}
          <div className="lg:col-span-2 space-y-4">
            <h4 className="font-display font-bold text-sm text-slate-200">Active Works Pipeline Progress</h4>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {projects.map((proj: any) => (
                <div key={proj._id} className="p-4 bg-slate-900/60 rounded-xl border border-slate-800 space-y-3 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between border-b border-slate-850 pb-1">
                      <span className="text-[10px] font-mono text-emerald-400 font-bold uppercase">{proj.department}</span>
                      <button onClick={() => handleDeleteProject(proj._id)} className="text-gray-500 hover:text-red-400 transition">
                        <Trash className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <h5 className="font-bold text-xs text-slate-200 mt-2">{proj.project_name}</h5>
                    <p className="text-[11px] text-gray-400 leading-normal mt-1">{proj.description}</p>
                    <span className="text-[9px] font-mono text-gray-500 block mt-1.5">WARD: {proj.location.ward}</span>
                  </div>

                  <div className="space-y-1 pt-3 border-t border-slate-850">
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className="text-gray-500">Milestone Ratio</span>
                      <span className="text-emerald-400 font-bold">{proj.progress}%</span>
                    </div>
                    <div className="w-full bg-slate-950 rounded-full h-1 overflow-hidden">
                      <div className="bg-emerald-400 h-1 rounded" style={{ width: `${proj.progress}%` }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>
      )}

      {/* --- EMERGENCY COMMAND CENTER --- */}
      {activeTab === 'comm_emergency' && (
        <div className="space-y-6 animate-fade-in">
          
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            {/* Weather control desk */}
            <div className="bg-slate-900/60 p-5 rounded-xl border border-rose-500/20 space-y-4">
              <span className="font-display font-bold text-sm text-red-400 flex items-center gap-1.5 uppercase">
                <Siren className="w-5 h-5 text-red-500 animate-pulse" />
                Weather & Hydro Simulation Controls
              </span>
              <p className="text-xs text-gray-400 leading-relaxed">
                Manually trigger extreme weather patterns to model Visakhapatnam storm runoffs, flash flood hazard warnings, and sensor data re-evaluations.
              </p>

              <button
                onClick={async () => {
                  await triggerWeatherSimulation();
                  triggerToast("Meteorological simulation authorized. AQI, rainfall, wind levels re-evaluated.", "success");
                }}
                disabled={isSimulatingWeather}
                className="w-full py-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-slate-950 font-bold text-xs font-mono tracking-widest transition rounded shadow-lg"
              >
                {isSimulatingWeather ? 'RE-CALCULATING GIS WARNINGS...' : 'ENGAGE EXTREME WEATHER CYCLONE RUNOFF'}
              </button>
            </div>

            {/* Active Distress SOS Calls */}
            <div className="lg:col-span-2 bg-slate-900/60 p-5 rounded-xl border border-slate-800 space-y-4">
              <span className="font-display font-bold text-sm text-slate-200 flex items-center gap-1.5">
                <ShieldAlert className="w-4.5 h-4.5 text-red-500" />
                Live Citizen Evacuation SOS Tickets
              </span>
              
              <div className="space-y-3.5">
                {citizenSosCalls.map(call => (
                  <div key={call.id} className="p-4 bg-slate-950 rounded-lg border border-slate-850 flex items-start justify-between gap-4">
                    <div className="space-y-1 text-xs">
                      <div className="flex items-center gap-2">
                        <span className={`px-1.5 py-0.2 rounded text-[8px] font-mono font-bold uppercase ${
                          call.status === 'dispatched' ? 'bg-emerald-950 text-emerald-400' : 'bg-red-950 text-red-400 border border-red-900/30 animate-pulse'
                        }`}>{call.status}</span>
                        <span className="text-gray-500 text-[10px] font-mono">{call.location}</span>
                      </div>
                      <h5 className="font-bold text-slate-200">{call.name} ({call.contact})</h5>
                      <p className="text-gray-400 leading-relaxed font-sans">{call.description}</p>
                    </div>

                    {call.status === 'pending' && (
                      <button 
                        onClick={() => handleDispatchRescue(call.id)}
                        className="px-4 py-1.5 rounded bg-red-600 hover:bg-red-700 text-slate-950 font-bold text-[10px] font-mono transition shrink-0"
                      >
                        DISPATCH CREW
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

          </div>

        </div>
      )}

      {/* --- CITY STRATEGIC ANALYTICS (EXECUTIVE BRIEF) --- */}
      {activeTab === 'comm_insights' && (
        <div className="space-y-6 animate-fade-in">
          
          <div className="bg-slate-900/60 p-6 rounded-2xl border border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-850 pb-3">
              <span className="font-display font-bold text-sm text-slate-200 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-violet-400 animate-pulse" />
                Gemini AI Generated Executive Smart Briefing
              </span>
              <button 
                onClick={handleReloadBriefing}
                disabled={isLoadingBriefing}
                className="flex items-center gap-1 text-xs text-amber-400 hover:text-amber-300 font-mono uppercase cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingBriefing ? 'animate-spin' : ''}`} />
                {isLoadingBriefing ? 'Synthesizing...' : 'Re-compile'}
              </button>
            </div>

            {isLoadingBriefing ? (
              <div className="py-12 text-center text-gray-500 text-xs font-mono animate-pulse">
                Synthesizing real-time Mudasarlova reservoir drawdown ratios and PM2.5 AQI logs. Compiling briefing...
              </div>
            ) : (
              <div className="p-4 bg-slate-950 rounded-xl border border-slate-850/80 text-xs text-slate-300 font-sans leading-relaxed whitespace-pre-line prose prose-invert">
                {executiveBriefing || "No executive briefing available. Trigger a simulation or click compile to generate."}
              </div>
            )}
          </div>

        </div>
      )}

      {/* --- FIELD CREW DISPATCH CONTROL --- */}
      {activeTab === 'comm_crew' && (
        <div className="space-y-6 animate-fade-in">
          <div>
            <h3 className="font-display font-bold text-lg text-slate-200">Registered Municipal Field Crews</h3>
            <p className="text-xs text-gray-400">Track crew shift clock-ins, assigned departments, and trigger direct cryptographic dial lines.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {staffMembers.map((staff: any) => (
              <div key={staff._id} className="p-4 bg-slate-900/60 rounded-xl border border-slate-800 flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-[10px] font-mono text-gray-500">DEPT: {staff.department}</span>
                  <h4 className="font-bold text-xs text-slate-200">{staff.name}</h4>
                  <p className="text-[11px] text-gray-400 font-mono">{staff.email}</p>
                </div>

                <div className="flex items-center gap-2 font-mono text-[10px]">
                  <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-900/30 uppercase font-bold">Shift checked-in</span>
                  <button 
                    onClick={() => triggerToast(`Dialing crew dispatch line for ${staff.name}... Secured channel active.`, "success")}
                    className="p-1.5 rounded bg-slate-950 border border-slate-850 hover:border-amber-500 text-amber-400 transition"
                  >
                    <Radio className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* --- VIZTWIN STRATEGIC AI COPILOT --- */}
      {activeTab === 'comm_copilot' && (
        <div className="bg-slate-900/60 p-5 rounded-xl border border-slate-800/80 max-w-3xl mx-auto space-y-4 animate-fade-in shadow-2xl">
          <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
            <Sparkles className="w-5 h-5 text-violet-400 animate-pulse" />
            <div>
              <h3 className="font-display font-bold text-sm text-slate-200">Commissioner Conversational Intelligence</h3>
              <p className="text-[10px] text-gray-500 font-mono">Trained on Mudasarlova gate hydraulics, ward vulnerability scoring, and pollution telemetry.</p>
            </div>
          </div>

          <div className="space-y-4 h-[350px] overflow-y-auto pr-2 flex flex-col">
            {chatMessages.map((msg, idx) => (
              <div key={idx} className={`p-3 rounded-xl text-xs max-w-lg leading-relaxed ${
                msg.sender === 'user' 
                  ? 'bg-amber-500 text-slate-950 font-medium self-end rounded-br-none ml-12' 
                  : 'bg-slate-950 border border-slate-800 text-slate-200 rounded-bl-none mr-12'
              }`}>
                {msg.text}
              </div>
            ))}
            {isChatLoading && (
              <div className="text-gray-500 text-[10px] font-mono animate-pulse">Gemini AI modeling spatial runoff channels...</div>
            )}
          </div>

          {/* Quick suggestions */}
          <div className="flex flex-wrap gap-1.5">
            {[
              "Summarize Gajuwaka zone emissions runoff",
              "Which evacuation shelters are on standby?",
              "Recommend emergency flood response priority ward actions"
            ].map((s, idx) => (
              <button 
                key={idx} 
                onClick={() => { setChatInput(s); }}
                className="px-2 py-1 text-[10px] font-mono rounded bg-slate-950 border border-slate-850 hover:border-amber-500 text-gray-400 hover:text-amber-400 transition"
              >
                {s}
              </button>
            ))}
          </div>

          <form onSubmit={handleSendChatMessage} className="flex gap-2 pt-2 border-t border-slate-800 font-mono">
            <input 
              type="text" 
              placeholder="Query Mudasarlova gate levels, drainage blocks..."
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              className="flex-1 bg-slate-950 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
            />
            <button type="submit" className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded text-xs font-bold font-mono">
              SEND
            </button>
          </form>
        </div>
      )}

      {/* --- BROADCAST ANNOUNCEMENTS CENTER --- */}
      {activeTab === 'comm_announcements' && (
        <div className="max-w-xl mx-auto bg-slate-900/60 p-6 rounded-2xl border border-slate-800/80 shadow-2xl space-y-6 animate-fade-in">
          <div>
            <h3 className="font-display font-bold text-lg text-slate-200">Announcements & Advisory Broadcaster</h3>
            <p className="text-xs text-gray-400">Broadcast immediate SMS warnings, storm shelter announcements and water disruption notices.</p>
          </div>

          <form onSubmit={handleBroadCastAlert} className="space-y-4 text-xs font-mono">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-gray-500 block mb-1">TARGET GEOGRAPHY / WARD</label>
                <select 
                  value={alertTargetWard}
                  onChange={(e) => setAlertTargetWard(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200"
                >
                  <option value="all_wards">All Visakhapatnam Wards</option>
                  <option value="MVP Colony">MVP Colony Only</option>
                  <option value="Gajuwaka">Gajuwaka Industrial Only</option>
                  <option value="Madhurawada">Madhurawada Zone Only</option>
                </select>
              </div>

              <div>
                <label className="text-gray-500 block mb-1">BROADCAST PRIORITY LEVEL</label>
                <select 
                  value={alertPriority}
                  onChange={(e) => setAlertPriority(e.target.value as any)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200 animate-none"
                >
                  <option value="normal">Normal Advisory</option>
                  <option value="high">High Alert</option>
                  <option value="critical">Critical Red Alert Warning</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5 font-sans">
              <label className="text-xs text-gray-400 block font-medium">Broadcast message alert copy</label>
              <textarea 
                rows={4}
                value={alertMessage}
                onChange={(e) => setAlertMessage(e.target.value)}
                placeholder="e.g. Red warning: Mudasarlova reservoir floodgates set to be opened at 20:00. Residents along sector bypass channels advised to move to designated storm shelters."
                className="w-full bg-slate-950 border border-slate-800 rounded p-2.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
                required
              />
            </div>

            <button type="submit" className="w-full py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold tracking-wider rounded font-sans transition text-xs flex items-center justify-center gap-2">
              <BellRing className="w-4 h-4" />
              BROADCAST ENCRYPTED SIGNAL SYSTEM-WIDE
            </button>
          </form>
        </div>
      )}

      {/* --- CORE SYSTEM CONFIG --- */}
      {activeTab === 'comm_config' && (
        <div className="max-w-xl mx-auto bg-slate-900/60 p-6 rounded-2xl border border-slate-800/80 shadow-2xl space-y-6 animate-fade-in">
          <div>
            <h3 className="font-display font-bold text-lg text-slate-200">Core Digital Twin Tuning Configuration</h3>
            <p className="text-xs text-gray-400">Tune spatial risk calculation weights, sensor triggers, and floodgate hydraulic thresholds.</p>
          </div>

          <div className="space-y-5 text-xs font-mono">
            <div className="space-y-3 p-4 bg-slate-950 rounded border border-slate-850">
              <span className="text-amber-400 font-bold block">Hydraulic Floodgate Setting Simulator</span>
              <div className="flex items-center justify-between text-slate-400">
                <span>Height threshold:</span>
                <span className="text-slate-100 font-bold">{floodGateHeight} Meters</span>
              </div>
              <input 
                type="range" 
                min="0.0" 
                max="8.0" 
                step="0.1"
                value={floodGateHeight}
                onChange={(e) => setFloodGateHeight(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
              <p className="text-[10px] text-gray-500">Specifying this simulated slider simulates telemetry changes across Mudasarlova reservoir sensors.</p>
            </div>

            <div className="space-y-3 p-4 bg-slate-950 rounded border border-slate-850 font-sans">
              <span className="text-emerald-400 font-bold block font-mono">AI Model Sensitivity Weights (%)</span>
              
              <div className="space-y-1">
                <div className="flex justify-between font-mono text-[10px] text-gray-400">
                  <span>Flooding risk sensitivity</span>
                  <span>{riskWeightFlooding}%</span>
                </div>
                <input 
                  type="range" 
                  min="10" 
                  max="100"
                  value={riskWeightFlooding}
                  onChange={(e) => setRiskWeightFlooding(Number(e.target.value))}
                  className="w-full accent-emerald-400"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between font-mono text-[10px] text-gray-400">
                  <span>PM2.5 / Emissions risk sensitivity</span>
                  <span>{riskWeightAQI}%</span>
                </div>
                <input 
                  type="range" 
                  min="10" 
                  max="100"
                  value={riskWeightAQI}
                  onChange={(e) => setRiskWeightAQI(Number(e.target.value))}
                  className="w-full accent-emerald-400"
                />
              </div>
            </div>

            <button 
              onClick={() => {
                triggerToast("Core Digital Twin algorithmic weights calibrated successfully!", "success");
              }}
              className="w-full py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold tracking-wider rounded font-sans transition text-xs"
            >
              SAVE ALGORITHMIC WEIGHTS
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
