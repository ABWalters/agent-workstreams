// The hosted delivery log: each line is one object in Workers Logs, so its fields can be searched.
// The cause of an error is never printed; the line already says what kind it was.
import { type LogSink, logLine } from "@threadwrangler/rules"

export const workerLog: LogSink = (line) => {
  if (line.error || line.event === "events_error") console.error(line)
  else console.log(line)
}

export const logError = (where: string, cause: unknown) =>
  workerLog(logLine({ event: "error", where }, cause))
