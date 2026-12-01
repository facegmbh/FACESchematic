# Drives a WinForms program by window messages and MSAA: one op per line of -Ops.
#   menu:File>Save As?            click a menu item (does not wait for what it opens)
#   wait:<title like>|<seconds>   wait for a top-level window
#   gone:<title like>|<seconds>   wait for it to close
#   list                          top-level windows with their controls
#   btn:<title like>|<text>       click a button by its text
#   id:<title like>|<ctrl id>     click a dialog button by its id (1 = OK/Save, 2 = Cancel, 6 = Yes, 7 = No)
#   file:<title like>|<path>      set a file dialog's file name
#   edit:<title like>|<class like>|<n>|<text>   set the n-th visible control of that class to text, then Enter
#   set:<title like>|<class like>|<n>|<text>    the same with the real mouse and keyboard — what EASE Focus's fields need
#   combo:<title like>|<n>|<index>              select an entry of the n-th visible combo box
#   click / dblclick:<title like>|<x>|<y>       a click as messages, x and y as in a screenshot of the window
#   realclick / rightclick:<title like>|<x>|<y> a click with the real mouse
#   hover:<title like>|<x>|<y>                  move the real mouse there and print the status line
#   grid:<title like>|<x,x,…>|<y,y,…>           hover every point, one "P <status line>" each (EASE Focus: level under the mouse)
#   under:<title like>|<x>|<y>                  the controls at a point
#   sleep:<ms>
param([string]$Proc, [string]$Ops, [string]$Log)
$ErrorActionPreference = "Stop"
Add-Type -ReferencedAssemblies Accessibility -TypeDefinition @"
using System; using System.Text; using System.Threading; using System.Collections.Generic; using System.Runtime.InteropServices; using Accessibility;
public class G {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("oleacc.dll")] static extern int AccessibleObjectFromWindow(IntPtr hwnd, uint id, ref Guid iid, [MarshalAs(UnmanagedType.Interface)] out object o);
  [DllImport("oleacc.dll")] static extern int AccessibleChildren(IAccessible c, int start, int n, [Out] object[] kids, out int got);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr p, EnumProc f, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetParent(IntPtr h);
  [DllImport("user32.dll")] static extern int GetDlgCtrlID(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetDlgItem(IntPtr h, int id);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr SendMessage(IntPtr h, uint m, IntPtr w, StringBuilder l);
  [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  public static string Text(IntPtr h){ int n=(int)SendMessage(h,0x000E,IntPtr.Zero,IntPtr.Zero); var s=new StringBuilder(n+2); SendMessage(h,0x000D,(IntPtr)(n+1),s); return s.ToString(); }
  public static string Cls(IntPtr h){ var s=new StringBuilder(256); GetClassName(h,s,256); return s.ToString(); }
  public static List<IntPtr> Tops(uint pid){ var l=new List<IntPtr>(); EnumWindows((h,x)=>{ uint p; GetWindowThreadProcessId(h,out p); if(p==pid && IsWindowVisible(h)) l.Add(h); return true; },IntPtr.Zero); return l; }
  public static List<IntPtr> Kids(IntPtr p){ var l=new List<IntPtr>(); EnumChildWindows(p,(h,x)=>{ l.Add(h); return true; },IntPtr.Zero); return l; }
  public static List<string> Items(IntPtr cb){ var l=new List<string>(); int n=(int)SendMessage(cb,0x0146,IntPtr.Zero,IntPtr.Zero); for(int i=0;i<n;i++){ int len=(int)SendMessage(cb,0x0149,(IntPtr)i,IntPtr.Zero); var s=new StringBuilder(len+2); SendMessage(cb,0x0148,(IntPtr)i,s); l.Add(s.ToString()); } return l; }
  public static void Select(IntPtr cb,int i){ SendMessage(cb,0x014E,(IntPtr)i,IntPtr.Zero); int id=GetDlgCtrlID(cb); SendMessage(GetParent(cb),0x0111,(IntPtr)((1<<16)|(id&0xFFFF)),cb); SendMessage(GetParent(cb),0x0111,(IntPtr)((8<<16)|(id&0xFFFF)),cb); }
  public static bool Checked(IntPtr b){ return ((int)SendMessage(b,0x00F0,IntPtr.Zero,IntPtr.Zero) & 1) == 1; }
  public static void Click(IntPtr b){ PostMessage(b,0x00F5,IntPtr.Zero,IntPtr.Zero); }
  public static void Close(IntPtr w){ PostMessage(w,0x0010,IntPtr.Zero,IntPtr.Zero); }
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr SendMessage(IntPtr h, uint m, IntPtr w, string l);
  public static void SetText(IntPtr h,string t){ SendMessage(h,0x000C,IntPtr.Zero,t); }
  // The file name of a common file dialog, the documented way (CDM_SETCONTROLTEXT, cmb13).
  public static void DialogFileName(IntPtr dlg,string t){ SendMessage(dlg,0x0468,(IntPtr)0x047C,t); }
  // Typing into an edit field character by character: unlike WM_SETTEXT this is what a
  // file dialog notices, and it needs neither focus nor the real keyboard.
  public static void Type(IntPtr h,string t){ SendMessage(h,0x00B1,IntPtr.Zero,(IntPtr)(-1)); SendMessage(h,0x0303,IntPtr.Zero,IntPtr.Zero); foreach(char c in t){ PostMessage(h,0x0102,(IntPtr)c,IntPtr.Zero); } }
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L,T,R,B; }
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  // A mouse click at a point of a window, given as in a screenshot of that window (pixels
  // from its top-left corner). It goes as messages to the innermost control there: no real
  // mouse moves, and the window need not be in front.
  public static string ClickAt(IntPtr top,int x,int y,bool twice){
    RECT wr; GetWindowRect(top,out wr); int sx=wr.L+x, sy=wr.T+y;
    IntPtr best=top; long bestArea=long.MaxValue;
    foreach(var c in Kids(top)){ if(!IsWindowVisible(c)) continue; RECT r; GetWindowRect(c,out r); if(sx>=r.L&&sx<r.R&&sy>=r.T&&sy<r.B){ long area=(long)(r.R-r.L)*(r.B-r.T); if(area<=bestArea){ bestArea=area; best=c; } } }
    RECT br; GetWindowRect(best,out br); IntPtr lp=(IntPtr)(((sy-br.T)<<16)|((sx-br.L)&0xFFFF));
    PostMessage(best,0x0200,IntPtr.Zero,lp); PostMessage(best,0x0201,(IntPtr)1,lp); PostMessage(best,0x0202,IntPtr.Zero,lp);
    if(twice){ PostMessage(best,0x0203,(IntPtr)1,lp); PostMessage(best,0x0202,IntPtr.Zero,lp); }
    return Cls(best)+" '"+Text(best)+"' at "+(sx-br.L)+","+(sy-br.T);
  }
  public static string Under(IntPtr top,int x,int y){
    RECT wr; GetWindowRect(top,out wr); int sx=wr.L+x, sy=wr.T+y; var sb=new StringBuilder();
    foreach(var c in Kids(top)){ if(!IsWindowVisible(c)) continue; RECT r; GetWindowRect(c,out r); if(sx>=r.L&&sx<r.R&&sy>=r.T&&sy<r.B) sb.AppendLine("   "+Cls(c)+" '"+Text(c)+"' "+(r.R-r.L)+"x"+(r.B-r.T)+" at "+(r.L-wr.L)+","+(r.T-wr.T)+" hwnd "+c); }
    return sb.ToString();
  }
  // The same click, slowly: move, press, release as separate steps with pauses — some
  // canvases only take a click they have seen the mouse arrive for.
  public static string SlowClick(IntPtr top,int x,int y){
    RECT wr; GetWindowRect(top,out wr); int sx=wr.L+x, sy=wr.T+y;
    IntPtr best=top; long bestArea=long.MaxValue;
    foreach(var c in Kids(top)){ if(!IsWindowVisible(c)) continue; RECT r; GetWindowRect(c,out r); if(sx>=r.L&&sx<r.R&&sy>=r.T&&sy<r.B){ long area=(long)(r.R-r.L)*(r.B-r.T); if(area<=bestArea){ bestArea=area; best=c; } } }
    RECT br; GetWindowRect(best,out br); int cx=sx-br.L, cy=sy-br.T;
    for(int i=6;i>=0;i--){ IntPtr lp=(IntPtr)(((cy+i)<<16)|((cx+i)&0xFFFF)); SendMessage(best,0x0200,IntPtr.Zero,lp); Thread.Sleep(40); }
    IntPtr p=(IntPtr)((cy<<16)|(cx&0xFFFF));
    SendMessage(best,0x0201,(IntPtr)1,p); Thread.Sleep(120); SendMessage(best,0x0200,(IntPtr)1,p); Thread.Sleep(60); SendMessage(best,0x0202,IntPtr.Zero,p);
    return Cls(best)+" at "+cx+","+cy;
  }
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x,int y);
  [DllImport("user32.dll")] static extern void mouse_event(uint f,uint dx,uint dy,uint d,UIntPtr e);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  // A click with the real mouse, for canvases that ask the system where the cursor is.
  public static string RealClick(IntPtr top,int x,int y,bool right){
    RECT wr; GetWindowRect(top,out wr); SetForegroundWindow(top); Thread.Sleep(300);
    SetCursorPos(wr.L+x-8,wr.T+y-8); Thread.Sleep(80); SetCursorPos(wr.L+x-3,wr.T+y-3); Thread.Sleep(80); SetCursorPos(wr.L+x,wr.T+y); Thread.Sleep(150);
    mouse_event(right?0x0008u:0x0002u,0,0,0,UIntPtr.Zero); Thread.Sleep(90); mouse_event(right?0x0010u:0x0004u,0,0,0,UIntPtr.Zero);
    return "foreground="+(GetForegroundWindow()==top);
  }
  // Move the real mouse to a point of the window (no click) and read the status line there.
  public static string Hover(IntPtr top,int x,int y){
    RECT wr; GetWindowRect(top,out wr); SetForegroundWindow(top);
    SetCursorPos(wr.L+x-4,wr.T+y-4); Thread.Sleep(60); SetCursorPos(wr.L+x-1,wr.T+y-1); Thread.Sleep(60); SetCursorPos(wr.L+x,wr.T+y); Thread.Sleep(350);
    return Status(top);
  }
  public static string Status(IntPtr top){
    string res=""; var t=new Thread(()=>{ try{
      foreach(var h in Kids(top)){ if(!IsWindowVisible(h)) continue; RECT r,wr; GetWindowRect(h,out r); GetWindowRect(top,out wr); if(r.B-r.T>26 || r.R-r.L<600 || r.T<wr.B-45) continue;
        IAccessible a=FromHwnd(h); if(a==null) continue; int cnt=a.accChildCount; var kids=new object[cnt]; int got; AccessibleChildren(a,0,cnt,kids,out got);
        for(int i=0;i<got;i++){ string nm=null; try{ var ia=kids[i] as IAccessible; nm = ia!=null ? ia.get_accName(0) : a.get_accName(kids[i]); }catch{} if(!string.IsNullOrEmpty(nm)) res+=nm+" | "; } }
    }catch(Exception e){ res="error: "+e.Message; } });
    t.SetApartmentState(ApartmentState.STA); t.Start(); t.Join(4000); return res;
  }
  public static void RealClickCtl(IntPtr top,IntPtr h){
    RECT r; GetWindowRect(h,out r); SetForegroundWindow(top); Thread.Sleep(200);
    SetCursorPos((r.L+r.R)/2,(r.T+r.B)/2); Thread.Sleep(120);
    mouse_event(0x0002u,0,0,0,UIntPtr.Zero); Thread.Sleep(80); mouse_event(0x0004u,0,0,0,UIntPtr.Zero); Thread.Sleep(200);
  }
  public static void Key(IntPtr h,int vk){ PostMessage(h,0x0100,(IntPtr)vk,IntPtr.Zero); PostMessage(h,0x0101,(IntPtr)vk,IntPtr.Zero); }

  static IAccessible FromHwnd(IntPtr h){ Guid g=new Guid("618736E0-3C3D-11CF-810C-00AA00389B71"); object o=null; try{ AccessibleObjectFromWindow(h,0xFFFFFFFC,ref g,out o); }catch{} return o as IAccessible; }
  static List<IAccessible> AccKids(IAccessible a){ var l=new List<IAccessible>(); int n=0; try{ n=a.accChildCount; }catch{} if(n<=0) return l; object[] k=new object[n]; int got; AccessibleChildren(a,0,n,k,out got); for(int i=0;i<got;i++){ var c=k[i] as IAccessible; if(c!=null) l.Add(c);} return l; }
  static string AccName(IAccessible a){ try{ return a.get_accName(0) ?? ""; }catch{ return ""; } }
  static IAccessible Find(IAccessible a,string name,int depth){ if(a==null||depth>6) return null; foreach(var c in AccKids(a)){ string n=AccName(c).Replace("&","").Trim(); if(n==name || (name.EndsWith("*") && n.StartsWith(name.TrimEnd('*')))) return c; } foreach(var c in AccKids(a)){ var r=Find(c,name,depth+1); if(r!=null) return r; } return null; }
  public static volatile string LastMenu = "";
  // A menu item that opens a modal dialog does not return from accDoDefaultAction until the
  // dialog is closed. So the click runs on a thread of its own and the caller watches for
  // what the click was meant to bring up.
  public static void Menu(IntPtr main, string path){
    LastMenu = "pending";
    var t = new Thread(() => {
      try {
        IAccessible cur=null; foreach(var h in Kids(main)){ if(Text(h).EndsWith("menuStrip1")) cur=FromHwnd(h); }
        if(cur==null){ LastMenu="no menu strip"; return; }
        foreach(var part in path.Split('>')){ var next=Find(cur,part,0); if(next==null){ LastMenu="not found: "+part; return; } cur=next; }
        LastMenu="clicked"; cur.accDoDefaultAction(0); LastMenu="returned";
      } catch(Exception e){ LastMenu="error: "+e.Message; }
    });
    t.SetApartmentState(ApartmentState.STA); t.IsBackground=true; t.Start();
  }
}
"@


