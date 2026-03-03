export type IntentRecord = {
  id: string;
  repo: string;
  ref: string;
  zoneId: string;
  spec: any;
  createdAt: string;
};

export type RunRecord = {
  id: string;
  intentId: string;
  status: "queued" | "running" | "completed" | "failed";
  prUrl?: string;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
  attempts?: number;
  capability?: string;
  templateKind?: string;
};
