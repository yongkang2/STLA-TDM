using System.Runtime.InteropServices;
using System.Runtime.Versioning;

namespace StlaTdm.Api;

[SupportedOSPlatform("windows")]
public sealed class TrayIconHost : IDisposable
{
    private const uint WmApp = 0x8000;
    private const uint WmTrayIcon = WmApp + 1;
    private const uint WmNull = 0x0000;
    private const uint WmDestroy = 0x0002;
    private const uint WmClose = 0x0010;
    private const uint WmContextMenu = 0x007B;
    private const uint WmLButtonDblClk = 0x0203;
    private const uint WmRButtonUp = 0x0205;

    private const uint NimAdd = 0x00000000;
    private const uint NimDelete = 0x00000002;
    private const uint NifMessage = 0x00000001;
    private const uint NifIcon = 0x00000002;
    private const uint NifTip = 0x00000004;

    private const uint MfString = 0x00000000;
    private const uint MfGrayed = 0x00000001;
    private const uint MfSeparator = 0x00000800;
    private const uint TpmRightButton = 0x0002;
    private const uint TpmNonotify = 0x0080;
    private const uint TpmReturnCmd = 0x0100;

    private const uint CmdOpen = 1001;
    private const uint CmdExit = 1002;

    private readonly string _url;
    private readonly Action _stopApplication;
    private readonly ILogger _logger;
    private readonly Func<string?>? _statusProvider;
    private readonly WndProcDelegate _wndProc;
    private readonly Thread _thread;
    private readonly ManualResetEventSlim _ready = new(false);

    private IntPtr _hwnd;
    private IntPtr _icon;
    private bool _ownsIcon;
    private uint _taskbarCreatedMessage;
    private int _disposed;

    private TrayIconHost(string url, Action stopApplication, ILogger logger, Func<string?>? statusProvider)
    {
        _url = url;
        _stopApplication = stopApplication;
        _logger = logger;
        _statusProvider = statusProvider;
        _wndProc = WindowProc;
        _thread = new Thread(RunMessageLoop)
        {
            IsBackground = true,
            Name = "STLA-TDM Tray",
        };
        _thread.SetApartmentState(ApartmentState.STA);
        _thread.Start();
        _ready.Wait(TimeSpan.FromSeconds(2));
    }

    public static TrayIconHost? TryStart(string? url, Action stopApplication, ILogger logger, Func<string?>? statusProvider = null)
    {
        if (string.IsNullOrWhiteSpace(url)) return null;
        try
        {
            return new TrayIconHost(url, stopApplication, logger, statusProvider);
        }
        catch (Exception e)
        {
            logger.LogWarning(e, "Could not start the STLA-TDM system tray icon.");
            return null;
        }
    }

    private void RunMessageLoop()
    {
        var className = $"STLA_TDM_TRAY_{Environment.ProcessId}_{Guid.NewGuid():N}";
        var hInstance = GetModuleHandleW(null);
        _taskbarCreatedMessage = RegisterWindowMessageW("TaskbarCreated");

        var wndClass = new WndClassExW
        {
            cbSize = (uint)Marshal.SizeOf<WndClassExW>(),
            lpfnWndProc = _wndProc,
            hInstance = hInstance,
            lpszClassName = className,
        };

        if (RegisterClassExW(ref wndClass) == 0)
        {
            _ready.Set();
            return;
        }

        try
        {
            _hwnd = CreateWindowExW(0, className, "STLA-TDM", 0, 0, 0, 0, 0, IntPtr.Zero, IntPtr.Zero, hInstance, IntPtr.Zero);
            if (_hwnd == IntPtr.Zero)
            {
                _ready.Set();
                return;
            }

            LoadTrayIcon();
            AddTrayIcon();
            _ready.Set();

            while (GetMessageW(out var msg, IntPtr.Zero, 0, 0) > 0)
            {
                TranslateMessage(ref msg);
                DispatchMessageW(ref msg);
            }
        }
        catch (Exception e)
        {
            _logger.LogWarning(e, "STLA-TDM system tray loop stopped unexpectedly.");
            _ready.Set();
        }
        finally
        {
            RemoveTrayIcon();
            if (_ownsIcon && _icon != IntPtr.Zero)
            {
                DestroyIcon(_icon);
                _icon = IntPtr.Zero;
            }
            UnregisterClassW(className, hInstance);
        }
    }

