using StlaTdm.LoadSimulation;

// Usage: dotnet run --project tools/LoadSimulation -c Release -- --package <package folder> --shared <test folder on the share> [options]
// Options: --clients 50 --queriers N --registrars N --uploaders N --tests 500 --duration 300 --register-interval 15
//          --upload-mb 100 --upload-files 200 --base-port 21000 --out <folder> --enforce --keep
try
{
    return await new Runner(Options.Parse(args)).RunAsync();
}
catch (ArgumentException e)
{
    Console.Error.WriteLine(e.Message);
    return 64;
}
