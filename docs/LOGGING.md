# Centralized Logging

> 📖 This guide is also published at https://sbaiahmed1.github.io/react-native-biometrics/docs/guides/logging

The React Native Biometrics library includes a comprehensive centralized logging system that helps developers debug issues, monitor performance, and track biometric operations in their applications.

## Features

- **Multiple Log Levels**: DEBUG, INFO, WARN, ERROR
- **Contextual Logging**: Each log entry includes context information
- **Configurable Output**: Customize log format, prefix, and visibility
- **Log Storage**: Store logs in memory for analysis
- **Debug Mode Integration**: Automatically enables logging when debug mode is active
- **Performance Optimized**: Minimal overhead when logging is disabled

## Quick Start

### Basic Usage

```typescript
import { enableLogging, setLogLevel, LogLevel, isSensorAvailable } from '@sbaiahmed1/react-native-biometrics';

// Enable logging
enableLogging(true);
setLogLevel(LogLevel.DEBUG);

// The library's calls are now logged (development builds only)
const sensorInfo = await isSensorAvailable();
```

### Debug Mode Integration

```typescript
import { setDebugMode } from '@sbaiahmed1/react-native-biometrics';

// Enable debug mode in development builds only (automatically enables logging)
if (__DEV__) {
  await setDebugMode(true);
  // Library calls are now logged at the DEBUG level and above
}

// Disable debug mode to turn the JavaScript logger and the native logs off
await setDebugMode(false);
```

## Configuration

### Logger Configuration

```typescript
import { configureLogger, LogLevel } from '@sbaiahmed1/react-native-biometrics';

configureLogger({
  enabled: true,
  level: LogLevel.INFO,
  prefix: '[MyApp-Biometrics]',
  includeTimestamp: true,
  includeContext: true
});
```

### Configuration Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `enabled` | boolean | `false` | Enable/disable logging |
| `level` | LogLevel | `INFO` | Minimum log level to output |
| `prefix` | string | `[ReactNativeBiometrics]` | Prefix for all log messages |
| `includeTimestamp` | boolean | `true` | Include timestamp in log output |
| `includeContext` | boolean | `true` | Include context information |
| `useColors` | boolean | `true` | Enable colored console output |

## Log Levels

### LogLevel Enum

```typescript
enum LogLevel {
  DEBUG = 0,  // Detailed debugging information
  INFO = 1,   // General information
  WARN = 2,   // Warning conditions
  ERROR = 3,  // Error conditions
  NONE = 4    // Disable all logging
}
```

### Level Descriptions

- **DEBUG**: Detailed information for debugging, including the start of each call and its parameters
- **INFO**: General operational information about successful operations
- **WARN**: Warning conditions that don't prevent operation but should be noted
- **ERROR**: Error conditions that prevent normal operation
- **NONE**: Completely disable logging

### Development and Release Builds

The JavaScript logger records the library's own calls only in development builds (when `__DEV__` is true). In a release build each library call skips its logging. The library then adds nothing to `getLogs()`, whatever `enableLogging`, `setLogLevel` or `setDebugMode` say. `setDebugMode(true)` also turns on native log lines. The library writes them in release builds too, and the setting is saved on the device until `setDebugMode(false)` is called. To track failures in production, handle the rejections and `errorCode` values the API returns (see [Production Monitoring](#production-monitoring)).

Each API function that calls the native module logs under its own name as `context`. It writes `<function> started` at `DEBUG` with the call's parameters as `data`, then `<function> completed` at `INFO` with the native result as `data`. When the promise rejects, it writes `<function> failed` at `ERROR` with the error and the parameters instead. The logger's own functions, such as `getLogs()` and `clearLogs()`, don't write an entry. Data to sign, verify or hash is logged as a length only, and the JavaScript logger doesn't record the parameters of `authenticateWithOptions`. The native debug lines are separate from these entries: while debug mode is on, they include the options passed to `authenticateWithOptions` and the message passed to `simplePrompt`.

## Log Management

### Retrieving Logs

```typescript
import { getLogs, LogLevel, LogEntry } from '@sbaiahmed1/react-native-biometrics';

// Get all stored logs
const allLogs: LogEntry[] = getLogs();

// Filter logs by level
const errorLogs = allLogs.filter(log => log.level === LogLevel.ERROR);

// Filter logs by context
const authLogs = allLogs.filter(log => log.context === 'authenticateWithOptions');
```

### Clearing Logs

```typescript
import { clearLogs } from '@sbaiahmed1/react-native-biometrics';

// Clear all stored logs
clearLogs();
```

### Log Entry Structure

```typescript
interface LogEntry {
  timestamp: string;    // ISO timestamp
  level: LogLevel;      // Log level
  message: string;      // Log message
  context?: string;     // Function/operation context
  data?: any;          // Additional data
  error?: Error;       // Error object (for error logs)
}
```

## Advanced Usage

### Color Support

The logging system supports colored console output to improve readability:

- **DEBUG**: Gray text for debug information
- **INFO**: Blue text for informational messages  
- **WARN**: Yellow/Orange text for warnings
- **ERROR**: Red text for errors
- **Prefix**: Cyan text for the logger prefix
- **Timestamps/Context**: Dimmed text for metadata

```typescript
// Enable colors (default)
configureLogger({ useColors: true });

// Disable colors for terminals that don't support them
configureLogger({ useColors: false });

// Note: colors are not auto-detected — set useColors: false in environments
// that don't support ANSI codes
```

### Custom Log Analysis

