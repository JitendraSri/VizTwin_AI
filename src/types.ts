/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export enum UserRole {
  CITIZEN = "citizen",
  DEPARTMENT_STAFF = "department_staff",
  ADMIN = "admin"
}

export enum ReportCategory {
  WATER_LEAKAGE = "water_leakage",
  GARBAGE = "garbage",
  ROAD_DAMAGE = "road_damage",
  FLOODING = "flooding",
  STREETLIGHT = "streetlight",
  ILLEGAL_DUMPING = "illegal_dumping",
  POLLUTION = "pollution",
  POTHOLES = "potholes",
  FALLEN_TREES = "fallen_trees"
}

export enum ReportSeverity {
  LOW = "low",
  MODERATE = "moderate",
  HIGH = "high",
  CRITICAL = "critical"
}

export enum ReportStatus {
  SUBMITTED = "submitted",
  ACKNOWLEDGED = "acknowledged",
  IN_PROGRESS = "in_progress",
  RESOLVED = "resolved",
  REJECTED = "rejected"
}

export enum ProjectStatus {
  PLANNED = "planned",
  IN_PROGRESS = "in_progress",
  DELAYED = "delayed",
  COMPLETED = "completed"
}

export interface User {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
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
  updated_at: string;
}

export interface ReportLocation {
  latitude: number;
  longitude: number;
  ward: string;
}

export interface CitizenReport {
  _id: string;
  title: string;
  category: ReportCategory;
  description: string;
  location: ReportLocation;
  image_url?: string;
  severity: ReportSeverity;
  ai_summary: string;
  duplicate_of?: string | null;
  status: ReportStatus;
  assigned_department: string;
  reporter_id: string;
  reporter_name?: string;
  timestamps: {
    created_at: string;
    updated_at: string;
    resolved_at?: string;
  };
}

export interface RiskScore {
  _id: string;
  zone: string; // ward name
  risk_level: ReportSeverity;
  risk_score: number; // 0-100
  prediction_summary: string;
  contributing_factors: string[];
  generated_at: string;
}

export interface Notification {
  _id: string;
  user_id?: string | null; // null for broadcast
  message: string;
  category: string;
  priority: "info" | "warning" | "critical";
  status: "unread" | "read";
  related_entity?: {
    type: "report" | "risk" | "alert";
    id: string;
  } | null;
  created_at: string;
}

export interface InfrastructureProject {
  _id: string;
  project_name: string;
  location: {
    latitude: number;
    longitude: number;
    ward: string;
  };
  department: string;
  status: ProjectStatus;
  start_date: string;
  expected_completion: string;
  description: string;
  image_urls: string[];
  progress: number; // 0-100
}

export interface WeatherAQIRecord {
  _id: string;
  ward: string;
  temperature: number; // in celsius
  rainfall: number; // in mm
  humidity: number; // in %
  wind_speed: number; // in km/h
  aqi: number;
  pm2_5: number;
  pm10: number;
  co: number;
  no2: number;
  ozone: number;
  recorded_at: string;
}

export interface AICityBriefing {
  _id: string;
  type: "daily_briefing" | "risk_prediction" | "recommendation";
  content: string;
  related_zone?: string;
  generated_at: string;
  model_version: string;
}

export interface Feedback {
  _id: string;
  user_id: string;
  userName: string;
  related_report_id?: string;
  rating: number; // 1-5
  comment: string;
  created_at: string;
}
