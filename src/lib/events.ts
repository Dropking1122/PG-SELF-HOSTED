import { EventEmitter } from "events";

export type LiveEventType =
  | "transaction_created"
  | "transaction_paid"
  | "transaction_updated"
  | "webhook_received"
  | "stats_updated"
  | "log_created";

export interface LiveEventPayload {
  type: LiveEventType;
  data?: any;
  timestamp: string;
}

class LiveEventBus extends EventEmitter {
  constructor() {
    super();
    // Allow up to 100 concurrent admin listeners
    this.setMaxListeners(100);
  }

  broadcast(type: LiveEventType, data?: any) {
    const payload: LiveEventPayload = {
      type,
      data,
      timestamp: new Date().toISOString(),
    };
    this.emit("live_event", payload);
  }
}

export const liveEvents = new LiveEventBus();
