---
title: Logging & Monitoring
sidebar_label: Logging
---

The library includes a comprehensive centralized logging system for debugging and monitoring biometric operations.

The JavaScript logger records the library's own calls only in development builds (when `__DEV__` is true). In a release build each library call skips its logging, so in production these functions don't produce any entries from library calls. See [Development and Release Builds](../guides/logging.md#development-and-release-builds).

## `enableLogging()`

Enables or disables the centralized logging system.

```typescript
const enableLogging = (enabled: boolean = true): void => {
};
```

## `setLogLevel()`

Sets the minimum log level for output.

```typescript
enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
  NONE = 4
}

const setLogLevel = (level: LogLevel): void => {
};
```

## `configureLogger()`

Configures the logger with advanced options.

```typescript
type LoggerConfig = {
  enabled: boolean;
  level: LogLevel;
  useColors: boolean;
  prefix: string;
  includeTimestamp: boolean;
  includeContext: boolean;
};

const configureLogger = (config: Partial<LoggerConfig>): void => {
};
```

## `getLogs()`

Retrieves stored log entries for analysis. The logger keeps the 100 most recent entries in memory, and that limit cannot be set.

```typescript
type LogEntry = {
  timestamp: string;
  level: LogLevel;
  message: string;
  context?: string;
  data?: any;
  error?: Error;
};

const getLogs = (): LogEntry[] => {
};
```

## `clearLogs()`

Clears all stored log entries.

```typescript
const clearLogs = (): void => {
};
```

## Example Usage

```typescript
import {
  enableLogging,
  setLogLevel,
  LogLevel,
  configureLogger,
  getLogs,
  isSensorAvailable
} from '@sbaiahmed1/react-native-biometrics';

// Enable logging with INFO level
enableLogging(true);
setLogLevel(LogLevel.INFO);

// Configure advanced logging options
configureLogger({
  useColors: true,
  prefix: '[MyApp]',
  includeTimestamp: true,
  includeContext: true
});

// Perform biometric operations - they will be automatically logged
const sensorInfo = await isSensorAvailable();

// Retrieve logs for analysis
const logs = getLogs();
console.log('Recent logs:', logs);
```

**For detailed logging documentation, see the [Logging Guide](../guides/logging.md).**
