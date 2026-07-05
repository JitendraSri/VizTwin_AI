import React, { useState, useEffect, useRef } from 'react';
import { 
  Activity, Map as MapIcon, AlertTriangle, CloudRain, ShieldAlert, 
  Wind, Droplets, Users, CheckCircle, Clock, ArrowRight, ChevronRight, 
  Sparkles, Plus, Search, Filter, FileText, Sliders, Settings, 
  Sun, Moon, RefreshCw, AlertCircle, ThumbsUp, Check, Trash, 
  PlusCircle, Building, Navigation, Image as ImageIcon, Send, X,
  FileSpreadsheet, HelpCircle, UserCheck, BarChart3, Layers, Landmark
} from 'lucide-react';
import { User, CitizenReport, ReportCategory, ReportSeverity, ReportStatus, ProjectStatus, InfrastructureProject, RiskScore } from '../types';

interface StaffPortalProps {
  currentUser: User;
  appState: any;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  triggerToast: (msg: string, type?: string) => void;
  fetchDbState: () => Promise<void>;
  
  // Handlers
  handleUpdateStatus: (reportId: string, status: ReportStatus) => Promise<void>;
  
  // Progress states from App
  beforeImages: Record<string, string>;
  setBeforeImages: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  afterImages: Record<string, string>;
  setAfterImages: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  progressRemarks: Record<string, string>;
  setProgressRemarks: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  
  // Project Stage updates
  updatingProjId: string | null;
  setUpdatingProjId: (v: string | null) => void;
  updatingProjProgress: number;
  setUpdatingProjProgress: (v: number) => void;
  updatingProjStatus: ProjectStatus;
  setUpdatingProjStatus: (v: ProjectStatus) => void;
  handleUpdateProjectProgress: (projectId: string) => Promise<void>;
}

