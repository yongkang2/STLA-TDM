using System.Collections.Concurrent;
using System.IO.Compression;
using System.Text.Json;
using System.Text.RegularExpressions;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Storage.Logging;

public static partial class DiagnosticBundle
{
    private static readonly ConcurrentQueue<(DateTimeOffset At, CommitDiagnostics Timing)> LockSamples = new();

    public static void Record(CommitDiagnostics timing)
    {
        LockSamples.Enqueue((DateTimeOffset.UtcNow, timing));
        while (LockSamples.Count > 512 && LockSamples.TryDequeue(out _)) { }
    }

    // Export only the fixed header. Exception traces and message fields may contain paths and record contents.
    [GeneratedRegex(@"^([0-9T:Z.\-]+ \[(?:Trace|Debug|Information|Warning|Error|Critical)\] StlaTdm\.Api\.[A-Za-z0-9.]+): ")]
    private static partial Regex EventHeader();

    public static byte[] Create(string logs)
    {
        using var output = new MemoryStream();
        using (var zip = new ZipArchive(output, ZipArchiveMode.Create, leaveOpen: true))
        {
            using (var metadata = zip.CreateEntry("version.txt").Open())
            using (var writer = new StreamWriter(metadata))
            {
                writer.WriteLine(AppInfo.Version);
            }
            using (var samples = zip.CreateEntry("publish-lock.json").Open())
            {
                JsonSerializer.Serialize(samples, LockSamples.ToArray().Select(entry => new { entry.At, entry.Timing }));
            }
            using var events = zip.CreateEntry("events.log").Open();
            using var lines = new StreamWriter(events);
            for (var index = 5; index >= 0; index--)
            {
                var name = index == 0 ? "stla-tdm.log" : $"stla-tdm.{index}.log";
                try
                {
                    using var stream = new FileStream(Path.Combine(logs, name), FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
                    using var reader = new StreamReader(stream);
                    while (reader.ReadLine() is { } line)
                    {
                        var header = EventHeader().Match(line);
                        if (header.Success) lines.WriteLine(header.Groups[1].Value);
                    }
                }
                catch (FileNotFoundException) { }
            }
        }
        return output.ToArray();
    }
}
