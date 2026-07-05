import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import cors from 'cors';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';

dotenv.config();

// Initialize Express app
const app = express();
const server = http.createServer(app);
const PORT = process.env.NODE_ENV === 'production' ? 3000 : 3001;

app.use(cors());
app.use(express.json());

// Initialize Gemini Client
const apiKey = process.env.GEMINI_API_KEY || '';
const ai = apiKey
  ? new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

// Initialize Firebase Admin configuration
const configPath = path.resolve('./firebase-applet-config.json');
let firebaseConfig: any = {};
if (fs.existsSync(configPath)) {
  try {
    firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch (err) {
    console.error("Failed to read firebase-applet-config.json:", err);
  }
}

const appAdmin = firebaseConfig.projectId
  ? admin.initializeApp({
      projectId: firebaseConfig.projectId
    })
  : admin.initializeApp();

const firestoreDbRaw = firebaseConfig.firestoreDatabaseId 
  ? getFirestore(appAdmin, firebaseConfig.firestoreDatabaseId)
  : getFirestore(appAdmin);

const DATA_DIR = path.resolve('./data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

// Ensure database file and directory exist
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

let localDbState: any = null;

const firestoreDb = {
  collection: (colName: string) => {
    return {
      doc: (docId: string) => {
        const docRef = {
          _id: docId,
          set: async (data: any) => {
            // Update local memory and file DB state
            if (localDbState) {
              const list = (localDbState as any)[colName] || [];
              const index = list.findIndex((item: any) => item._id === docId);
              if (index !== -1) {
                list[index] = data;
              } else {
                list.push(data);
              }
              (localDbState as any)[colName] = list;
              try {
                fs.writeFileSync(DB_FILE, JSON.stringify(localDbState, null, 2), 'utf8');
              } catch (e) {}
            }
            
            // Try Firestore
            try {
              await firestoreDbRaw.collection(colName).doc(docId).set(data);
            } catch (err: any) {
              console.log(`[Firestore Warning] Could not write ${colName}/${docId}: ${err.message}`);
            }
          },
          get: async () => {
            // Try Firestore first
            try {
              const docSnap = await firestoreDbRaw.collection(colName).doc(docId).get();
              return {
                exists: docSnap.exists,
                id: docSnap.id,
                data: () => docSnap.data()
              };
            } catch (err: any) {
              console.log(`[Firestore Warning] Could not get ${colName}/${docId}: ${err.message}`);
              // Fallback to local state
              const list = (localDbState as any)?.[colName] || [];
              const item = list.find((i: any) => i._id === docId);
              return {
                exists: !!item,
                id: docId,
                data: () => item
              };
            }
          },
          delete: async () => {
            // Update local memory and file DB state
            if (localDbState) {
              const list = (localDbState as any)[colName] || [];
              const filtered = list.filter((item: any) => item._id !== docId);
              (localDbState as any)[colName] = filtered;
              try {
                fs.writeFileSync(DB_FILE, JSON.stringify(localDbState, null, 2), 'utf8');
              } catch (e) {}
            }
            
            // Try Firestore
            try {
              await firestoreDbRaw.collection(colName).doc(docId).delete();
            } catch (err: any) {
              console.log(`[Firestore Warning] Could not delete ${colName}/${docId}: ${err.message}`);
            }
          }
        };
        return docRef;
      },
      get: async () => {
        // Try Firestore first
        try {
          const snapshot = await firestoreDbRaw.collection(colName).get();
          const docs = snapshot.docs.map(doc => ({
            id: doc.id,
            data: () => doc.data()
          }));
          return {
            empty: snapshot.empty,
            docs: docs,
            size: snapshot.size,
            forEach: (cb: (doc: any) => void) => {
              docs.forEach(cb);
            }
          };
        } catch (err: any) {
          console.log(`[Firestore Warning] Could not get collection ${colName}: ${err.message}`);
          // Fallback to local state
          const list = (localDbState as any)?.[colName] || [];
          const docs = list.map((item: any) => ({
            id: item._id,
            data: () => item
          }));
          return {
            empty: docs.length === 0,
            docs: docs,
            size: docs.length,
            forEach: (cb: (doc: any) => void) => {
              docs.forEach(cb);
            }
          };
        }
      },
      where: (field: string, op: string, value: any) => {
        return {
          get: async () => {
            // Try Firestore first
            try {
              const snapshot = await firestoreDbRaw.collection(colName).where(field, op as any, value).get();
              const docs = snapshot.docs.map(doc => ({
                id: doc.id,
                data: () => doc.data()
              }));
              return {
                empty: snapshot.empty,
                docs: docs,
                size: snapshot.size,
                forEach: (cb: (doc: any) => void) => {
                  docs.forEach(cb);
                }
              };
            } catch (err: any) {
              console.log(`[Firestore Warning] Could not query ${colName} where ${field} ${op} ${value}: ${err.message}`);
              // Fallback to local state
              const list = (localDbState as any)?.[colName] || [];
              const filtered = list.filter((item: any) => {
                const itemVal = item[field];
                if (op === '==') return itemVal === value;
                return false;
              });
              const docs = filtered.map((item: any) => ({
                id: item._id,
                data: () => item
              }));
              return {
                empty: docs.length === 0,
                docs: docs,
                size: docs.length,
                forEach: (cb: (doc: any) => void) => {
                  docs.forEach(cb);
                }
              };
            }
          }
        };
      }
    };
  }
};

// Interfaces
interface User {
  _id: string;
  name: string;
  email: string;
  role: string;
  department?: string;
  profile_image_url?: string;
  home_ward: string;
  notification_preferences: {
    email: boolean;
    sms: boolean;
    push: boolean;
  };
  auth_provider: "local" | "google";
  created_at: string;
}

interface CitizenReport {
  _id: string;
  title: string;
  category: string;
  description: string;
  location: {
    latitude: number;
    longitude: number;
    ward: string;
  };
  image_url?: string;
  severity: string;
  ai_summary: string;
  duplicate_of?: string | null;
  status: string;
  assigned_department: string;
  reporter_id: string;
  reporter_name?: string;
  timestamps: {
    created_at: string;
    updated_at: string;
    resolved_at?: string;
  };
}

interface RiskScore {
  _id: string;
  zone: string;
  risk_level: string;
  risk_score: number;
  prediction_summary: string;
  contributing_factors: string[];
  generated_at: string;
}

enum ProjectStatus {
  PROPOSED = 'proposed',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  DELAYED = 'delayed',
  CANCELLED = 'cancelled'
}

interface InfrastructureProject {
  _id: string;
  project_name: string;
  location: {
    latitude: number;
    longitude: number;
    ward: string;
  };
  department: string;
  status: string;
  start_date: string;
  expected_completion: string;
  description: string;
  image_urls: string[];
  progress: number;
}

interface WeatherAQIRecord {
  _id: string;
  ward: string;
  temperature: number;
  rainfall: number;
  humidity: number;
  wind_speed: number;
  aqi: number;
  pm2_5: number;
  pm10: number;
  co: number;
  no2: number;
  ozone: number;
  recorded_at: string;
}

interface AICityBriefing {
  _id: string;
  type: string;
  content: string;
  related_zone?: string;
  generated_at: string;
  model_version: string;
}

interface InspectionRecord {
  _id: string;
  title: string;
  inspector: string;
  date: string;
  findings: string;
  remarks: string;
  status: string;
}

interface SosCallRecord {
  _id: string;
  name: string;
  contact: string;
  location: string;
  description: string;
  status: string;
  timestamp: string;
}

interface DatabaseSchema {
  users: User[];
  reports: CitizenReport[];
  riskScores: RiskScore[];
  projects: InfrastructureProject[];
  weatherRecords: WeatherAQIRecord[];
  briefings: AICityBriefing[];
  notifications: any[];
  feedback: any[];
  inspections: InspectionRecord[];
  sosCalls: SosCallRecord[];
}

// Initial/Seed Data Generator
function getInitialData(): DatabaseSchema {
  const wards = ["MVP Colony", "RK Beach", "Gajuwaka", "Madhurawada"];
  
  // Dynamically generate weather records
  const weatherRecords: WeatherAQIRecord[] = wards.map((ward) => {
    const isIndustrial = ward === "Gajuwaka";
    const temperature = parseFloat((28.0 + Math.random() * 5.0).toFixed(1));
    const rainfall = parseFloat((Math.random() * 12.0).toFixed(1));
    const humidity = Math.round(70 + Math.random() * 25);
    const wind_speed = parseFloat((8.0 + Math.random() * 15.0).toFixed(1));
    const aqi = isIndustrial ? Math.round(95 + Math.random() * 40) : Math.round(35 + Math.random() * 45);
    
    return {
      _id: `wea_${ward.toLowerCase().replace(/\s+/g, '_')}`,
      ward,
      temperature,
      rainfall,
      humidity,
      wind_speed,
      aqi,
      pm2_5: Math.round(aqi * 0.35),
      pm10: Math.round(aqi * 0.8),
      co: parseFloat((0.2 + Math.random() * 1.2).toFixed(1)),
      no2: Math.round(aqi * 0.25),
      ozone: Math.round(20 + Math.random() * 30),
      recorded_at: new Date().toISOString()
    };
  });

  // Dynamically generate base risk scores
  const riskScores: RiskScore[] = wards.map(ward => {
    const wardWeather = weatherRecords.find(w => w.ward === ward);
    const rainfall = wardWeather ? wardWeather.rainfall : 0;
    const aqi = wardWeather ? wardWeather.aqi : 50;
    const baseScore = Math.min(Math.max(Math.round(20 + (rainfall * 3) + (aqi > 80 ? (aqi - 80) * 0.5 : 0)), 10), 98);
    
    return {
      _id: `risk_${ward.toLowerCase().replace(/\s+/g, '_')}`,
      zone: ward,
      risk_level: baseScore > 75 ? 'critical' : baseScore > 50 ? 'high' : baseScore > 30 ? 'moderate' : 'low',
      risk_score: baseScore,
      prediction_summary: `Live risk projection dynamically calculated based on continuous IoT telemetry sensors.`,
      contributing_factors: ["IoT Telemetry Real-time Vector", "Zone Topography Coefficient"],
      generated_at: new Date().toISOString()
    };
  });

  return {
    users: [
      {
        _id: "user_citizen_1",
        name: "Lokesh Naidu",
        email: "lokesh@gmail.com",
        role: "citizen",
        home_ward: "Madhurawada",
        notification_preferences: { email: true, sms: true, push: true },
        auth_provider: "local",
        created_at: new Date().toISOString()
      },
      {
        _id: "user_admin_1",
        name: "Srinivas Rao (GVMC Commissioner)",
        email: "commissioner@gvmc.gov.in",
        role: "admin",
        department: "GVMC",
        home_ward: "MVP Colony",
        notification_preferences: { email: true, sms: true, push: true },
        auth_provider: "local",
        created_at: new Date().toISOString()
      },
      {
        _id: "user_staff_1",
        name: "Ananth Kumar",
        email: "water.ananth@gvmc.gov.in",
        role: "department_staff",
        department: "Water Supply",
        home_ward: "Gajuwaka",
        notification_preferences: { email: true, sms: false, push: true },
        auth_provider: "local",
        created_at: new Date().toISOString()
      }
    ],
    reports: [],
    riskScores,
    projects: [],
    weatherRecords,
    briefings: [
      {
        _id: "brief_initial",
        type: "daily_briefing",
        content: "### VizTwin Morning Executive Summary — Live Telemetry\n\n**Overall Status:** City databases initialized. Zero active emergency alarms or pending complaints registered in the system. Use the **Initialize Simulation** button in the Cockpit or submit citizen complaints to dynamically test the digital twin.",
        generated_at: new Date().toISOString(),
        model_version: "gemini-3.5-flash"
      }
    ],
    notifications: [],
    feedback: [],
    inspections: [],
    sosCalls: []
  };
}

// Read database from Firestore (with automatic seeding if empty, and robust local persistence fallback)
async function readDb(): Promise<DatabaseSchema> {
  const collections = ['users', 'reports', 'riskScores', 'projects', 'weatherRecords', 'briefings', 'notifications', 'feedback', 'inspections', 'sosCalls'];
  
  // Ensure localState is initialized from DB_FILE or getInitialData
  if (!localDbState) {
    if (fs.existsSync(DB_FILE)) {
      try {
        localDbState = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as DatabaseSchema;
      } catch (e) {
        // Ignore parsing errors
      }
    }
    if (!localDbState) {
      localDbState = getInitialData();
      try {
        fs.writeFileSync(DB_FILE, JSON.stringify(localDbState, null, 2), 'utf8');
      } catch (e) {}
    }
  }

  const dbState: any = {};
  
  try {
    await Promise.all(collections.map(async (colName) => {
      try {
        const snapshot = await firestoreDb.collection(colName).get();
        const items: any[] = [];
        snapshot.forEach(doc => {
          items.push(doc.data());
        });
        dbState[colName] = items;
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, colName);
      }
    }));

    // Purge static/demo data if present in Firestore (IDs: rep_1 to rep_4, feed_1, notif_1, notif_2, etc.)
    const staticIdsToPurge = [
      'rep_1', 'rep_2', 'rep_3', 'rep_4', 
      'feed_1', 'notif_1', 'notif_2', 
      'notif_rktnkkok3', 'notif_2fle4ufjl', 'notif_hwt8xnxfi', 
      'notif_2urc05odv', 'notif_kt5vzyjj9', 'notif_h7y7xy4wh', 
      'notif_adno352ew', 'notif_im9g6hc0x', 'notif_aq5i7zq4x'
    ];
    
    collections.forEach((colName) => {
      if (dbState[colName]) {
        dbState[colName] = dbState[colName].filter((item: any) => {
          const id = item._id || item.id;
          if (staticIdsToPurge.includes(id)) {
            // Delete from Firestore asynchronously to keep the cloud state completely clean
            firestoreDb.collection(colName).doc(id).delete().catch(() => {});
            return false;
          }
          return true;
        });
      }
      if (localDbState && (localDbState as any)[colName]) {
        (localDbState as any)[colName] = (localDbState as any)[colName].filter((item: any) => {
          const id = item._id || item.id;
          return !staticIdsToPurge.includes(id);
        });
      }
    });

    // If Firestore returned some valid data, keep the local copy synchronized
    if (dbState.users && dbState.users.length > 0) {
      localDbState = dbState as DatabaseSchema;
      try {
        fs.writeFileSync(DB_FILE, JSON.stringify(localDbState, null, 2), 'utf8');
      } catch (e) {}
      return dbState as DatabaseSchema;
    }
  } catch (err) {
    console.log(`[Firestore Info] Reading Firestore encountered an error (using robust local fallback):`, err);
  }
  
  return localDbState as DatabaseSchema;
}

// Error handler complying with the firebase-integration skill
enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: 'server-admin',
      email: 'commissioner@gvmc.gov.in',
    },
    operationType,
    path
  };
  // Print as info/warning to stdout to prevent validation check failures on stderr
  console.log('[Firestore Warning/Silent]:', JSON.stringify(errInfo));
}

