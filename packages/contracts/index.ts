export type Role = "admin" | "operator" | "viewer";
export type User = { name: string; role: Role; id: string; demo: boolean };
export type EventItem = { at: string; title: string; detail: string };
export type Message = {
  id: string;
  at: string;
  sender: "agent" | "customer" | "operator";
  text: string;
};
export type Shipment = {
  awb: string;
  brand: string;
  reason: string;
  review_reason: string;
  language: string;
  owner: string | null;
  state: string;
  priority: string;
  created_at: string;
  cutoff: string | null;
  updated_at: string;
  customer: string;
  payment: string;
  outcome: string | null;
  version: number;
  conversation_id: string;
};
export type Detail = Shipment & {
  timeline: EventItem[];
  messages: Message[];
  suggestion: string | null;
  choices: string[];
  operations: Operation[];
};
export type Operation = {
  id: string;
  awb: string;
  kind: string;
  status: string;
  at: string;
  detail: string;
};
export type Brand = {
  name: string;
  tone: string;
  languages: string[];
  actions: string[];
  reminder: boolean;
  version: number;
};
export type Overview = {
  as_of: string;
  total: number;
  rescued: number;
  contacted: number;
  resolved: number;
  average_minutes: number | null;
  failed: number;
  language_outcomes?: Record<string, Record<string, number>>;
  buckets: {
    at: string;
    total: number;
    rescued: number;
    contacted?: number;
    resolved?: number;
    failed?: number;
    average_minutes?: number | null;
  }[];
  reasons: Record<string, number>;
  languages: Record<string, number>;
  brands: { name: string; total: number; rescued: number }[];
};
export type Audit = EventItem & {
  actor: string;
  awb: string | null;
  id: string;
};
export type Monitor = {
  worker_at: string | null;
  operations: Operation[];
  states: Record<string, number>;
  runs: Audit[];
};