```typescript
import { getLogs, LogLevel } from '@sbaiahmed1/react-native-biometrics';

function analyzePerformance() {
  const logs = getLogs();
  
  // Group by operation
  const operationStats = logs.reduce((stats, log) => {
    if (log.context) {
      if (!stats[log.context]) {
        stats[log.context] = { total: 0, errors: 0 };
      }
      stats[log.context].total++;
      if (log.level === LogLevel.ERROR) {
        stats[log.context].errors++;
      }
    }
    return stats;
  }, {} as Record<string, { total: number; errors: number }>);
  
  return operationStats;
}
```

### Production Monitoring

The JavaScript logger records nothing from library calls in release builds, so monitor failures from the results the library returns instead:

```typescript
import { signWithOptions } from '@sbaiahmed1/react-native-biometrics';

try {
  const result = await signWithOptions({ data: payload });
  if (!result.success) {
    reportToMonitoring('signWithOptions', result.errorCode);
  }
} catch (error) {
  reportToMonitoring('signWithOptions', (error as { code?: string }).code);
}
```

## Integration Examples

### React Native Component

```typescript
import React, { useEffect, useState } from 'react';
import { View, Text, Button, ScrollView } from 'react-native';
import { 
  isSensorAvailable, 
  enableLogging, 
  setLogLevel, 
  LogLevel,
  getLogs,
  LogEntry 
} from '@sbaiahmed1/react-native-biometrics';

const BiometricComponent: React.FC = () => {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  
  useEffect(() => {
    // Enable logging for development
    if (__DEV__) {
      enableLogging(true);
      setLogLevel(LogLevel.DEBUG);
    }
  }, []);
  
  const handleBiometricCheck = async () => {
    try {
      const result = await isSensorAvailable();
      
      // Update logs display
      setLogs(getLogs());
      
      return result;
    } catch (error) {
      // Logs will automatically capture the error
      setLogs(getLogs());
      throw error;
    }
  };
  
  return (
    <View>
      <Button title="Check Biometrics" onPress={handleBiometricCheck} />
      
      {__DEV__ && (
        <ScrollView style={{ maxHeight: 200 }}>
          {logs.map((log, index) => (
            <Text key={index} style={{ fontSize: 10 }}>
              [{LogLevel[log.level]}] {log.message}
            </Text>
          ))}
        </ScrollView>
      )}
    </View>
  );
};
```

### Error Reporting Integration

The library adds entries to `getLogs()` only in development builds, so this attaches log context to reports from development builds. In production, report the failed call's `errorCode` instead.

```typescript
import { getLogs, LogLevel } from '@sbaiahmed1/react-native-biometrics';
import crashlytics from '@react-native-firebase/crashlytics';

function reportBiometricIssue(error: Error) {
  // Get recent biometric logs
  const logs = getLogs();
  const recentLogs = logs.slice(-10); // Last 10 logs
  
  // Format logs for crash reporting
  const logContext = recentLogs.map(log => 
    `[${LogLevel[log.level]}] ${log.timestamp} ${log.context}: ${log.message}`
  ).join('\n');
  
  // Report to crash analytics with context
  crashlytics().recordError(error);
  crashlytics().setAttributes({
    biometric_logs: logContext,
    error_context: 'biometric_operation'
  });
}
```

## Best Practices

### Development

1. **Enable Debug Logging**: Use `LogLevel.DEBUG` during development
2. **Monitor All Operations**: Enable logging for all biometric operations
3. **Regular Log Review**: Periodically review logs for patterns

```typescript
// Development setup
if (__DEV__) {
  enableLogging(true);
  setLogLevel(LogLevel.DEBUG);
}
```

### Production

The JavaScript logger records the library's calls in development builds only (see [Development and Release Builds](#development-and-release-builds)). Keep `setDebugMode(true)` out of release builds, because the native log lines it turns on are written there too. Rely on the rejections and `errorCode` values the API returns.

### Performance

1. **No JavaScript Logging in Release Builds**: In a release build, each library call skips its JavaScript logging. The native debug lines are still written while debug mode is on
2. **Use Appropriate Levels**: Higher log levels have less performance impact
3. **Bounded Log Storage**: The logger keeps the 100 most recent entries in memory, and that limit cannot be set

## Troubleshooting

### Common Issues

**Logs Not Appearing**
- Ensure logging is enabled: `enableLogging(true)`
- Check log level: `setLogLevel(LogLevel.DEBUG)`
- Verify console output in your development environment
- Entries from the library's own calls only appear in development builds

**Too Many Logs**
- Increase log level: `setLogLevel(LogLevel.INFO)` or higher
- Disable debug mode: `setDebugMode(false)`
- Clear logs regularly: `clearLogs()`

**Performance Issues**
- Raise the log level: `setLogLevel(LogLevel.WARN)`
- Disable logging entirely if not needed
- Clear logs more frequently

### Debug Commands

```typescript
// Check current logger configuration
import { logger, getLogs, LogLevel } from '@sbaiahmed1/react-native-biometrics';
console.log('Logger config:', logger.getConfig());

// Get log statistics
const logs = getLogs();
console.log('Total logs:', logs.length);
console.log('Error logs:', logs.filter(l => l.level === LogLevel.ERROR).length);
```

## API Reference

### Functions

- `enableLogging(enabled: boolean = true)`: Enable/disable logging
- `setLogLevel(level: LogLevel)`: Set minimum log level
- `configureLogger(config: Partial<LoggerConfig>)`: Configure logger settings
- `getLogs(): LogEntry[]`: Get all stored logs
- `clearLogs(): void`: Clear all stored logs

### Types

- `LogLevel`: Enumeration of log levels
- `LogEntry`: Structure of a log entry
- `LoggerConfig`: Logger configuration interface

### Logger Instance

```typescript
import { logger } from '@sbaiahmed1/react-native-biometrics';

// Direct logger methods
logger.debug('Debug message', 'context', data);
logger.info('Info message', 'context', data);
logger.warn('Warning message', 'context', data);
logger.error('Error message', 'context', error, data);
```