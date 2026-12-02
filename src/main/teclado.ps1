# Auxiliar de teclado do Cadastro Rápido.
# Lê um comando JSON por linha no stdin e responde uma linha JSON no stdout.
#   {"texto":"..."}  {"tecla":"Tab"}  {"atalho":"Alt+I"}  {"janela":true}
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.Encoding]::UTF8
[Console]::OutputEncoding = [Text.Encoding]::UTF8

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;

public static class Teclado {
  [StructLayout(LayoutKind.Sequential)]
  struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)]
  struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Explicit)]
  struct UNIAO { [FieldOffset(0)] public KEYBDINPUT ki; [FieldOffset(0)] public MOUSEINPUT mi; }
  [StructLayout(LayoutKind.Sequential)]
  struct INPUT { public uint type; public UNIAO u; }

  [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, INPUT[] inputs, int tamanho);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int max);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern IntPtr GetParent(IntPtr h);
  [StructLayout(LayoutKind.Sequential)]
  struct RECT { public int l, t, r, b; }
  [StructLayout(LayoutKind.Sequential)]
  struct GUITHREADINFO { public int cbSize; public uint flags; public IntPtr hwndActive, hwndFocus, hwndCapture, hwndMenuOwner, hwndMoveSize, hwndCaret; public RECT rcCaret; }
  [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint thread, ref GUITHREADINFO info);

  const uint UNICODE = 0x0004, SOLTAR = 0x0002;

  static INPUT Tecla(ushort vk, ushort scan, uint flags) {
    var i = new INPUT { type = 1 };
    i.u.ki = new KEYBDINPUT { wVk = vk, wScan = scan, dwFlags = flags };
    return i;
  }

  static void Enviar(params INPUT[] lista) {
    SendInput((uint)lista.Length, lista, Marshal.SizeOf(typeof(INPUT)));
  }

  public static void Texto(string s) {
    foreach (char c in s) Enviar(Tecla(0, c, UNICODE), Tecla(0, c, UNICODE | SOLTAR));
  }

  public static void Virtual(ushort vk) {
    Enviar(Tecla(vk, 0, 0), Tecla(vk, 0, SOLTAR));
  }

  public static void ComAlt(ushort vk) {
    Enviar(Tecla(0x12, 0, 0), Tecla(vk, 0, 0), Tecla(vk, 0, SOLTAR), Tecla(0x12, 0, SOLTAR));
  }

  public static string Janela() {
    var sb = new StringBuilder(512);
    GetWindowText(GetForegroundWindow(), sb, 512);
    return sb.ToString();
  }

  static string Titulo(IntPtr h) {
    var sb = new StringBuilder(512);
    GetWindowText(h, sb, 512);
    return sb.ToString();
  }

  // Títulos do campo com o cursor até a janela da frente (janelas de dentro, como "Sócio ()" no Domínio).
  public static string[] Titulos() {
    var lista = new System.Collections.Generic.List<string>();
    uint pid;
    uint thread = GetWindowThreadProcessId(GetForegroundWindow(), out pid);
    var info = new GUITHREADINFO();
    info.cbSize = Marshal.SizeOf(typeof(GUITHREADINFO));
    if (!GetGUIThreadInfo(thread, ref info)) return lista.ToArray();
    IntPtr h = info.hwndFocus != IntPtr.Zero ? info.hwndFocus : info.hwndActive;
    for (int n = 0; h != IntPtr.Zero && n < 30; n++, h = GetParent(h)) {
      string t = Titulo(h);
      if (t.Length > 0) lista.Add(t);
    }
    return lista.ToArray();
  }

  public static string Processo() {
    uint pid;
    GetWindowThreadProcessId(GetForegroundWindow(), out pid);
    try { return System.Diagnostics.Process.GetProcessById((int)pid).ProcessName + ".exe"; }
    catch { return ""; }
  }
}
'@

$teclas = @{ 'Tab' = 0x09; 'Enter' = 0x0D; 'F2' = 0x71; 'Down' = 0x28; 'Up' = 0x26; 'Esc' = 0x1B; 'Home' = 0x24; 'End' = 0x23; 'Delete' = 0x2E }

function Responder($obj) {
  [Console]::Out.WriteLine(($obj | ConvertTo-Json -Compress))
  [Console]::Out.Flush()
}

Responder @{ pronto = $true }
while ($null -ne ($linha = [Console]::In.ReadLine())) {
  try {
    $c = $linha | ConvertFrom-Json
    if ($null -ne $c.texto) { [Teclado]::Texto([string]$c.texto); Responder @{ ok = $true } }
    elseif ($null -ne $c.tecla) {
      if (-not $teclas.ContainsKey([string]$c.tecla)) { throw "Tecla desconhecida: $($c.tecla)" }
      [Teclado]::Virtual([uint16]$teclas[[string]$c.tecla]); Responder @{ ok = $true }
    }
    elseif ($null -ne $c.atalho) {
      if ([string]$c.atalho -notmatch '^Alt\+([A-Z0-9])$') { throw "Atalho desconhecido: $($c.atalho)" }
      [Teclado]::ComAlt([uint16][char]$Matches[1]); Responder @{ ok = $true }
    }
    elseif ($c.janela) { Responder @{ titulo = [Teclado]::Janela(); processo = [Teclado]::Processo(); titulos = @([Teclado]::Titulos()) } }
    else { throw 'Comando desconhecido' }
  } catch {
    Responder @{ erro = "$_" }
  }
}
