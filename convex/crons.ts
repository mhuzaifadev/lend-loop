import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval(
  "sweep notification outbox",
  { minutes: 5 },
  internal.notifications.sweepOutbox,
  {},
);

crons.hourly(
  "expire stale reminder leases",
  { minuteUTC: 17 },
  internal.reminders.expireStaleLeases,
  {},
);

crons.daily(
  "cleanup webhook nonces",
  { hourUTC: 3, minuteUTC: 0 },
  internal.integration.cleanupNonces,
  {},
);

export default crons;