    private void LoadTrayIcon()
    {
        var processPath = Environment.ProcessPath;
        if (!string.IsNullOrWhiteSpace(processPath))
        {
            var smallIcons = new IntPtr[1];
            if (ExtractIconExW(processPath, 0, null, smallIcons, 1) > 0 && smallIcons[0] != IntPtr.Zero)
            {
                _icon = smallIcons[0];
                _ownsIcon = true;
                return;
            }
        }
        _icon = LoadIconW(IntPtr.Zero, new IntPtr(32512)); // IDI_APPLICATION
        _ownsIcon = false;
    }

    private void AddTrayIcon()
    {
        if (_hwnd == IntPtr.Zero) return;
        var data = CreateNotifyIconData();
        Shell_NotifyIconW(NimAdd, ref data);
    }

    private void RemoveTrayIcon()
    {
        if (_hwnd == IntPtr.Zero) return;
        var data = CreateNotifyIconData();
        Shell_NotifyIconW(NimDelete, ref data);
    }

    private NotifyIconDataW CreateNotifyIconData() => new()
    {
        cbSize = (uint)Marshal.SizeOf<NotifyIconDataW>(),
        hWnd = _hwnd,
        uID = 1,
        uFlags = NifMessage | NifIcon | NifTip,
        uCallbackMessage = WmTrayIcon,
        hIcon = _icon,
        szTip = $"STLA-TDM {AppInfo.Version}",
        szInfo = string.Empty,
        szInfoTitle = string.Empty,
    };

    private IntPtr WindowProc(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam)
    {
        if (msg == WmTrayIcon)
        {
            var trayEvent = (uint)(lParam.ToInt64() & 0xFFFF);
            if (trayEvent == WmLButtonDblClk)
            {
                BrowserLauncher.Open(_url);
                return IntPtr.Zero;
            }
            if (trayEvent is WmRButtonUp or WmContextMenu)
            {
                ShowContextMenu(hWnd);
                return IntPtr.Zero;
            }
        }
        else if (_taskbarCreatedMessage != 0 && msg == _taskbarCreatedMessage)
        {
            AddTrayIcon();
            return IntPtr.Zero;
        }
        else if (msg == WmClose)
        {
            DestroyWindow(hWnd);
            return IntPtr.Zero;
        }
        else if (msg == WmDestroy)
        {
            RemoveTrayIcon();
            PostQuitMessage(0);
            return IntPtr.Zero;
        }

        return DefWindowProcW(hWnd, msg, wParam, lParam);
    }

    private void ShowContextMenu(IntPtr hWnd)
    {
        var menu = CreatePopupMenu();
        if (menu == IntPtr.Zero) return;
        try
        {
            AppendMenuW(menu, MfString | MfGrayed, UIntPtr.Zero, $"STLA-TDM {AppInfo.Version}");
            var status = _statusProvider?.Invoke();
            if (!string.IsNullOrWhiteSpace(status))
            {
                AppendMenuW(menu, MfString | MfGrayed, UIntPtr.Zero, status);
            }
            AppendMenuW(menu, MfSeparator, UIntPtr.Zero, null);
            AppendMenuW(menu, MfString, new UIntPtr(CmdOpen), "Open STLA-TDM / 打开页面");
            AppendMenuW(menu, MfString, new UIntPtr(CmdExit), "Exit STLA-TDM / 退出程序");

            GetCursorPos(out var point);
            SetForegroundWindow(hWnd);
            var command = TrackPopupMenuEx(menu, TpmRightButton | TpmReturnCmd | TpmNonotify, point.X, point.Y, hWnd, IntPtr.Zero);
            PostMessageW(hWnd, WmNull, IntPtr.Zero, IntPtr.Zero);

            if (command == CmdOpen)
            {
                BrowserLauncher.Open(_url);
            }
            else if (command == CmdExit)
            {
                _stopApplication();
            }
        }
        finally
        {
            DestroyMenu(menu);
        }
    }

    public void Dispose()
    {
        if (Interlocked.Exchange(ref _disposed, 1) != 0) return;
        if (_hwnd != IntPtr.Zero)
        {
            PostMessageW(_hwnd, WmClose, IntPtr.Zero, IntPtr.Zero);
            _thread.Join(TimeSpan.FromSeconds(2));
        }
        _ready.Dispose();
    }

