using System.Text;

namespace StlaTdm.Api.Storage.Logging;

public sealed class RotatingFileLoggerProvider(string directory, long maxBytes = 5 * 1024 * 1024, int keep = 5) : ILoggerProvider
{
    private readonly object _gate = new();

    private string FilePath(int index) =>
        Path.Combine(directory, index == 0 ? "stla-tdm.log" : $"stla-tdm.{index}.log");

    public ILogger CreateLogger(string categoryName) => new FileLogger(this, categoryName);

    public void Dispose()
    {
    }

    private void Write(string line)
    {
        lock (_gate)
        {
            try
            {
                Directory.CreateDirectory(directory);
                Rotate();
                File.AppendAllText(FilePath(0), line + Environment.NewLine, Encoding.UTF8);
            }
            catch (IOException)
            {
                // A logging failure must not break the request being served.
            }
        }
    }

    private void Rotate()
    {
        var current = new FileInfo(FilePath(0));
        if (!current.Exists || current.Length < maxBytes)
        {
            return;
        }

        File.Delete(FilePath(keep));
        for (var i = keep - 1; i >= 0; i--)
        {
            if (File.Exists(FilePath(i)))
            {
                File.Move(FilePath(i), FilePath(i + 1));
            }
        }
    }

    private sealed class FileLogger(RotatingFileLoggerProvider provider, string category) : ILogger
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => logLevel != LogLevel.None;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
        {
            if (!IsEnabled(logLevel))
            {
                return;
            }
            var line = $"{DateTime.UtcNow:O} [{logLevel}] {category}: {formatter(state, exception)}";
            provider.Write(exception is null ? line : line + Environment.NewLine + exception);
        }
    }
}