"" | Set-Content $Log
function Say([string]$m) { Add-Content -Path $Log -Value $m -Encoding UTF8 }
$p = Get-Process | Where-Object { $_.ProcessName -like $Proc } | Select-Object -First 1
if (-not $p) { Say "no process like $Proc"; Say "done"; exit }
function Tops { [G]::Tops([uint32]$p.Id) }
function Win([string]$like, [int]$seconds = 0) {
  $until = (Get-Date).AddSeconds($seconds)
  do { $w = Tops | Where-Object { [G]::Text($_) -like $like } | Select-Object -First 1; if ($w) { return $w }; Start-Sleep -Milliseconds 200 } while ((Get-Date) -lt $until)
  return [IntPtr]::Zero
}
$main = Tops | Where-Object { [G]::Text($_) -like "*EASE Focus 3, Version*" -or [G]::Text($_) -like "View GLL*" } | Select-Object -First 1
foreach ($op in (Get-Content $Ops -Encoding UTF8 | Where-Object { $_.Trim() })) {
  try {
    $k, $rest = $op.Split(":", 2); $a = @(); if ($rest) { $a = $rest.Split("|") }
    switch ($k) {
      "menu" { [G]::Menu($main, $rest); Start-Sleep -Milliseconds 700; Say "menu $rest -> $([G]::LastMenu)" }
      "wait" { $w = Win $a[0] ([int]$a[1]); Say ("wait $($a[0]) -> " + $(if ($w -ne [IntPtr]::Zero) { "'" + [G]::Text($w) + "'" } else { "NOT THERE" })) }
      "gone" { $until = (Get-Date).AddSeconds([int]$a[1]); while ((Get-Date) -lt $until -and (Win $a[0]) -ne [IntPtr]::Zero) { Start-Sleep -Milliseconds 200 }; Say ("gone $($a[0]) -> " + ((Win $a[0]) -eq [IntPtr]::Zero)) }
      "list" { foreach ($t in Tops) { Say ("TOP '" + [G]::Text($t) + "' " + [G]::Cls($t)); foreach ($c in [G]::Kids($t)) { if (-not [G]::IsWindowVisible($c)) { continue }; $cls = [G]::Cls($c) -replace "WindowsForms10\.", "" -replace "\.app\.0\..*", ""; $txt = ([G]::Text($c) -replace "\s+", " "); if ($txt -or $cls -notmatch "^Window") { $line = "  $cls '$txt'"; if ($cls -like "*COMBOBOX*") { $line += " [" + (([G]::Items($c) | Select-Object -First 12) -join " | ") + "]" }; Say $line } } } }
      "btn" { $w = Win $a[0] 5; $b = [G]::Kids($w) | Where-Object { [G]::IsWindowVisible($_) -and ([G]::Text($_) -replace "&", "") -eq $a[1] } | Select-Object -First 1; if ($b) { [G]::Click($b); Say "btn $($a[1]) ok" } else { Say "btn $($a[1]) NOT FOUND" }; Start-Sleep -Milliseconds 500 }
      "id" { $w = Win $a[0] 5; $b = [G]::GetDlgItem($w, [int]$a[1]); if ($b -ne [IntPtr]::Zero) { [G]::Click($b); Say "id $($a[1]) ok" } else { Say "id $($a[1]) NOT FOUND" }; Start-Sleep -Milliseconds 500 }
      "file" { $w = Win $a[0] 5; [G]::DialogFileName($w, $a[1]); Start-Sleep -Milliseconds 300; Say "file -> $($a[1])" }
      "edit" { $w = Win $a[0] 5; $cs = @([G]::Kids($w) | Where-Object { [G]::IsWindowVisible($_) -and [G]::Cls($_) -like $a[1] }); $c = $cs[[int]$a[2]]; [G]::SetText($c, $a[3]); [G]::Key($c, 13); Start-Sleep -Milliseconds 300; Say ("edit " + $a[2] + " of " + $cs.Count + " -> '" + [G]::Text($c) + "'") }
      "type" { $w = Win $a[0] 5; $cs = @([G]::Kids($w) | Where-Object { [G]::IsWindowVisible($_) -and [G]::Cls($_) -like $a[1] }); $c = $cs[[int]$a[2]]; [G]::Type($c, $a[3]); Start-Sleep -Milliseconds 600; Say ("type " + $a[2] + " of " + $cs.Count + " -> '" + [G]::Text($c) + "'") }
      "click" { $w = Win $a[0] 5; Say ("click -> " + [G]::ClickAt($w, [int]$a[1], [int]$a[2], $false)); Start-Sleep -Milliseconds 500 }
      "dblclick" { $w = Win $a[0] 5; Say ("dblclick -> " + [G]::ClickAt($w, [int]$a[1], [int]$a[2], $true)); Start-Sleep -Milliseconds 500 }
      "under" { $w = Win $a[0] 5; Say ("under " + $a[1] + "," + $a[2] + ":`n" + [G]::Under($w, [int]$a[1], [int]$a[2])) }
      "slowclick" { $w = Win $a[0] 5; Say ("slowclick -> " + [G]::SlowClick($w, [int]$a[1], [int]$a[2])); Start-Sleep -Milliseconds 600 }
      "realclick" { $w = Win $a[0] 5; Say ("realclick -> " + [G]::RealClick($w, [int]$a[1], [int]$a[2], $false)); Start-Sleep -Milliseconds 600 }
      "rightclick" { $w = Win $a[0] 5; Say ("rightclick -> " + [G]::RealClick($w, [int]$a[1], [int]$a[2], $true)); Start-Sleep -Milliseconds 600 }
      "hover" { $w = Win $a[0] 5; Say ("hover " + $a[1] + "," + $a[2] + " -> " + [G]::Hover($w, [int]$a[1], [int]$a[2])) }
      "set" { $w = Win $a[0] 5; $cs = @([G]::Kids($w) | Where-Object { [G]::IsWindowVisible($_) -and [G]::Cls($_) -like $a[1] }); $c = $cs[[int]$a[2]]; [G]::RealClickCtl($w, $c); Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait("^a"); Start-Sleep -Milliseconds 120; [System.Windows.Forms.SendKeys]::SendWait($a[3] + "{TAB}"); Start-Sleep -Milliseconds 500; Say ("set " + $a[2] + " of " + $cs.Count + " -> '" + [G]::Text($c) + "'") }
      "combo" { $w = Win $a[0] 5; $cs = @([G]::Kids($w) | Where-Object { [G]::IsWindowVisible($_) -and [G]::Cls($_) -like "*COMBOBOX*" }); $c = $cs[[int]$a[1]]; [G]::Select($c, [int]$a[2]); Start-Sleep -Milliseconds 700; Say ("combo " + $a[1] + " of " + $cs.Count + " -> '" + [G]::Text($c) + "'") }
      "grid" { $w = Win $a[0] 5; foreach ($gy in $a[2].Split(",")) { foreach ($gx in $a[1].Split(",")) { Say ("P " + [G]::Hover($w, [int]$gx, [int]$gy)) } } }
      "sleep" { Start-Sleep -Milliseconds ([int]$rest) }
    }
  } catch { Say ("ERROR in '" + $op + "': " + $_.Exception.Message) }
}
Say "done"