    private delegate IntPtr WndProcDelegate(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct WndClassExW
    {
        public uint cbSize;
        public uint style;
        public WndProcDelegate lpfnWndProc;
        public int cbClsExtra;
        public int cbWndExtra;
        public IntPtr hInstance;
        public IntPtr hIcon;
        public IntPtr hCursor;
        public IntPtr hbrBackground;
        public string? lpszMenuName;
        public string lpszClassName;
        public IntPtr hIconSm;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct NotifyIconDataW
    {
        public uint cbSize;
        public IntPtr hWnd;
        public uint uID;
        public uint uFlags;
        public uint uCallbackMessage;
        public IntPtr hIcon;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)]
        public string szTip;
        public uint dwState;
        public uint dwStateMask;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)]
        public string szInfo;
        public uint uTimeoutOrVersion;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 64)]
        public string szInfoTitle;
        public uint dwInfoFlags;
        public Guid guidItem;
        public IntPtr hBalloonIcon;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct Point
    {
        public int X;
        public int Y;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct Msg
    {
        public IntPtr hwnd;
        public uint message;
        public IntPtr wParam;
        public IntPtr lParam;
        public uint time;
        public Point pt;
        public uint lPrivate;
    }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern IntPtr GetModuleHandleW(string? lpModuleName);

    [DllImport("user32.dll", CharSet = CharSet.Unicode, ExactSpelling = true, SetLastError = true)]
    private static extern ushort RegisterClassExW(ref WndClassExW lpwcx);

    [DllImport("user32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern bool UnregisterClassW(string lpClassName, IntPtr hInstance);

    [DllImport("user32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern uint RegisterWindowMessageW(string lpString);

    [DllImport("user32.dll", CharSet = CharSet.Unicode, ExactSpelling = true, SetLastError = true)]
    private static extern IntPtr CreateWindowExW(
        uint dwExStyle, string lpClassName, string lpWindowName, uint dwStyle,
        int x, int y, int nWidth, int nHeight, IntPtr hWndParent, IntPtr hMenu, IntPtr hInstance, IntPtr lpParam);

    [DllImport("user32.dll", ExactSpelling = true)]
    private static extern bool DestroyWindow(IntPtr hWnd);

    [DllImport("user32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern IntPtr DefWindowProcW(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);

    [DllImport("user32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern int GetMessageW(out Msg lpMsg, IntPtr hWnd, uint wMsgFilterMin, uint wMsgFilterMax);

    [DllImport("user32.dll", ExactSpelling = true)]
    private static extern bool TranslateMessage(ref Msg lpMsg);

    [DllImport("user32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern IntPtr DispatchMessageW(ref Msg lpMsg);

    [DllImport("user32.dll", ExactSpelling = true)]
    private static extern void PostQuitMessage(int nExitCode);

    [DllImport("user32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern bool PostMessageW(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);

    [DllImport("user32.dll", ExactSpelling = true)]
    private static extern IntPtr CreatePopupMenu();

    [DllImport("user32.dll", ExactSpelling = true)]
    private static extern bool DestroyMenu(IntPtr hMenu);

    [DllImport("user32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern bool AppendMenuW(IntPtr hMenu, uint uFlags, UIntPtr uIDNewItem, string? lpNewItem);

    [DllImport("user32.dll", ExactSpelling = true)]
    private static extern uint TrackPopupMenuEx(IntPtr hMenu, uint uFlags, int x, int y, IntPtr hWnd, IntPtr lptpm);

    [DllImport("user32.dll", ExactSpelling = true)]
    private static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll", ExactSpelling = true)]
    private static extern bool GetCursorPos(out Point lpPoint);

    [DllImport("user32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern IntPtr LoadIconW(IntPtr hInstance, IntPtr lpIconName);

    [DllImport("user32.dll", ExactSpelling = true)]
    private static extern bool DestroyIcon(IntPtr hIcon);

    [DllImport("shell32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern uint ExtractIconExW(string lpszFile, int nIconIndex, IntPtr[]? phiconLarge, IntPtr[]? phiconSmall, uint nIcons);

    [DllImport("shell32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern bool Shell_NotifyIconW(uint dwMessage, ref NotifyIconDataW lpData);
}
