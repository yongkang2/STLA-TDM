using System.IO.Compression;
using System.Text.Json;
using StlaTdm.Api;
using StlaTdm.Api.Storage.Logging;
using StlaTdm.Api.Storage.SharedFolder;

namespace StlaTdm.Api.Tests;

public class DiagnosticBundleTests
{
    [Fact]
    public void Create_includes_version_and_lock_samples_but_only_event_headers()
    {
        var logs = Path.Combine(Path.GetTempPath(), "stla-tdm-diagnostics-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(logs);
        try
        {
            const string header = "2026-12-07T00:00:00.000Z [Information] StlaTdm.Api.UploadHandler";
            const string sensitive = "C:\\private\\share\\VIN-SECRET-123 exception payload";
            File.WriteAllLines(Path.Combine(logs, "stla-tdm.log"),
            [
                header + ": " + sensitive,
                "unstructured " + sensitive,
            ]);

            const double lockWaitMs = 98765.4321;
            DiagnosticBundle.Record(new CommitDiagnostics(lockWaitMs, 321.5, 7, 42));

            using var buffer = new MemoryStream(DiagnosticBundle.Create(logs));
            using var archive = new ZipArchive(buffer, ZipArchiveMode.Read);
            Assert.Equal(new[] { "version.txt", "publish-lock.json", "events.log" }, archive.Entries.Select(entry => entry.FullName));

            using var version = new StreamReader(archive.GetEntry("version.txt")!.Open());
            Assert.Equal(AppInfo.Version, (version.ReadToEnd()).Trim());

            using var samples = JsonDocument.Parse(archive.GetEntry("publish-lock.json")!.Open());
            Assert.Contains(samples.RootElement.EnumerateArray(), sample =>
                sample.GetProperty("Timing").GetProperty("LockWaitMs").GetDouble() == lockWaitMs);

            using var events = new StreamReader(archive.GetEntry("events.log")!.Open());
            var eventText = events.ReadToEnd();
            Assert.Equal(header, eventText.Trim());
            Assert.DoesNotContain(sensitive, eventText);
        }
        finally
        {
            Directory.Delete(logs, recursive: true);
        }
    }
}
