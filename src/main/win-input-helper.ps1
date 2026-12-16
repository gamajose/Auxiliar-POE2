Add-Type @"
using System;
using System.Text;
using System.Threading;
using System.Diagnostics;
using System.Runtime.InteropServices;

public class PoeWinHelper {
  [StructLayout(LayoutKind.Sequential)]
  public struct INPUT {
    public uint type;
    public InputUnion U;
  }

  [StructLayout(LayoutKind.Explicit)]
  public struct InputUnion {
    [FieldOffset(0)] public KEYBDINPUT ki;
    [FieldOffset(0)] public MOUSEINPUT mi;
  }

  [StructLayout(LayoutKind.Sequential)]
  public struct KEYBDINPUT {
    public ushort wVk;
    public ushort wScan;
    public uint dwFlags;
    public uint time;
    public UIntPtr dwExtraInfo;
  }

  [StructLayout(LayoutKind.Sequential)]
  public struct MOUSEINPUT {
    public int dx;
    public int dy;
    public uint mouseData;
    public uint dwFlags;
    public uint time;
    public UIntPtr dwExtraInfo;
  }

  const uint INPUT_KEYBOARD = 1;
  const uint KEYEVENTF_KEYUP = 0x0002;
  const ushort VK_SHIFT = 0x10;
  const ushort VK_CONTROL = 0x11;
  const ushort VK_MENU = 0x12;
  const ushort VK_LMENU = 0xA4;
  const ushort VK_RMENU = 0xA5;
  const ushort VK_LCONTROL = 0xA2;
  const ushort VK_RCONTROL = 0xA3;
  const ushort VK_C = 0x43;
  const ushort VK_D = 0x44;

  [DllImport("user32.dll")]
  public static extern IntPtr GetForegroundWindow();

  [DllImport("user32.dll")]
  public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);

  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);

  [DllImport("user32.dll")]
  public static extern bool SetForegroundWindow(IntPtr hWnd);

  [DllImport("user32.dll")]
  public static extern short GetAsyncKeyState(int vKey);

  [DllImport("user32.dll", SetLastError = true)]
  public static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);

  static bool IsDown(int vk) {
    return (GetAsyncKeyState(vk) & 0x8000) != 0;
  }

  static void SendKey(ushort vk, bool keyUp) {
    INPUT[] inp = new INPUT[1];
    inp[0].type = INPUT_KEYBOARD;
    inp[0].U.ki.wVk = vk;
    inp[0].U.ki.wScan = 0;
    inp[0].U.ki.dwFlags = keyUp ? KEYEVENTF_KEYUP : 0;
    inp[0].U.ki.time = 0;
    inp[0].U.ki.dwExtraInfo = UIntPtr.Zero;
    SendInput(1, inp, Marshal.SizeOf(typeof(INPUT)));
  }

  public static string GetForegroundInfo() {
    IntPtr h = GetForegroundWindow();
    uint pid = 0;
    GetWindowThreadProcessId(h, out pid);
    string proc = "";
    try {
      proc = Process.GetProcessById((int)pid).ProcessName;
    } catch {}
    var sb = new StringBuilder(256);
    GetWindowText(h, sb, 256);
    string title = sb.ToString().Replace("\r", " ").Replace("\n", " ");
    return h.ToInt64().ToString() + "|" + proc + "|" + title;
  }

  public static string SendCopyChord() {
    bool altDown = IsDown(VK_MENU) || IsDown(VK_LMENU) || IsDown(VK_RMENU);
    bool shiftDown = IsDown(VK_SHIFT);
    bool ctrlAlreadyDown = IsDown(VK_CONTROL) || IsDown(VK_LCONTROL) || IsDown(VK_RCONTROL);

    if (altDown) {
      SendKey(VK_MENU, true);
      SendKey(VK_LMENU, true);
      SendKey(VK_RMENU, true);
    }
    if (shiftDown) {
      SendKey(VK_SHIFT, true);
    }
    if (IsDown(VK_D)) {
      SendKey(VK_D, true);
    }

    Thread.Sleep(15);

    if (!ctrlAlreadyDown) {
      SendKey(VK_CONTROL, false);
      Thread.Sleep(10);
    }

    SendKey(VK_C, false);
    Thread.Sleep(18);
    SendKey(VK_C, true);

    if (!ctrlAlreadyDown) {
      Thread.Sleep(10);
      SendKey(VK_CONTROL, true);
    }

    return "OK";
  }

  public static string FocusWindow(long hwndVal) {
    if (hwndVal == 0) return "NOOP";
    bool ok = SetForegroundWindow(new IntPtr(hwndVal));
    return ok ? "OK" : "FAIL";
  }
}
"@

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Write-Output "READY"
[Console]::Out.Flush()

while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $cmd = $line.Trim()
  if ($cmd -eq "FG") {
    Write-Output ("RES:" + [PoeWinHelper]::GetForegroundInfo())
    [Console]::Out.Flush()
  } elseif ($cmd -eq "COPY") {
    Write-Output ("RES:" + [PoeWinHelper]::SendCopyChord())
    [Console]::Out.Flush()
  } elseif ($cmd.StartsWith("FOCUS ")) {
    $hwndStr = $cmd.Substring(6).Trim()
    $hwnd = 0L
    [long]::TryParse($hwndStr, [ref]$hwnd) | Out-Null
    Write-Output ("RES:" + [PoeWinHelper]::FocusWindow($hwnd))
    [Console]::Out.Flush()
  } elseif ($cmd -eq "EXIT") {
    break
  } else {
    Write-Output "RES:UNKNOWN"
    [Console]::Out.Flush()
  }
}