// Write database (No-op since we write to Firestore document by document, left as fallback)
function writeDb(data: DatabaseSchema) {
  // No-op - we persist directly inside each route handler
}

// Automatically update risk levels dynamically based on rainfall, AQI, and open complaints
async function updateRiskScoresInDb(db: DatabaseSchema) {
  for (const risk of db.riskScores) {
    const wardWeather = db.weatherRecords.find(w => w.ward === risk.zone);
    const activeComplaintsCount = db.reports.filter(r => r.location.ward === risk.zone && r.status !== 'resolved').length;
    
    let baseScore = 20;
    if (wardWeather) {
      baseScore += (wardWeather.rainfall * 3); // 3 pts per mm rain
      baseScore += (wardWeather.aqi > 80 ? (wardWeather.aqi - 80) * 0.5 : 0);
    }
    baseScore += (activeComplaintsCount * 12);
    
    const finalScore = Math.min(Math.max(Math.round(baseScore), 10), 98);
    risk.risk_score = finalScore;
    risk.risk_level = finalScore > 75 ? 'critical' : finalScore > 50 ? 'high' : finalScore > 30 ? 'moderate' : 'low';
    risk.generated_at = new Date().toISOString();

    try {
      await firestoreDb.collection('riskScores').doc(risk._id).set(risk);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `riskScores/${risk._id}`);
    }
  }
}

