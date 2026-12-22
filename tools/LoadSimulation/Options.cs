namespace StlaTdm.LoadSimulation;

// Command line: `--name value` pairs, and `--enforce` / `--keep` as switches. Defaults follow PRD 7.1's steady-state mix:
// 35 of 50 clients query, 10 save a registration every 15 seconds, 5 keep uploading.
public sealed class Options
{
    public required string Package { get; init; }
    public required string Shared { get; init; }
    public int Clients { get; init; } = 50;
    public int Queriers { get; init; }
    public int Registrars { get; init; }
    public int Uploaders { get; init; }
    public int Tests { get; init; } = 500;
    public int DurationSeconds { get; init; } = 300;
    public int RegisterIntervalSeconds { get; init; } = 15;
    public int UploadMegabytes { get; init; } = 100;
    public int UploadSmallFiles { get; init; } = 200;
    public int BasePort { get; init; } = 21000;
    public string Out { get; init; } = Path.Combine("artifacts", "acceptance", "load-" + DateTime.Now.ToString("yyyyMMdd-HHmmss"));
    public bool Enforce { get; init; }
    public bool Smoke { get; init; }
    public bool Keep { get; init; }

    public static Options Parse(string[] args)
    {
        var values = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        var switches = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        for (var i = 0; i < args.Length; i++)
        {
            if (!args[i].StartsWith("--", StringComparison.Ordinal)) throw new ArgumentException($"Unexpected argument {args[i]}.");
            var name = args[i][2..];
            if (name is "enforce" or "smoke" or "keep") switches.Add(name);
            else if (i + 1 < args.Length) values[name] = args[++i];
            else throw new ArgumentException($"--{name} needs a value.");
        }

        int Number(string name, int fallback) => values.TryGetValue(name, out var text) ? int.Parse(text) : fallback;
        var clients = Number("clients", 50);
        if (clients < 3) throw new ArgumentException("At least 3 clients are needed (one to seed, one to query, one to observe).");
        // The default split is 70% / 20% / 10%, with at least one of each.
        var uploaders = Number("uploaders", Math.Max(1, clients / 10));
        var registrars = Number("registrars", Math.Max(1, clients / 5));
        var queriers = Number("queriers", Math.Max(1, clients - uploaders - registrars));
        return new Options
        {
            Package = values.TryGetValue("package", out var package) ? package : throw new ArgumentException("--package <folder with STLA-TDM.exe> is required."),
            Shared = values.TryGetValue("shared", out var shared) ? shared : throw new ArgumentException("--shared <test folder on the shared drive> is required."),
            Clients = clients, Queriers = queriers, Registrars = registrars, Uploaders = uploaders,
            Tests = Number("tests", 500), DurationSeconds = Number("duration", 300), RegisterIntervalSeconds = Number("register-interval", 15),
            UploadMegabytes = Number("upload-mb", 100), UploadSmallFiles = Number("upload-files", 200), BasePort = Number("base-port", 21000),
            Out = values.TryGetValue("out", out var output) ? output : Path.Combine("artifacts", "acceptance", "load-" + DateTime.Now.ToString("yyyyMMdd-HHmmss")),
            Enforce = switches.Contains("enforce"), Smoke = switches.Contains("smoke"), Keep = switches.Contains("keep"),
        };
    }
}