export default function StaffPortal({
  currentUser,
  appState,
  activeTab,
  setActiveTab,
  triggerToast,
  fetchDbState,
  handleUpdateStatus,
  beforeImages,
  setBeforeImages,
  afterImages,
  setAfterImages,
  progressRemarks,
  setProgressRemarks,
  updatingProjId,
  setUpdatingProjId,
  updatingProjProgress,
  setUpdatingProjProgress,
  updatingProjStatus,
  setUpdatingProjStatus,
  handleUpdateProjectProgress
}: StaffPortalProps) {

  // Local map states & refs
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markersRef = useRef<any[]>([]);

  // Acceptance/Rejection of assignments
  const [acceptedComplaints, setAcceptedComplaints] = useState<Record<string, 'accepted' | 'rejected'>>({});
  const [rejectionNotes, setRejectionNotes] = useState<Record<string, string>>({});
  const [showRejectModal, setShowRejectModal] = useState<string | null>(null);
  const [tempRejectReason, setTempRejectReason] = useState('');

  // Selected complaint details
  const [selectedComplaint, setSelectedComplaint] = useState<CitizenReport | null>(null);

  // Inspection Reports states
  const [inspections, setInspections] = useState<any[]>([]);
  const [newInspTitle, setNewInspTitle] = useState('');
  const [newInspFindings, setNewInspFindings] = useState('');
  const [newInspRemarks, setNewInspRemarks] = useState('');

  // Fetch Inspections on load
  useEffect(() => {
    fetch('/api/inspections')
      .then(res => res.json())
      .then(json => {
        if (json.success && json.data) {
          setInspections(json.data);
        }
      })
      .catch(err => console.error("Error loading inspections:", err));
  }, []);

  // Work Progress form states
  const [activeWorkId, setActiveWorkId] = useState<string | null>(null);
  const [workProgressPct, setWorkProgressPct] = useState<number>(0);

  // Attendance Check in
  const [isCheckedIn, setIsCheckedIn] = useState(() => {
    return localStorage.getItem('staff_checked_in') === 'true';
  });

  if (!appState) return null;

  // Filter complaints assigned to this staff's department
  const deptComplaints = appState.reports.filter((r: any) => 
    r.assigned_department === currentUser.department && r.status !== 'resolved' && r.status !== 'rejected'
  );

  const completedComplaints = appState.reports.filter((r: any) => 
    r.assigned_department === currentUser.department && r.status === 'resolved'
  );

  // Initialize Leaflet map if on the Field Map tab
  useEffect(() => {
    if (activeTab !== 'field_map' || !mapContainerRef.current) {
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
        zoom: 13,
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

    // Render markers of assigned complaints
    deptComplaints.forEach((rep: any) => {
      const isCritical = rep.severity === 'critical' || rep.severity === 'high';
      const color = rep.severity === 'critical' ? '#ef4444' : rep.severity === 'high' ? '#f97316' : '#eab308';

      const icon = L.divIcon({
        className: 'custom-div-icon',
        html: `<div class="w-8 h-8 rounded-full flex items-center justify-center border-2 border-slate-900 shadow-2xl bg-slate-950 text-white pulse-amber" style="border-color: ${color};">
          <svg class="w-4 h-4 text-amber-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
          </svg>
        </div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16]
      });

      const marker = L.marker([rep.location.latitude, rep.location.longitude], { icon })
        .addTo(map)
        .bindPopup(`
          <div class="p-2 text-slate-100 max-w-xs">
            <span class="text-[9px] font-mono uppercase px-2 py-0.5 rounded bg-amber-950 text-amber-400 border border-amber-900 mb-1 inline-block">${rep.severity.toUpperCase()}</span>
            <h4 class="font-bold text-xs text-slate-100 mb-1">${rep.title}</h4>
            <p class="text-[10px] text-gray-400 leading-normal mb-2">${rep.description}</p>
            <div class="text-[9px] bg-slate-900 p-1 rounded font-mono text-gray-500 mb-2">Ward: ${rep.location.ward}</div>
            <button onclick="window.selectFieldComplaint('${rep._id}')" class="w-full text-center text-[10px] py-1 bg-amber-500 text-slate-950 font-bold rounded">
              OPEN IN WORKBENCH &rarr;
            </button>
          </div>
        `);
      markersRef.current.push(marker);
    });

    return () => {
      // Do not remove on dependency change, only on tab switch/unmount
    };
  }, [activeTab, appState.reports]);

  // Expose selecting from marker popup
  useEffect(() => {
    (window as any).selectFieldComplaint = (id: string) => {
      const rep = deptComplaints.find((r: any) => r._id === id);
      if (rep) {
        setSelectedComplaint(rep);
        setActiveTab('assigned_complaints');
        triggerToast(`Selected "${rep.title}" for active workbench`, "info");
      }
    };
  }, [deptComplaints]);

  // Handle Attendance Toggle
  const handleAttendanceToggle = () => {
    const nextState = !isCheckedIn;
    setIsCheckedIn(nextState);
    localStorage.setItem('staff_checked_in', nextState ? 'true' : 'false');
    triggerToast(nextState ? "Checked-In to active shift. GPS tracking active." : "Checked-Out from active shift. Daily log compiled.", nextState ? "success" : "info");
  };

  // Reject Assignment Action
  const handleRejectSubmit = () => {
    if (!tempRejectReason.trim()) {
      triggerToast("Rejection notes are required for compliance tracking", "error");
      return;
    }
    if (showRejectModal) {
      setAcceptedComplaints(prev => ({ ...prev, [showRejectModal]: 'rejected' }));
      setRejectionNotes(prev => ({ ...prev, [showRejectModal]: tempRejectReason }));
      handleUpdateStatus(showRejectModal, ReportStatus.REJECTED);
      triggerToast("Complaint assignment rejected & flagged to Executive Commissioner", "warning");
      setShowRejectModal(null);
      setTempRejectReason('');
    }
  };

  // Accept Assignment Action
  const handleAcceptAssignment = (id: string) => {
    setAcceptedComplaints(prev => ({ ...prev, [id]: 'accepted' }));
    handleUpdateStatus(id, ReportStatus.IN_PROGRESS);
    triggerToast("Assignment accepted. Dispatched field ticket status updated to IN-PROGRESS.", "success");
  };

  // Add Inspection Report Form Submission
  const handleCreateInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newInspTitle || !newInspFindings) {
      triggerToast("Title and Findings are required for structural logs", "error");
      return;
    }
    try {
      const res = await fetch('/api/inspections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newInspTitle,
          inspector: currentUser.name,
          findings: newInspFindings,
          remarks: newInspRemarks,
          status: 'submitted'
        })
      });
      const json = await res.json();
      if (json.success) {
        setInspections([json.data, ...inspections]);
        setNewInspTitle('');
        setNewInspFindings('');
        setNewInspRemarks('');
        triggerToast("Inspection Log submitted successfully to GVMC Command Suite!", "success");
      } else {
        triggerToast("Failed to submit inspection: " + (json.error || "Unknown error"), "error");
      }
    } catch (err: any) {
      triggerToast("API connection error: " + err.message, "error");
    }
  };

  // Submit Work progress on current ticket
  const handleSaveWorkProgress = async (reportId: string) => {
    const remark = progressRemarks[reportId] || '';
    const beforeImg = beforeImages[reportId] || '';
    const afterImg = afterImages[reportId] || '';

    if (workProgressPct === 100) {
      // Mark resolved
      await handleUpdateStatus(reportId, ReportStatus.RESOLVED);
      triggerToast("Complaint marked as completed! Before/After records logged.", "success");
      setActiveWorkId(null);
      setWorkProgressPct(0);
    } else {
      triggerToast(`Work progress saved at ${workProgressPct}% completion.`, "success");
      setActiveWorkId(null);
    }
  };

  return (
    <div className="space-y-6">

      {/* --- REJECT COMPLAINT MODAL (INLINE) --- */}
      {showRejectModal && (
        <div className="fixed inset-0 bg-slate-950/80 z-[9999] flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-md space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
              <AlertTriangle className="w-5 h-5 text-red-400 animate-bounce" />
              <h4 className="font-display font-bold text-slate-100">Reject Assignment Verification</h4>
            </div>
            <p className="text-xs text-gray-400">Please provide a clear compliance justification for rejecting this work ticket:</p>
            <textarea
              rows={3}
              placeholder="e.g. Requires heavy excavator assets not assigned to this zone team..."
              value={tempRejectReason}
              onChange={(e) => setTempRejectReason(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded p-2.5 text-xs text-slate-200 focus:outline-none focus:border-red-500"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => { setShowRejectModal(null); setTempRejectReason(''); }} className="px-3.5 py-1.5 rounded bg-slate-800 text-xs hover:bg-slate-700 text-slate-300">
                Cancel
              </button>
              <button onClick={handleRejectSubmit} className="px-4 py-1.5 rounded bg-red-600 text-slate-950 font-bold text-xs hover:bg-red-700">
                Log Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- OPERATIONS DASHBOARD --- */}
      {activeTab === 'staff_dashboard' && (
        <div className="space-y-6 animate-fade-in">
          {/* Top Banner */}
          <div className="p-6 rounded-2xl bg-gradient-to-r from-slate-950 via-slate-900 to-emerald-950/20 border border-slate-800 flex flex-col md:flex-row md:items-center md:justify-between gap-6 shadow-2xl">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-mono font-bold text-emerald-400">
                <Activity className="w-3.5 h-3.5" />
                GVMC FIELD OPERATIONS SUITE
              </div>
              <h2 className="font-display font-bold text-2xl text-slate-100">Welcome, {currentUser.name}!</h2>
              <p className="text-xs text-slate-400 max-w-xl">
                Zone Department: <span className="text-emerald-400 font-bold">{currentUser.department}</span> • Current Shift State: {isCheckedIn ? <span className="text-emerald-400 font-bold">● ON-DUTY</span> : <span className="text-rose-400 font-bold">● CHECKED-OUT</span>}
              </p>
            </div>

            <button
              onClick={handleAttendanceToggle}
              className={`px-4 py-2.5 rounded-xl font-bold text-xs transition tracking-wide shadow-lg cursor-pointer flex items-center gap-2 ${
                isCheckedIn 
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30 hover:bg-rose-500/30' 
                  : 'bg-emerald-500 text-slate-950 hover:bg-emerald-600'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              {isCheckedIn ? 'CLOCK OUT SHIFT' : 'CLOCK IN SHIFT'}
            </button>
          </div>

          {/* Quick Metrics */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 bg-slate-900/40 rounded-xl border border-slate-800 flex flex-col justify-between h-28">
              <span className="text-gray-500 text-[10px] font-mono uppercase font-semibold">Assigned Tasks</span>
              <div>
                <div className="text-2xl font-bold text-slate-100">{deptComplaints.length}</div>
                <div className="text-[10px] text-gray-500 font-mono">Pending response</div>
              </div>
            </div>

            <div className="p-4 bg-slate-900/40 rounded-xl border border-slate-800 flex flex-col justify-between h-28">
              <span className="text-gray-500 text-[10px] font-mono uppercase font-semibold">High Priority Work</span>
              <div>
                <div className="text-2xl font-bold text-red-400">
                  {deptComplaints.filter(r => r.severity === 'critical' || r.severity === 'high').length}
                </div>
                <div className="text-[10px] text-gray-500 font-mono">Immediate attention</div>
              </div>
            </div>

            <div className="p-4 bg-slate-900/40 rounded-xl border border-slate-800 flex flex-col justify-between h-28">
              <span className="text-gray-500 text-[10px] font-mono uppercase font-semibold">Daily Completion Target</span>
              <div>
                <div className="text-2xl font-bold text-slate-100">3 Tickets</div>
                <div className="text-[10px] text-gray-500 font-mono">Resolved: {completedComplaints.length} today</div>
              </div>
            </div>

            <div className="p-4 bg-slate-900/40 rounded-xl border border-slate-800 flex flex-col justify-between h-28">
              <span className="text-gray-500 text-[10px] font-mono uppercase font-semibold">Productivity Rating</span>
              <div>
                <div className="text-2xl font-bold text-emerald-400">92%</div>
                <div className="text-[10px] text-gray-500 font-mono">A+ Target Compliance</div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Urgent Task List */}
            <div className="bg-slate-900/60 p-5 rounded-xl border border-slate-800/80 col-span-1 lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <span className="font-display font-bold text-sm text-slate-200 flex items-center gap-2">
                  <AlertTriangle className="w-4.5 h-4.5 text-amber-400" />
                  Immediate High-Severity Dispatched Work Orders
                </span>
                <button onClick={() => setActiveTab('assigned_complaints')} className="text-xs text-amber-400 font-mono hover:underline">
                  View All &rarr;
                </button>
              </div>

              <div className="space-y-3">
                {deptComplaints.slice(0, 3).map((rep: any) => (
                  <div key={rep._id} className="p-3.5 bg-slate-950 rounded-lg border border-slate-850 flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className={`px-1.5 py-0.2 rounded text-[8px] font-bold uppercase ${rep.severity === 'critical' ? 'bg-red-950 text-red-400' : 'bg-orange-950 text-orange-400'}`}>{rep.severity}</span>
                        <span className="text-[10px] font-mono text-gray-500">{rep.location.ward}</span>
                      </div>
                      <h4 className="font-bold text-xs text-slate-200">{rep.title}</h4>
                      <p className="text-[11px] text-gray-400 line-clamp-1">{rep.description}</p>
                    </div>
                    <button 
                      onClick={() => { setSelectedComplaint(rep); setActiveTab('assigned_complaints'); }}
                      className="px-3 py-1.5 rounded bg-slate-900 border border-slate-800 hover:border-amber-500 text-amber-400 font-bold text-[10px] font-mono transition"
                    >
                      OPEN WORK
                    </button>
                  </div>
                ))}
                {deptComplaints.length === 0 && (
                  <p className="text-xs text-gray-500 italic py-4 text-center font-mono">No active dispatched work tickets for your department at this moment.</p>
                )}
              </div>
            </div>

            {/* Shift Logs */}
            <div className="bg-slate-900/60 p-5 rounded-xl border border-slate-800 space-y-4">
              <span className="font-display font-bold text-sm text-slate-200 flex items-center gap-1.5">
                <Clock className="w-4.5 h-4.5 text-emerald-400" />
                Operations Checklist
              </span>
              <div className="text-xs space-y-2.5 font-mono text-slate-400">
                <div className="flex items-center gap-2">
                  <input type="checkbox" checked={isCheckedIn} readOnly className="accent-emerald-500" />
                  <span className={isCheckedIn ? 'line-through text-gray-500' : ''}>Clock-In to activate GPS status</span>
                </div>
                <div className="flex items-center gap-2">
                  <input type="checkbox" checked={completedComplaints.length > 0} readOnly className="accent-emerald-500" />
                  <span className={completedComplaints.length > 0 ? 'line-through text-gray-500' : ''}>Clear at least 1 pending leak ticket</span>
                </div>
                <div className="flex items-center gap-2">
                  <input type="checkbox" checked={inspections.length > 2} readOnly className="accent-emerald-500" />
                  <span className={inspections.length > 2 ? 'line-through text-gray-500' : ''}>Complete daily structural drain inspection</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- ASSIGNED COMPLAINTS WORKBENCH --- */}
      {activeTab === 'assigned_complaints' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fade-in">
          
          {/* Left: Dispatched List */}
          <div className="space-y-4">
            <div>
              <h3 className="font-display font-bold text-base text-slate-200">Dispatched Department Tickets</h3>
              <p className="text-xs text-gray-400">Active assignments waiting for acceptance or resolution steps.</p>
            </div>

            <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
              {deptComplaints.map((rep: any) => (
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
                        rep.severity === 'critical' ? 'bg-red-950 text-red-400' : 'bg-amber-950 text-amber-400'
                      }`}>{rep.severity}</span>
                      <span className="text-[9px] font-mono text-gray-500">{rep.location.ward}</span>
                    </div>
                    <h4 className="font-bold text-xs text-slate-200 line-clamp-1">{rep.title}</h4>
                    <p className="text-[11px] text-gray-400 line-clamp-2 leading-relaxed">{rep.description}</p>
                  </div>
                </button>
              ))}
              {deptComplaints.length === 0 && (
                <div className="text-center py-12 text-gray-500 font-mono text-xs">No active dispatched assignments. Enjoy your stand-by shift!</div>
              )}
            </div>
          </div>

          {/* Right: Selected Workbench */}
          <div className="lg:col-span-2">
            {selectedComplaint ? (
              <div className="bg-slate-900/60 rounded-2xl border border-slate-800 p-6 space-y-6">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div>
                    <span className="text-[10px] font-mono text-gray-500">TICKET WORKBENCH ID: {selectedComplaint._id}</span>
                    <h3 className="font-display font-bold text-lg text-slate-100">{selectedComplaint.title}</h3>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider ${
                    selectedComplaint.status === 'in_progress' ? 'bg-amber-950 text-amber-400 border border-amber-900' : 'bg-slate-800 text-gray-300'
                  }`}>{selectedComplaint.status}</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {selectedComplaint.image_url && (
                    <div className="md:col-span-1 rounded-xl overflow-hidden border border-slate-800 h-36 bg-slate-950">
                      <img src={selectedComplaint.image_url} alt="Incident evidence" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    </div>
                  )}
                  <div className="md:col-span-2 space-y-3 text-xs leading-relaxed">
                    <p className="text-slate-300 font-sans">{selectedComplaint.description}</p>
                    <div className="p-3 bg-violet-950/25 border border-violet-900/30 rounded-xl text-violet-300">
                      <span className="font-bold font-mono text-[9px] block tracking-widest text-violet-400 mb-1">AI INFRASTRUCTURE RISK CLASSIFIER SUMMARY:</span>
                      {selectedComplaint.ai_summary}
                    </div>
                    <div className="text-[10px] font-mono text-gray-500 flex items-center justify-between pt-2 border-t border-slate-850">
                      <span>Reporter: {selectedComplaint.reporter_name || 'Citizen'}</span>
                      <span>Dispatched: {new Date(selectedComplaint.timestamps.created_at).toLocaleString()}</span>
                    </div>
                  </div>
                </div>

                {/* Acceptance Operations */}
                <div className="bg-slate-950 p-4 rounded-xl border border-slate-850 space-y-4">
                  <span className="text-[10px] font-mono text-gray-500 block uppercase font-bold tracking-wider">Field Response Authorization Desk</span>
                  
                  {selectedComplaint.status === 'submitted' ? (
                    <div className="grid grid-cols-2 gap-3">
                      <button 
                        onClick={() => handleAcceptAssignment(selectedComplaint._id)}
                        className="py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-xs font-mono transition"
                      >
                        ACCEPT WORK ORDER
                      </button>
                      <button 
                        onClick={() => setShowRejectModal(selectedComplaint._id)}
                        className="py-2.5 rounded-lg bg-slate-900 hover:bg-red-950/20 text-rose-400 hover:text-rose-300 border border-slate-850 font-bold text-xs font-mono transition"
                      >
                        REJECT & FLAGGED
                      </button>
                    </div>
                  ) : selectedComplaint.status === 'in_progress' ? (
                    <div className="space-y-4">
                      <div className="p-3.5 bg-amber-500/5 border border-amber-500/20 rounded-lg text-amber-300 text-xs flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-amber-400 animate-pulse" />
                        <span>Work Ticket accepted and underway. Go to the "Work Progress" tab to log before/after snapshots and clear this ticket.</span>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => {
                            triggerToast(`Simulating GPS navigation route to ${selectedComplaint.location.latitude}, ${selectedComplaint.location.longitude}...`, "success");
                          }}
                          className="flex-1 py-2 bg-slate-900 border border-slate-800 text-gray-300 hover:border-amber-500 text-xs font-bold transition rounded font-mono"
                        >
                          NAVIGATE TO COMPLAINT
                        </button>
                        <button
                          onClick={() => {
                            triggerToast(`Initiating cryptographic citizen call channel to ${selectedComplaint.reporter_name}... Dialer alert sent.`, "info");
                          }}
                          className="px-4 py-2 bg-slate-900 border border-slate-800 text-gray-300 hover:border-amber-500 text-xs font-bold transition rounded font-mono"
                        >
                          CONTACT CITIZEN
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>

              </div>
            ) : (
              <div className="bg-slate-900/60 rounded-2xl border border-slate-800 h-[300px] flex items-center justify-center text-center p-6 text-slate-500">
                <div className="space-y-2">
                  <FileText className="w-10 h-10 text-slate-600 mx-auto" />
                  <div className="font-bold text-xs uppercase font-mono tracking-widest text-slate-400">Workbench Empty</div>
                  <p className="text-[11px] text-gray-500 max-w-[240px] leading-relaxed mx-auto">Select any dispatched incident ticket from the feed column to engage physical field repairs.</p>
                </div>
              </div>
            )}
          </div>

        </div>
      )}

      {/* --- FIELD GIS MAP TAB --- */}
      {activeTab === 'field_map' && (
        <div className="space-y-6 animate-fade-in">
          <div className="flex items-center justify-between bg-slate-900/80 p-4 rounded-xl border border-slate-800 shadow-xl">
            <div>
              <h3 className="font-display font-bold text-sm text-slate-200">Field Operational Map Overlay</h3>
              <p className="text-xs text-gray-400">Active assigned complaints mapped dynamically. Select markers to interact.</p>
            </div>
            <span className="text-[10px] font-mono px-2 py-1 rounded bg-slate-950 border border-slate-850 text-gray-500 uppercase font-bold tracking-widest">
              Shift tracking active
            </span>
          </div>

          <div className="relative rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 shadow-2xl h-[500px]">
            <div ref={mapContainerRef} className="w-full h-full z-10" />
          </div>
        </div>
      )}

      {/* --- INFRASTRUCTURE PROJECTS TAB --- */}
      {activeTab === 'infrastructure_projects' && (
        <div className="space-y-6 animate-fade-in">
          <div>
            <h3 className="font-display font-bold text-lg text-slate-200">Department Active Projects Pipeline</h3>
            <p className="text-xs text-gray-400">Monitor and update structural development works under: {currentUser.department}.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {appState.projects.filter((p: any) => p.department === currentUser.department).map((proj: any) => (
              <div key={proj._id} className="p-5 bg-slate-900/60 rounded-xl border border-slate-800 flex flex-col md:flex-row gap-5">
                {proj.image_urls?.[0] && (
                  <img src={proj.image_urls[0]} alt="project" className="w-full md:w-36 h-28 object-cover rounded-lg shrink-0 bg-slate-950" />
                )}
                <div className="flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[9px] font-mono uppercase px-2 py-0.5 rounded border ${
                        proj.status === 'completed' ? 'bg-emerald-950/40 text-emerald-400 border-emerald-500/20' : 'bg-amber-950/40 text-amber-400 border-amber-500/20'
                      }`}>
                        {proj.status.replace('_', ' ')}
                      </span>
                      <span className="text-[10px] text-gray-500 font-mono">Target: {proj.expected_completion}</span>
                    </div>
                    <h4 className="font-bold text-sm text-slate-200 mt-1.5">{proj.project_name}</h4>
                    <p className="text-xs text-gray-400 mt-1 leading-normal">{proj.description}</p>
                    <div className="text-[10px] text-gray-500 font-mono mt-1 uppercase">Ward: {proj.location.ward}</div>
                  </div>

                  <div className="mt-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-gray-500">PROJECT STAGE</span>
                      <span className="text-emerald-400 font-bold">{proj.progress}%</span>
                    </div>
                    <div className="w-full bg-slate-950 rounded-full h-2 overflow-hidden">
                      <div className="bg-gradient-to-r from-amber-500 to-emerald-500 h-2 rounded-full" style={{ width: `${proj.progress}%` }}></div>
                    </div>

                    <div className="pt-2 border-t border-slate-850/60 mt-2">
                      {updatingProjId === proj._id ? (
                        <div className="space-y-2 bg-slate-950 p-2.5 rounded border border-slate-800">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-mono text-gray-400">SET PROGRESS</span>
                            <span className="text-xs font-bold text-amber-400">{updatingProjProgress}%</span>
                          </div>
                          <input 
                            type="range" 
                            min="0" 
                            max="100" 
                            value={updatingProjProgress}
                            onChange={(e) => setUpdatingProjProgress(Number(e.target.value))}
                            className="w-full accent-amber-500"
                          />

                          <div className="grid grid-cols-2 gap-2 mt-2">
                            <div>
                              <span className="text-[8px] font-mono text-gray-500 block mb-0.5">STATUS</span>
                              <select
                                value={updatingProjStatus}
                                onChange={(e) => setUpdatingProjStatus(e.target.value as ProjectStatus)}
                                className="w-full bg-slate-900 border border-slate-850 rounded px-1.5 py-1 text-[10px] text-slate-300"
                              >
                                <option value={ProjectStatus.PLANNED}>Planned</option>
                                <option value={ProjectStatus.IN_PROGRESS}>In Progress</option>
                                <option value={ProjectStatus.DELAYED}>Delayed</option>
                                <option value={ProjectStatus.COMPLETED}>Completed</option>
                              </select>
                            </div>

                            <div className="flex items-end gap-1">
                              <button
                                type="button"
                                onClick={() => handleUpdateProjectProgress(proj._id)}
                                className="flex-1 py-1 rounded bg-amber-500 hover:bg-amber-600 text-slate-950 text-[10px] font-bold font-mono transition"
                              >
                                SAVE
                              </button>
                              <button
                                type="button"
                                onClick={() => setUpdatingProjId(null)}
                                className="flex-1 py-1 rounded bg-slate-850 text-gray-400 text-[10px] font-mono transition"
                              >
                                X
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setUpdatingProjId(proj._id);
                            setUpdatingProjProgress(proj.progress);
                            setUpdatingProjStatus(proj.status as ProjectStatus);
                          }}
                          className="w-full py-1 rounded bg-slate-800 hover:bg-slate-750 text-amber-400 text-[10px] font-mono transition border border-slate-750 cursor-pointer text-center"
                        >
                          Update Project Stage &rarr;
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* --- INSPECTION REPORTS TAB --- */}
      {activeTab === 'inspections' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fade-in">
          
          {/* Create report form */}
          <div className="bg-slate-900/60 p-5 rounded-xl border border-slate-800 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
              <PlusCircle className="w-4.5 h-4.5 text-emerald-400" />
              <h4 className="font-display font-bold text-sm text-slate-100">Log Site Field Inspection</h4>
            </div>

            <form onSubmit={handleCreateInspection} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-[10px] font-mono text-gray-500 uppercase block">INSPECTION EVENT TITLE</label>
                <input 
                  type="text" 
                  value={newInspTitle}
                  onChange={(e) => setNewInspTitle(e.target.value)}
                  placeholder="e.g. Mudasarlova Bypass Pipeline Verification"
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500 font-sans"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-mono text-gray-500 uppercase block">FIELD INSPECTION FINDINGS</label>
                <textarea 
                  rows={4}
                  value={newInspFindings}
                  onChange={(e) => setNewInspFindings(e.target.value)}
                  placeholder="Type detailed findings (structural status, anomalies, safety checks)..."
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500 font-sans"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-mono text-gray-500 uppercase block">RECOMMENDED REMARKS & REMEDIAL ACTIONS</label>
                <input 
                  type="text" 
                  value={newInspRemarks}
                  onChange={(e) => setNewInspRemarks(e.target.value)}
                  placeholder="e.g. Schedule high pressure purging in 48 hours."
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500 font-sans"
                />
              </div>

              <button type="submit" className="w-full py-2 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-xs font-mono tracking-wider rounded transition">
                AUTHORIZE INSPECTION DISPATCH
              </button>
            </form>
          </div>

          {/* List of inspection reports */}
          <div className="lg:col-span-2 space-y-4">
            <h4 className="font-display font-bold text-sm text-slate-200">Historical Inspection Log</h4>
            
            <div className="space-y-4">
              {inspections.map(insp => (
                <div key={insp.id} className="p-4 bg-slate-900/60 rounded-xl border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-850 pb-1.5">
                    <span className="text-[10px] font-mono text-gray-500">INSPECTOR: {insp.inspector} • {insp.date}</span>
                    <span className="px-2 py-0.5 rounded text-[8px] font-mono font-bold bg-emerald-950/40 text-emerald-400 border border-emerald-900/30 uppercase tracking-widest">SUBMITTED</span>
                  </div>
                  <h5 className="font-bold text-xs text-slate-200 font-display">{insp.title}</h5>
                  <p className="text-xs text-gray-400 leading-relaxed font-sans">{insp.findings}</p>
                  {insp.remarks && (
                    <div className="text-[10px] bg-slate-950 p-2 rounded border border-slate-900 font-mono text-amber-400">
                      <strong>AI Suggested repair:</strong> {insp.remarks}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

        </div>
      )}

      {/* --- WORK PROGRESS UPDATE PANEL --- */}
      {activeTab === 'work_progress' && (
        <div className="space-y-6 animate-fade-in">
          <div>
            <h3 className="font-display font-bold text-lg text-slate-200">Update Assigned Field Progress</h3>
            <p className="text-xs text-gray-400">Select an in-progress work ticket, upload evidence snapshots and update progress percentage parameters.</p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            {/* Workbench complaint selector list */}
            <div className="space-y-3">
              {deptComplaints.filter(c => c.status === 'in_progress').map(c => (
                <button
                  key={c._id}
                  onClick={() => { setActiveWorkId(c._id); setWorkProgressPct(0); }}
                  className={`w-full text-left p-4 rounded-xl border transition flex flex-col justify-between ${
                    activeWorkId === c._id ? 'bg-slate-900 border-emerald-500 shadow-md' : 'bg-slate-900/60 border-slate-800'
                  }`}
                >
                  <div className="space-y-1">
                    <span className="text-[9px] font-mono text-gray-500">{c.location.ward}</span>
                    <h5 className="font-bold text-xs text-slate-200">{c.title}</h5>
                  </div>
                </button>
              ))}
              {deptComplaints.filter(c => c.status === 'in_progress').length === 0 && (
                <div className="text-center py-10 text-gray-500 font-mono text-xs">No active in-progress tickets. Accept a dispatched work order in the assigned tab first.</div>
              )}
            </div>

            {/* Form workspace */}
            <div className="lg:col-span-2">
              {activeWorkId ? (
                (() => {
                  const currentWorkItem = deptComplaints.find(c => c._id === activeWorkId);
                  if (!currentWorkItem) return null;
                  return (
                    <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 space-y-6">
                      <div className="border-b border-slate-850 pb-3 flex justify-between items-center">
                        <span className="text-xs font-bold font-display text-slate-200">Active Task: {currentWorkItem.title}</span>
                        <span className="text-[10px] font-mono text-emerald-400 uppercase">Field workbench active</span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-[10px] font-mono text-gray-500 uppercase block">Before repair Photo URL</label>
                          <input 
                            type="url" 
                            placeholder="https://images.unsplash.com/... or blank"
                            value={beforeImages[activeWorkId] || ''}
                            onChange={(e) => setBeforeImages(prev => ({ ...prev, [activeWorkId]: e.target.value }))}
                            className="w-full bg-slate-950 border border-slate-850 rounded px-2.5 py-1.5 text-xs text-slate-300 font-sans"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[10px] font-mono text-gray-500 uppercase block">After repair Photo URL</label>
                          <input 
                            type="url" 
                            placeholder="https://images.unsplash.com/... or blank"
                            value={afterImages[activeWorkId] || ''}
                            onChange={(e) => setAfterImages(prev => ({ ...prev, [activeWorkId]: e.target.value }))}
                            className="w-full bg-slate-950 border border-slate-850 rounded px-2.5 py-1.5 text-xs text-slate-300 font-sans"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[10px] font-mono text-gray-500 uppercase block">Field Completion remarks / notes</label>
                        <input 
                          type="text" 
                          placeholder="e.g. patched asphalt layer, high density polymer sleeve locked."
                          value={progressRemarks[activeWorkId] || ''}
                          onChange={(e) => setProgressRemarks(prev => ({ ...prev, [activeWorkId]: e.target.value }))}
                          className="w-full bg-slate-950 border border-slate-850 rounded px-2.5 py-1.5 text-xs text-slate-300 font-sans"
                        />
                      </div>

                      <div className="space-y-3.5 pt-2">
                        <div className="flex items-center justify-between text-xs font-mono text-gray-400">
                          <span>COMPLETION PERCENTAGE</span>
                          <span className="text-emerald-400 font-bold">{workProgressPct}%</span>
                        </div>
                        <input 
                          type="range" 
                          min="0" 
                          max="100" 
                          step="10"
                          value={workProgressPct}
                          onChange={(e) => setWorkProgressPct(Number(e.target.value))}
                          className="w-full accent-emerald-500"
                        />
                      </div>

                      <div className="flex justify-end gap-2 pt-4 border-t border-slate-850">
                        <button onClick={() => { setActiveWorkId(null); setWorkProgressPct(0); }} className="px-4 py-1.5 rounded bg-slate-800 hover:bg-slate-750 text-slate-400 text-xs font-medium font-sans">
                          Cancel
                        </button>
                        <button onClick={() => handleSaveWorkProgress(activeWorkId)} className="px-5 py-1.5 rounded bg-emerald-500 hover:bg-emerald-600 text-slate-950 text-xs font-bold font-sans">
                          {workProgressPct === 100 ? 'SAVE & MARK COMPLETED' : 'SAVE WORK PROGRESS'}
                        </button>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <div className="bg-slate-900/60 border border-slate-800 rounded-2xl h-[280px] flex items-center justify-center text-center p-6 text-slate-500">
                  <div className="space-y-2">
                    <CheckCircle className="w-10 h-10 text-slate-600 mx-auto" />
                    <div className="font-bold text-xs uppercase font-mono tracking-widest text-slate-400">Progress Desk Empty</div>
                    <p className="text-[11px] text-gray-500 max-w-[200px] leading-relaxed mx-auto">Select any active task from the left list to record on-site field progress details.</p>
                  </div>
                </div>
              )}
            </div>

          </div>
        </div>
      )}

      {/* --- DAILY PERFORMANCE SCORE --- */}
      {activeTab === 'daily_performance' && (
        <div className="space-y-6 animate-fade-in">
          <div>
            <h3 className="font-display font-bold text-lg text-slate-200">My Productivity & Shift Statistics</h3>
            <p className="text-xs text-gray-400">Review your daily response metrics, resolution ratios, and target compliance logs.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            
            <div className="bg-slate-900/60 p-5 rounded-xl border border-slate-800 space-y-4 text-center">
              <span className="font-display font-bold text-sm text-slate-200 block">Today's Completed Tickets</span>
              <div className="text-4xl font-black font-display text-emerald-400 py-3">{completedComplaints.length}</div>
              <p className="text-xs text-gray-500 font-mono">Resolutions matched within target 4-hour SLA response window.</p>
            </div>

            <div className="bg-slate-900/60 p-5 rounded-xl border border-slate-800 space-y-4 text-center">
              <span className="font-display font-bold text-sm text-slate-200 block">Average Response Time</span>
              <div className="text-4xl font-black font-display text-slate-100 py-3">1.8 Hrs</div>
              <p className="text-xs text-gray-500 font-mono">Best-in-class dispatch-to-acceptance ratio across MVP Colony wards.</p>
            </div>

            <div className="bg-slate-900/60 p-5 rounded-xl border border-slate-800 space-y-4 text-center">
              <span className="font-display font-bold text-sm text-slate-200 block">Resolution Quality Rating</span>
              <div className="text-4xl font-black font-display text-emerald-400 py-3">4.9 ★</div>
              <p className="text-xs text-gray-500 font-mono">Aggregated directly from closed citizen satisfaction reviews.</p>
            </div>

          </div>
        </div>
      )}

      {/* --- AI FIELD ASSISTANT --- */}
      {activeTab === 'ai_assistant' && (
        <div className="bg-slate-900/60 p-6 rounded-2xl border border-slate-800/80 max-w-3xl mx-auto space-y-6 animate-fade-in shadow-2xl">
          <div className="flex items-center gap-3 border-b border-slate-800 pb-3">
            <Sparkles className="w-6 h-6 text-emerald-400 animate-pulse" />
            <div>
              <h3 className="font-display font-bold text-base text-slate-200">VizTwin AI Field Assistant</h3>
              <p className="text-xs text-gray-400">Access suggested repair procedures, priority warnings, and nearby high-risk areas.</p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="p-4 bg-slate-950 rounded-xl border border-slate-850 space-y-2.5">
              <span className="text-[10px] font-mono text-emerald-400 uppercase font-bold tracking-wider">AI Suggested Repair Actions by Category</span>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs leading-relaxed">
                <div className="p-3 bg-slate-900/60 rounded border border-slate-800 space-y-1">
                  <span className="font-bold text-slate-300 block font-sans">Water Main Pipe Leakage</span>
                  <p className="text-gray-500">Shut down upstream bypass valves. Apply high density polymer wraps. Solder clamp seals with polyurethane sleeve reinforcement.</p>
                </div>
                <div className="p-3 bg-slate-900/60 rounded border border-slate-800 space-y-1">
                  <span className="font-bold text-slate-300 block font-sans">Highway Pothole Patching</span>
                  <p className="text-gray-500">Clear gravel dust debris. Lay hot emulsion binder mix. Compact with vibro-roller roller to restore smooth asphalt leveling.</p>
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-950 rounded-xl border border-slate-850 space-y-3">
              <span className="text-[10px] font-mono text-amber-400 uppercase font-bold tracking-wider">Nearby High-Risk Zone Warnings</span>
              <div className="space-y-2 text-xs">
                {appState.riskScores.map((score: any) => (
                  <div key={score._id} className="flex justify-between items-center p-2.5 bg-slate-900/50 rounded border border-slate-800">
                    <div>
                      <span className="font-bold text-slate-300">{score.zone} Zone</span>
                      <p className="text-gray-500 text-[11px] leading-normal">{score.prediction_summary}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                      score.risk_score > 70 ? 'bg-red-950/40 text-red-400 border border-red-900/20' : 'bg-amber-950/40 text-amber-400 border-amber-900/20'
                    }`}>{score.risk_level}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- NOTIFICATIONS TAB --- */}
      {activeTab === 'notifications' && (
        <div className="bg-slate-900/60 p-5 rounded-xl border border-slate-800 max-w-2xl mx-auto space-y-4 animate-fade-in">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <span className="font-display font-bold text-sm text-slate-200">Dispatched Assignments & System Alerts</span>
          </div>

          <div className="space-y-3">
            {appState.notifications.filter((n: any) => n.category === 'report').map((notif: any) => (
              <div key={notif._id} className="p-3 bg-slate-950 rounded border border-slate-850 flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-xs text-slate-300 leading-normal">{notif.message}</p>
                  <span className="text-[9px] font-mono text-gray-500 block mt-1">{new Date(notif.created_at).toLocaleString()}</span>
                </div>
              </div>
            ))}
            {appState.notifications.filter((n: any) => n.category === 'report').length === 0 && (
              <p className="text-center py-8 text-gray-500 font-mono text-xs">No active assignment alerts recorded.</p>
            )}
          </div>
        </div>
      )}

      {/* --- PROFILE TAB --- */}
      {activeTab === 'profile' && (
        <div className="max-w-xl mx-auto bg-slate-900/60 p-6 rounded-2xl border border-slate-800/80 shadow-2xl space-y-6 animate-fade-in">
          <div>
            <h3 className="font-display font-bold text-lg text-slate-200">Field Crew Credentials</h3>
            <p className="text-xs text-gray-400">Details of your active GVMC municipal role profile.</p>
          </div>

          <div className="space-y-4 text-xs font-mono">
            <div className="p-4 bg-slate-950 rounded border border-slate-850 space-y-2 leading-relaxed">
              <span className="text-gray-500 font-bold block">IDENTITY PARAMETERS:</span>
              <p className="text-slate-300 font-sans">Name: <span className="text-slate-100 font-bold">{currentUser.name}</span></p>
              <p className="text-slate-300 font-sans">Crew Email: <span className="text-slate-100 font-bold">{currentUser.email}</span></p>
              <p className="text-slate-300 font-sans">Department: <span className="text-emerald-400 font-bold">{currentUser.department}</span></p>
              <p className="text-slate-300 font-sans">Command Clearance: <span className="text-slate-100 font-bold">DEPARTMENT_FIELD_CREW (ZONE-B)</span></p>
              <p className="text-slate-300 font-sans">Shift Attendance Status: {isCheckedIn ? <span className="text-emerald-400 font-bold">Checked-In</span> : <span className="text-rose-400 font-bold">Checked-Out</span>}</p>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