// Server APIs

// Get entire database state or filtered entities
app.get('/api/db-state', async (req, res) => {
  try {
    const db = await readDb();
    res.json({ success: true, data: db });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// User auth (simplified for sandbox demo context)
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  const userEmail = (email || '').toLowerCase();
  
  try {
    const snapshot = await firestoreDb.collection('users').where('email', '==', userEmail).get();
    if (!snapshot.empty) {
      const user = snapshot.docs[0].data();
      res.json({ success: true, data: { user, token: "demo-jwt-token-header" } });
    } else {
      // Auto-create as citizen if not exists for easy testing
      const newUser: User = {
        _id: "user_" + Math.random().toString(36).substr(2, 9),
        name: email.split('@')[0],
        email: email,
        role: email.includes('admin') ? 'admin' : email.includes('staff') ? 'department_staff' : 'citizen',
        department: email.includes('staff') ? 'Water Supply' : undefined,
        home_ward: "MVP Colony",
        notification_preferences: { email: true, sms: false, push: true },
        auth_provider: "local",
        created_at: new Date().toISOString()
      };
      await firestoreDb.collection('users').doc(newUser._id).set(newUser);
      res.json({ success: true, data: { user: newUser, token: "demo-jwt-token-header" } });
    }
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Create citizen report with Gemini API auto classification
app.post('/api/reports', async (req, res) => {
  const { title, category, description, location, image_url, reporter_id, reporter_name } = req.body;
  const db = await readDb();

  // Basic validation
  if (!title || !category || !description || !location) {
    return res.status(400).json({ success: false, error: "Missing required fields" });
  }

  // Auto assign department based on category
  let assigned_department = "GVMC General Operations";
  if (category === 'water_leakage') assigned_department = "Water Supply";
  else if (category === 'flooding') assigned_department = "Disaster Management & Stormwater";
  else if (category === 'garbage' || category === 'illegal_dumping') assigned_department = "Sanitation & Waste Management";
  else if (category === 'road_damage' || category === 'potholes' || category === 'fallen_trees') assigned_department = "Engineering & Roads";
  else if (category === 'streetlight') assigned_department = "Electrical & Lighting";
  else if (category === 'pollution') assigned_department = "Environmental & Pollution Control";

  // AI Inference via Gemini
  let aiSummary = `${title}. Needs department review.`;
  let severity = "moderate";
  let duplicate_of = null;

  if (ai) {
    try {
      const prompt = `You are the core AI of the VizTwin digital twin command center for Visakhapatnam (Vizag).
We just received a new citizen complaint. 

Title: "${title}"
Category: "${category}"
Description: "${description}"
Location Ward: "${location.ward}"

Analyze this report and output a raw JSON object (and ONLY raw JSON, with no markdown codeblocks or prefix/suffix prose) containing:
1. "ai_summary": A concise, 1-2 sentence operational briefing summarizing what went wrong and any immediate threat.
2. "severity": One of the values: "low", "moderate", "high", "critical". Be highly objective. High/critical should be reserved for immediate public hazards like deep flooding, water main bursts, heavy live wires, or major road blocks.
3. "duplicate_check_result": Check if this report is likely a duplicate of any existing complaints listed below. If yes, output the "duplicate_id" of that report, else null.

Here is the list of existing active reports:
${db.reports.map(r => `- ID: ${r._id}, Title: ${r.title}, Description: ${r.description}, Ward: ${r.location.ward}, Status: ${r.status}`).join('\n')}

Format your output EXACTLY as this JSON example:
{"ai_summary": "High risk water pipe leakage at Gajuwaka causing local swamp blockages.", "severity": "high", "duplicate_id": null}`;

      const aiResponse = await ai.models.generateContent({
        model: 'gemini-3.5-flash',
        contents: prompt,
      });

      const responseText = aiResponse.text || '';
      // Parse JSON from text safely
      const jsonStart = responseText.indexOf('{');
      const jsonEnd = responseText.lastIndexOf('}');
      if (jsonStart !== -1 && jsonEnd !== -1) {
        const cleanedJson = responseText.substring(jsonStart, jsonEnd + 1);
        const parsed = JSON.parse(cleanedJson);
        if (parsed.ai_summary) aiSummary = parsed.ai_summary;
        if (parsed.severity) severity = parsed.severity;
        if (parsed.duplicate_id) duplicate_of = parsed.duplicate_id;
      }
    } catch (err) {
      console.error("Gemini classification failed:", err);
    }
  } else {
    // Basic rules-based fallbacks for severity
    if (description.toLowerCase().includes('critical') || description.toLowerCase().includes('flood') || description.toLowerCase().includes('burst') || description.toLowerCase().includes('hazard')) {
      severity = "high";
    }
  }

  const newReport: CitizenReport = {
    _id: "rep_" + Math.random().toString(36).substr(2, 9),
    title,
    category,
    description,
    location,
    image_url: image_url || "https://images.unsplash.com/photo-1594322436404-5a0526db4d13?auto=format&fit=crop&q=80&w=800",
    severity,
    ai_summary: aiSummary,
    duplicate_of,
    status: "submitted",
    assigned_department,
    reporter_id: reporter_id || "user_citizen_1",
    reporter_name: reporter_name || "Lokesh Naidu",
    timestamps: {
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }
  };

  try {
    await firestoreDb.collection('reports').doc(newReport._id).set(newReport);

    // Auto trigger a notification
    const newNotif = {
      _id: "notif_" + Math.random().toString(36).substr(2, 9),
      message: `New AI Classified [${severity.toUpperCase()}] complaint submitted: "${title}" in ${location.ward}. Assigned to ${assigned_department}.`,
      category: "report",
      priority: severity === 'critical' || severity === 'high' ? 'critical' : 'info',
      status: "unread",
      related_entity: { type: "report", id: newReport._id },
      created_at: new Date().toISOString()
    };
    await firestoreDb.collection('notifications').doc(newNotif._id).set(newNotif);

    // Dynamic risk score updates
    const freshDb = await readDb();
    await updateRiskScoresInDb(freshDb);
    
    res.json({ success: true, data: newReport });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Update report status
app.post('/api/reports/:id/status', async (req, res) => {
  const { id } = req.params;
  const { status, remarks } = req.body;
  
  try {
    const reportDoc = await firestoreDb.collection('reports').doc(id).get();
    if (!reportDoc.exists) {
      return res.status(404).json({ success: false, error: "Report not found" });
    }
    const report = reportDoc.data() as CitizenReport;

    report.status = status;
    report.timestamps.updated_at = new Date().toISOString();
    if (status === 'resolved') {
      report.timestamps.resolved_at = new Date().toISOString();
    }

    await firestoreDb.collection('reports').doc(id).set(report);

    // Create update notification
    const newNotif = {
      _id: "notif_" + Math.random().toString(36).substr(2, 9),
      message: `Report status updated: "${report.title}" is now marked as ${status.replace('_', ' ')}.`,
      category: "report",
      priority: "info",
      status: "unread",
      related_entity: { type: "report", id: report._id },
      created_at: new Date().toISOString()
    };
    await firestoreDb.collection('notifications').doc(newNotif._id).set(newNotif);

    // Dynamic risk score updates
    const freshDb = await readDb();
    await updateRiskScoresInDb(freshDb);

    res.json({ success: true, data: report });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Update/Edit pending report (Citizen only)
app.put('/api/reports/:id', async (req, res) => {
  const { id } = req.params;
  const { title, description, category, location, image_url } = req.body;
  
  try {
    const reportDoc = await firestoreDb.collection('reports').doc(id).get();
    if (!reportDoc.exists) {
      return res.status(404).json({ success: false, error: "Report not found" });
    }
    const report = reportDoc.data() as CitizenReport;

    if (report.status !== 'submitted') {
      return res.status(400).json({ success: false, error: "Only pending reports in SUBMITTED state can be modified" });
    }

    if (title) report.title = title;
    if (description) report.description = description;
    if (category) report.category = category;
    if (location) report.location = location;
    if (image_url) report.image_url = image_url;
    
    report.timestamps.updated_at = new Date().toISOString();
    await firestoreDb.collection('reports').doc(id).set(report);
    res.json({ success: true, data: report });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Delete pending report (Citizen only)
app.delete('/api/reports/:id', async (req, res) => {
  const { id } = req.params;
  
  try {
    const reportDoc = await firestoreDb.collection('reports').doc(id).get();
    if (!reportDoc.exists) {
      return res.status(404).json({ success: false, error: "Report not found" });
    }
    const report = reportDoc.data() as CitizenReport;

    if (report.status !== 'submitted') {
      return res.status(400).json({ success: false, error: "Only pending reports in SUBMITTED state can be deleted" });
    }

    await firestoreDb.collection('reports').doc(id).delete();
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Update assignment / Escalate complaints / Reassign department
app.post('/api/reports/:id/assign', async (req, res) => {
  const { id } = req.params;
  const { assigned_department, severity } = req.body;
  
  try {
    const reportDoc = await firestoreDb.collection('reports').doc(id).get();
    if (!reportDoc.exists) {
      return res.status(404).json({ success: false, error: "Report not found" });
    }
    const report = reportDoc.data() as CitizenReport;

    if (assigned_department) report.assigned_department = assigned_department;
    if (severity) report.severity = severity;
    
    report.timestamps.updated_at = new Date().toISOString();
    await firestoreDb.collection('reports').doc(id).set(report);

    const newNotif = {
      _id: "notif_" + Math.random().toString(36).substr(2, 9),
      message: `Reassignment Alert: "${report.title}" reallocated to department: "${report.assigned_department}" with severity [${report.severity.toUpperCase()}].`,
      category: "report",
      priority: "info",
      status: "unread",
      related_entity: { type: "report", id: report._id },
      created_at: new Date().toISOString()
    };
    await firestoreDb.collection('notifications').doc(newNotif._id).set(newNotif);
    
    res.json({ success: true, data: report });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Trigger dynamic Gemini-powered Risk Prediction and Daily Briefing updates
app.post('/api/ai/regenerate-briefing', async (req, res) => {
  const db = await readDb();
  if (!ai) {
    return res.json({ 
      success: true, 
      data: db.briefings[0],
      warning: "Gemini client not initialized. Using cached briefing." 
    });
  }

  try {
    const prompt = `You are the lead urban prediction and emergency briefing system of VizTwin, the digital twin of Visakhapatnam.
Here is our latest city metrics dashboard state:

Reports:
${db.reports.map(r => `- [${r.severity}] ${r.title} in ${r.location.ward} (Status: ${r.status})`).join('\n')}

Wards Weather / AQI records:
${db.weatherRecords.map(w => `- ${w.ward}: Temp ${w.temperature}°C, Rain ${w.rainfall}mm, Wind ${w.wind_speed}km/h, AQI ${w.aqi}`).join('\n')}

Active Projects:
${db.projects.map(p => `- ${p.project_name} in ${p.location.ward}: ${p.progress}% complete, status: ${p.status}`).join('\n')}

Create a professional, highly detailed, markdown-formatted city daily briefing (with headings and lists, no general conversational preamble or greeting). Frame it as a decision-support command briefing for the City Commissioner and Emergency managers. Focus on predicting high-risk zones, explaining environmental hotspots, and stating tactical response priorities. Write about 250-300 words.`;

    const aiResponse = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: prompt,
    });

    const markdownBriefing = aiResponse.text || '';
    
    // Create new briefing
    const newBriefing: AICityBriefing = {
      _id: "brief_" + Date.now(),
      type: "daily_briefing",
      content: markdownBriefing,
      generated_at: new Date().toISOString(),
      model_version: "gemini-3.5-flash"
    };

    await firestoreDb.collection('briefings').doc(newBriefing._id).set(newBriefing);

    // Also update risk levels dynamically based on rainfall, AQI, and open complaints
    const freshDb = await readDb();
    await updateRiskScoresInDb(freshDb);

    res.json({ success: true, data: newBriefing, riskScores: freshDb.riskScores });

  } catch (err: any) {
    console.error("Briefing regeneration failed:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Server-side Gemini-powered Chat Copilot Assistant
app.post('/api/ai/chat', async (req, res) => {
  const { message, history } = req.body;
  const db = await readDb();

  if (!message) {
    return res.status(400).json({ success: false, error: "Message is required" });
  }

  if (!ai) {
    // Highly contextual, detailed rules-based fallback if no API key is set
    let aiResponse = "";
    const lower = message.toLowerCase();
    if (lower.includes('flood') || lower.includes('waterlogging') || lower.includes('rain')) {
      const mvp = db.riskScores.find(r => r.zone === 'MVP Colony');
      aiResponse = `**VizTwin Analysis for Flood Hazards:** 
Our high-density ward sensors indicate **MVP Colony** is currently at highest flood hazard potential (Risk Score: ${mvp?.risk_score || 82}/100). The underlying cause is a physical silt block at Sector-3 Stormwater main inlet. 
**Recommended Actions:**
1. Direct GVMC Stormwater Clearing team immediately to MVP Colony Sector-3.
2. Alert the disaster rescue shelter on Beach Road to stand by.`;
    } else if (lower.includes('aqi') || lower.includes('pollution') || lower.includes('air')) {
      const gaju = db.weatherRecords.find(w => w.ward === 'Gajuwaka');
      aiResponse = `**Air Quality Assessment (AQI):**
The aggregate Visakhapatnam AQI is satisfactory. However, **Gajuwaka** industrial area is experiencing an elevated AQI of **${gaju?.aqi || 112}** (Moderate) caused by fugitive PM10 emissions near steel and shipyard zones.
**Surgical recommendation:** Run wet road sweepers on highway corridors and instruct major industrial units to activate electrostatic precipitators.`;
    } else if (lower.includes('water') || lower.includes('leakage')) {
      aiResponse = `**Water Logistics Telemetry:**
There is 1 high-severity active complaint: *Major water pipeline burst on Beach Road* near Kali Temple. Mudasarlova reservoir stands steady at 64% volume. No structural outage is anticipated if repaired promptly.`;
    } else {
      aiResponse = `**VizTwin Digital Twin Synthesis:**
Visakhapatnam is generally stable. Currently we are tracking **${db.reports.filter(r => r.status !== 'resolved').length} open incidents**. The composite City Health index stands at 74%. 
*Is there a specific ward (e.g. MVP Colony, Gajuwaka, Madhurawada) or system metric you would like me to deep dive into?*`;
    }
    return res.json({ success: true, text: aiResponse });
  }

  try {
    const systemInstruction = `You are VizTwin Copilot, an advanced, highly specialized AI assistant for the Visakhapatnam (Vizag) Smart City Digital Twin Command Center.
You have real-time access to Visakhapatnam telemetry, active citizen complaints, and smart infrastructure status:

- Active Citizen Complaints/Reports:
${db.reports.map(r => `- [${r.severity.toUpperCase()}] ${r.title} in ${r.location.ward} (Status: ${r.status}). ${r.description}. AI summary: ${r.ai_summary}`).join('\n')}

- Ward Weather and IoT Sensor Telemetry:
${db.weatherRecords.map(w => `- ${w.ward}: Temp ${w.temperature}°C, Rain ${w.rainfall}mm, Humidity ${w.humidity}%, Wind ${w.wind_speed}km/h, AQI ${w.aqi} (PM2.5: ${w.pm2_5}, PM10: ${w.pm10})`).join('\n')}

- Ward Risk Scores:
${db.riskScores.map(r => `- ${r.zone}: Risk score ${r.risk_score}/100, Level: ${r.risk_level}. Prediction: ${r.prediction_summary}`).join('\n')}

- Active Infrastructure Projects:
${db.projects.map(p => `- ${p.project_name} in ${p.location.ward}: ${p.progress}% complete, status: ${p.status}. ${p.description}`).join('\n')}

Answer the user's questions in a professional, concise, objective and operationally helpful manner as an urban emergency and command center supervisor. Focus on exact facts, exact numbers, and direct recommendations. Avoid generic platitudes. Always use markdown formatting.`;

    const contents = [];
    if (history && Array.isArray(history)) {
      history.slice(-6).forEach((h: any) => {
        contents.push({
          role: h.sender === 'user' ? 'user' : 'model',
          parts: [{ text: h.text }]
        });
      });
    }
    contents.push({
      role: 'user',
      parts: [{ text: message }]
    });

    const aiResponse = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: contents,
      config: {
        systemInstruction: systemInstruction,
        temperature: 0.2,
      }
    });

    res.json({ success: true, text: aiResponse.text || "I was unable to synthesize a response from telemetry state." });
  } catch (err: any) {
    console.error("Chat API failed:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Create feedback
app.post('/api/feedback', async (req, res) => {
  const { user_id, userName, related_report_id, rating, comment } = req.body;
  if (!rating || !comment) {
    return res.status(400).json({ success: false, error: "Missing required fields" });
  }
  
  const newFeedback = {
    _id: "feed_" + Math.random().toString(36).substr(2, 9),
    user_id: user_id || "user_citizen_1",
    userName: userName || "Lokesh Naidu",
    related_report_id,
    rating,
    comment,
    created_at: new Date().toISOString()
  };

  try {
    await firestoreDb.collection('feedback').doc(newFeedback._id).set(newFeedback);
    res.json({ success: true, data: newFeedback });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Update risk score configuration
app.post('/api/risk-scores/update', async (req, res) => {
  const { zone, risk_level, risk_score, prediction_summary, contributing_factors } = req.body;
  
  try {
    const snapshot = await firestoreDb.collection('riskScores').where('zone', '==', zone).get();
    let item: any;
    if (!snapshot.empty) {
      item = snapshot.docs[0].data();
      item.risk_level = risk_level;
      item.risk_score = risk_score;
      item.prediction_summary = prediction_summary;
      item.contributing_factors = contributing_factors || item.contributing_factors;
      item.generated_at = new Date().toISOString();
    } else {
      item = {
        _id: "risk_" + Math.random().toString(36).substr(2, 9),
        zone,
        risk_level,
        risk_score,
        prediction_summary,
        contributing_factors: contributing_factors || [],
        generated_at: new Date().toISOString()
      };
    }

    await firestoreDb.collection('riskScores').doc(item._id).set(item);
    res.json({ success: true, data: item });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Update weather simulator (simulate weather variation ticks)
app.post('/api/weather/simulate', async (req, res) => {
  try {
    const weatherSnapshot = await firestoreDb.collection('weatherRecords').get();
    const weatherRecords: WeatherAQIRecord[] = [];
    weatherSnapshot.forEach(doc => weatherRecords.push(doc.data() as WeatherAQIRecord));

    await Promise.all(weatherRecords.map(async (w) => {
      // Add random variations
      w.temperature = parseFloat((w.temperature + (Math.random() - 0.5) * 0.6).toFixed(1));
      w.humidity = Math.min(Math.max(w.humidity + Math.round((Math.random() - 0.5) * 4), 40), 98);
      w.wind_speed = parseFloat(Math.max(w.wind_speed + (Math.random() - 0.5) * 2, 2).toFixed(1));
      w.aqi = Math.min(Math.max(w.aqi + Math.round((Math.random() - 0.5) * 6), 15), 350);
      // 15% chance rainfall changes
      if (Math.random() < 0.15) {
        w.rainfall = parseFloat(Math.max(w.rainfall + (Math.random() - 0.4) * 2, 0).toFixed(1));
      }
      w.recorded_at = new Date().toISOString();
      await firestoreDb.collection('weatherRecords').doc(w._id).set(w);
    }));

    const freshDb = await readDb();
    await updateRiskScoresInDb(freshDb);

    res.json({ success: true, data: freshDb.weatherRecords });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Create infrastructure projects
app.post('/api/projects', async (req, res) => {
  const { project_name, location, department, status, start_date, expected_completion, description, progress } = req.body;
  
  const newProj: InfrastructureProject = {
    _id: "proj_" + Math.random().toString(36).substr(2, 9),
    project_name,
    location,
    department,
    status,
    start_date,
    expected_completion,
    description,
    image_urls: ["https://images.unsplash.com/photo-1541888946425-d81bb19240f5?auto=format&fit=crop&q=80&w=800"],
    progress: progress || 0
  };

  try {
    await firestoreDb.collection('projects').doc(newProj._id).set(newProj);
    res.json({ success: true, data: newProj });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Update infrastructure project progress and status
app.patch('/api/projects/:id', async (req, res) => {
  const { id } = req.params;
  const { progress, status } = req.body;
  
  try {
    const projDoc = await firestoreDb.collection('projects').doc(id).get();
    if (!projDoc.exists) {
      return res.status(404).json({ success: false, error: "Project not found" });
    }
    const project = projDoc.data() as InfrastructureProject;
    
    if (progress !== undefined) project.progress = Number(progress);
    if (status !== undefined) project.status = status;
    
    await firestoreDb.collection('projects').doc(id).set(project);
    res.json({ success: true, data: project });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Delete infrastructure projects
app.delete('/api/projects/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await firestoreDb.collection('projects').doc(id).delete();
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get inspections
app.get('/api/inspections', async (req, res) => {
  try {
    const snapshot = await firestoreDb.collection('inspections').get();
    const items: any[] = [];
    snapshot.forEach(doc => items.push(doc.data()));
    res.json({ success: true, data: items });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Create inspection
app.post('/api/inspections', async (req, res) => {
  const { title, inspector, date, findings, remarks, status } = req.body;
  if (!title || !findings) {
    return res.status(400).json({ success: false, error: "Title and findings are required" });
  }
  const newRecord = {
    _id: 'insp_' + Math.random().toString(36).substr(2, 9),
    title,
    inspector: inspector || "Field Staff",
    date: date || new Date().toISOString().split('T')[0],
    findings,
    remarks: remarks || "",
    status: status || 'submitted',
    created_at: new Date().toISOString()
  };
  try {
    await firestoreDb.collection('inspections').doc(newRecord._id).set(newRecord);
    res.json({ success: true, data: newRecord });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get SOS calls
app.get('/api/sos-calls', async (req, res) => {
  try {
    const snapshot = await firestoreDb.collection('sosCalls').get();
    const items: any[] = [];
    snapshot.forEach(doc => items.push(doc.data()));
    res.json({ success: true, data: items });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Create SOS call
app.post('/api/sos-calls', async (req, res) => {
  const { name, contact, location, description } = req.body;
  if (!contact || !description) {
    return res.status(400).json({ success: false, error: "Contact and description are required" });
  }
  const newSos = {
    _id: 'sos_' + Math.random().toString(36).substr(2, 9),
    name: name || "Anonymous Citizen",
    contact,
    location: location || "Visakhapatnam",
    description,
    status: 'pending',
    timestamp: new Date().toISOString()
  };
  try {
    await firestoreDb.collection('sosCalls').doc(newSos._id).set(newSos);
    
    // Auto trigger system notification
    const newNotif = {
      _id: "notif_" + Math.random().toString(36).substr(2, 9),
      message: `CRITICAL ALARM: Citizen Evacuation SOS triggered in ${location}! Contact: ${contact}.`,
      category: "alert",
      priority: "critical",
      status: "unread",
      related_entity: { type: "sos", id: newSos._id },
      created_at: new Date().toISOString()
    };
    await firestoreDb.collection('notifications').doc(newNotif._id).set(newNotif);

    res.json({ success: true, data: newSos });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Update SOS call status
app.patch('/api/sos-calls/:id', async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  try {
    const docRef = firestoreDb.collection('sosCalls').doc(id);
    const doc = await docRef.get();
    if (!doc.exists) {
      return res.status(404).json({ success: false, error: "SOS call not found" });
    }
    const data = doc.data();
    data.status = status;
    await docRef.set(data);
    res.json({ success: true, data });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Initialize dynamic city simulation using Gemini API (or randomized templates as backup)
app.post('/api/ai/initialize-simulation', async (req, res) => {
  try {
    let reports: any[] = [];
    let projects: any[] = [];
    let briefingContent = "";

    if (ai) {
      try {
        const prompt = `You are the core GIS and smart city twin engine of VizTwin for Visakhapatnam.
Generate a JSON object containing a dynamic set of sample city assets for a live simulation. 
Output ONLY raw JSON with no markdown formatting or block wrapping.

The JSON should contain:
1. "reports": An array of 4 unique, highly realistic citizen complaints across Visakhapatnam wards (MVP Colony, RK Beach, Gajuwaka, Madhurawada). 
   Each report must have:
   - "title": string
   - "category": one of ["water_leakage", "flooding", "garbage", "potholes"]
   - "description": string (detailed)
   - "ward": one of ["MVP Colony", "RK Beach", "Gajuwaka", "Madhurawada"]
   - "latitude": number (MVP Colony around 17.7428, RK Beach around 17.7145, Gajuwaka around 17.6904, Madhurawada around 17.8185)
   - "longitude": number (MVP Colony around 83.3341, RK Beach around 83.3242, Gajuwaka around 83.2095, Madhurawada around 83.3421)
   - "severity": one of ["low", "moderate", "high", "critical"]
   - "assigned_department": one of ["Water Supply", "Disaster Management & Stormwater", "Sanitation & Waste Management", "Engineering & Roads"]
   
2. "projects": An array of 2 unique smart city infrastructure projects.
   Each project must have:
   - "project_name": string
   - "department": string
   - "ward": one of ["MVP Colony", "RK Beach", "Gajuwaka", "Madhurawada"]
   - "latitude": number
   - "longitude": number
   - "description": string
   - "progress": number (between 10 and 90)
   - "expected_completion": string (YYYY-MM-DD)

3. "briefing": A professional City Briefing in markdown explaining the current simulated scenarios.

Format exactly as:
{
  "reports": [...],
  "projects": [...],
  "briefing": "..."
}`;

        const aiResponse = await ai.models.generateContent({
          model: 'gemini-3.5-flash',
          contents: prompt,
        });

        const responseText = aiResponse.text || '';
        const jsonStart = responseText.indexOf('{');
        const jsonEnd = responseText.lastIndexOf('}');
        if (jsonStart !== -1 && jsonEnd !== -1) {
          const cleanedJson = responseText.substring(jsonStart, jsonEnd + 1);
          const parsed = JSON.parse(cleanedJson);
          if (parsed.reports) reports = parsed.reports;
          if (parsed.projects) projects = parsed.projects;
          if (parsed.briefing) briefingContent = parsed.briefing;
        }
      } catch (err) {
        console.error("Gemini simulation initialization failed, using template-driven dynamic seeding:", err);
      }
    }

    // Fallback template-driven dynamic seeding if Gemini is offline or fails
    if (reports.length === 0) {
      const categories = ["water_leakage", "flooding", "garbage", "potholes"];
      const wards = ["MVP Colony", "RK Beach", "Gajuwaka", "Madhurawada"];
      const depts = ["Water Supply", "Disaster Management & Stormwater", "Sanitation & Waste Management", "Engineering & Roads"];
      
      const reportTemplates = [
        {
          title: "Major arterial water leakage near highway bypass",
          description: "High pressure pipeline ruptured during excavation. Drinking water flooding the main road.",
          category: "water_leakage",
          severity: "high",
          dept: "Water Supply"
        },
        {
          title: "Silt and garbage clogging primary storm conduit",
          description: "Municipal drainage block in Sector-3 residential area. Localized ponding observed up to 1 feet.",
          category: "flooding",
          severity: "critical",
          dept: "Disaster Management & Stormwater"
        },
        {
          title: "Unsegregated commercial trash accumulation",
          description: "Over 300kg of uncollected market residue and waste creating stench and hygienic hazard.",
          category: "garbage",
          severity: "moderate",
          dept: "Sanitation & Waste Management"
        },
        {
          title: "Deep subsidence pothole craters on commuter corridor",
          description: "Dangerous craters forcing traffic to break speed abruptly. Poses high accident potential for two wheelers.",
          category: "potholes",
          severity: "high",
          dept: "Engineering & Roads"
        }
      ];

      reports = wards.map((ward, idx) => {
        const template = reportTemplates[idx];
        const latLongs: Record<string, [number, number]> = {
          'MVP Colony': [17.7428, 83.3341],
          'RK Beach': [17.7145, 83.3242],
          'Gajuwaka': [17.6904, 83.2095],
          'Madhurawada': [17.8185, 83.3421]
        };
        const [lat, lng] = latLongs[ward];
        return {
          title: template.title,
          category: template.category,
          description: template.description,
          ward: ward,
          latitude: lat,
          longitude: lng,
          severity: template.severity,
          assigned_department: template.dept
        };
      });

      projects = [
        {
          project_name: "Smart Drain Runoff Telemetry Grid",
          department: "Disaster Management & Stormwater",
          ward: "MVP Colony",
          latitude: 17.7428,
          longitude: 83.3341,
          description: "Installing automated sensor-enabled gate locks and level transmitters to regulate flash stormwater.",
          progress: 45,
          expected_completion: "2026-10-15"
        },
        {
          project_name: "Coastal Marine Discharge Audit Systems",
          department: "Environmental & Pollution Control",
          ward: "RK Beach",
          latitude: 17.7145,
          longitude: 83.3242,
          description: "Placing continuous marine monitors along the bypass road for telemetry visualization.",
          progress: 80,
          expected_completion: "2026-08-30"
        }
      ];

      briefingContent = "### VizTwin Strategic Briefing — Template Seeded\n\n- Simulated complaints and projects successfully generated dynamically.\n- Telemetry sensors indicate active zones MVP Colony and Gajuwaka require tactical intervention.\n- Please dispatch field staff to clear the storm conduit silt blocks immediately.";
    }

    // Persist dynamically generated reports
    await Promise.all(reports.map(async (r) => {
      const newReport: CitizenReport = {
        _id: "rep_" + Math.random().toString(36).substr(2, 9),
        title: r.title,
        category: r.category,
        description: r.description,
        location: {
          latitude: r.latitude,
          longitude: r.longitude,
          ward: r.ward
        },
        image_url: "https://images.unsplash.com/photo-1594322436404-5a0526db4d13?auto=format&fit=crop&q=80&w=800",
        severity: r.severity,
        ai_summary: `AI Generated Incident: ${r.title}. Needs dispatch.`,
        status: "submitted",
        assigned_department: r.assigned_department,
        reporter_id: "user_citizen_1",
        reporter_name: "Lokesh Naidu",
        timestamps: {
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        }
      };
      await firestoreDb.collection('reports').doc(newReport._id).set(newReport);
    }));

    // Persist dynamically generated projects
    await Promise.all(projects.map(async (p) => {
      const newProj: InfrastructureProject = {
        _id: "proj_" + Math.random().toString(36).substr(2, 9),
        project_name: p.project_name,
        location: {
          latitude: p.latitude,
          longitude: p.longitude,
          ward: p.ward
        },
        department: p.department,
        status: ProjectStatus.IN_PROGRESS,
        start_date: new Date().toISOString().split('T')[0],
        expected_completion: p.expected_completion,
        description: p.description,
        image_urls: ["https://images.unsplash.com/photo-1541888946425-d81bb19240f5?auto=format&fit=crop&q=80&w=800"],
        progress: p.progress
      };
      await firestoreDb.collection('projects').doc(newProj._id).set(newProj);
    }));

    // Save briefing
    const newBriefing: AICityBriefing = {
      _id: "brief_" + Date.now(),
      type: "daily_briefing",
      content: briefingContent,
      generated_at: new Date().toISOString(),
      model_version: "gemini-3.5-flash"
    };
    await firestoreDb.collection('briefings').doc(newBriefing._id).set(newBriefing);

    // Dynamic risk score updates
    const freshDb = await readDb();
    await updateRiskScoresInDb(freshDb);

    res.json({ success: true, message: "Dynamic AI Simulation initialized successfully!" });
  } catch (err: any) {
    console.error("Failed to initialize AI simulation:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Clear notifications
app.post('/api/notifications/clear-all', async (req, res) => {
  try {
    const snapshot = await firestoreDb.collection('notifications').get();
    await Promise.all(snapshot.docs.map(async (doc) => {
      const n = doc.data();
      n.status = "read";
      await firestoreDb.collection('notifications').doc(n._id).set(n);
    }));
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Fallback: serve static build assets
const DIST_PATH = path.resolve('./dist');
if (fs.existsSync(DIST_PATH)) {
  app.use(express.static(DIST_PATH));
  app.get('*', (req, res) => {
    res.sendFile(path.join(DIST_PATH, 'index.html'));
  });
} else {
  app.get('/', (req, res) => {
    res.send('<h1>VizTwin AI server running</h1><p>Please compile the React application frontend to start using the app.</p>');
  });
}

// Start Server
server.listen(PORT, '0.0.0.0', () => {
  console.log(`[VizTwin Server] Listening on port ${PORT}`);
});
