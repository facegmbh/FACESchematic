$Viewer = "$env:USERPROFILE\gll\app\Program Files\AFMG\EASE GLLViewer\EASE GLLViewer.exe"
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

  static IAccessible FromHwnd(IntPtr h){ Guid g=new Guid("618736E0-3C3D-11CF-810C-00AA00389B71"); object o=null; try{ AccessibleObjectFromWindow(h,0xFFFFFFFC,ref g,out o); }catch{} return o as IAccessible; }
  static List<IAccessible> AccKids(IAccessible a){ var l=new List<IAccessible>(); int n=0; try{ n=a.accChildCount; }catch{} if(n<=0) return l; object[] k=new object[n]; int got; AccessibleChildren(a,0,n,k,out got); for(int i=0;i<got;i++){ var c=k[i] as IAccessible; if(c!=null) l.Add(c);} return l; }
  static string AccName(IAccessible a){ try{ return a.get_accName(0) ?? ""; }catch{ return ""; } }
  static IAccessible Find(IAccessible a,string name,int depth){ if(a==null||depth>6) return null; foreach(var c in AccKids(a)){ if(AccName(c).Replace("&","").Trim()==name) return c; } foreach(var c in AccKids(a)){ var r=Find(c,name,depth+1); if(r!=null) return r; } return null; }
  public static volatile string LastMenu = "";
  // A menu item that opens a modal dialog does not return from accDoDefaultAction until the
  // dialog is closed. So the click runs on a thread of its own and the caller watches for
  // what the click was meant to bring up.
  public static void Menu(IntPtr main, string path){
    LastMenu = "pending";
    var t = new Thread(() => {
      try {
        IAccessible cur=null; foreach(var h in Kids(main)){ if(Text(h)=="menuStrip1") cur=FromHwnd(h); }
        if(cur==null){ LastMenu="no menu strip"; return; }
        foreach(var part in path.Split('>')){ var next=Find(cur,part,0); if(next==null){ LastMenu="not found: "+part; return; } cur=next; }
        LastMenu="clicked"; cur.accDoDefaultAction(0); LastMenu="returned";
      } catch(Exception e){ LastMenu="error: "+e.Message; }
    });
    t.SetApartmentState(ApartmentState.STA); t.IsBackground=true; t.Start();
  }
}
"@

$Bands = 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000

function Wait-For([scriptblock]$cond, [int]$seconds, [string]$what) {
  $until = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $until) { $r = & $cond; if ($r) { return $r }; Start-Sleep -Milliseconds 200 }
  throw "timeout after ${seconds}s waiting for $what"
}
function Top-Windows { [G]::Tops([uint32]$script:Proc.Id) }
function Find-Window([string]$like) { Top-Windows | Where-Object { [G]::Text($_) -like $like } | Select-Object -First 1 }
function Main-Window { Find-Window "View GLL*" }
function Controls([IntPtr]$w, [string]$class) { [G]::Kids($w) | Where-Object { [G]::Cls($_) -like "*$class*" } }
# A combo box is known by what it offers, not by where it sits: the views move them about.
function Combo-With([IntPtr]$w, [string]$item) {
  Controls $w "COMBOBOX" | Where-Object { [G]::IsWindowVisible($_) -and ([G]::Items($_) -contains $item) } | Select-Object -First 1
}
function Select-Item([IntPtr]$combo, [string]$item) {
  $i = [G]::Items($combo).IndexOf($item)
  if ($i -lt 0) { throw "combo has no item '$item'" }
  [G]::Select($combo, $i)
  Start-Sleep -Milliseconds 250
}
function Menu([string]$path) { [G]::Menu((Main-Window), $path) }

# Close whatever the viewer has open besides its main window: left-over dialogs are what
# puts a remote-controlled run out of step.
function Clear-Dialogs {
  for ($n = 0; $n -lt 6; $n++) {
    $extra = @(Top-Windows | Where-Object { [G]::Text($_) -notlike "View GLL*" })
    if ($extra.Count -eq 0) { return }
    foreach ($w in $extra) {
      $no = [G]::GetDlgItem($w, 7); $cancel = [G]::GetDlgItem($w, 2)
      if ($no -ne [IntPtr]::Zero) { [G]::Click($no) } elseif ($cancel -ne [IntPtr]::Zero) { [G]::Click($cancel) } else { [G]::Close($w) }
    }
    Start-Sleep -Milliseconds 500
  }
}

# One table: File > Send Table To > File, save under the name the dialog proposes (next to
# the GLL, in the work folder), check the header, move it to its place.
function Export-Table([string]$workTxt, [string]$target, [scriptblock]$headerOk, [string]$what) {
  for ($try = 1; $try -le 3; $try++) {
    Clear-Dialogs
    Remove-Item $workTxt -ErrorAction SilentlyContinue
    Menu "File>Send Table To>File"
    $dlg = Wait-For { Find-Window "Export Graph Data" } 25 "the save dialog ($what)"
    Start-Sleep -Milliseconds 300
    [G]::Click([G]::GetDlgItem($dlg, 1))
    try {
      Wait-For { (Test-Path $workTxt) -and -not (Find-Window "Export Graph Data") } 20 "the table file ($what)" | Out-Null
    } catch {
      Log "  $what try ${try}: $($_.Exception.Message)"
      continue
    }
    Start-Sleep -Milliseconds 150
    $head = (Get-Content $workTxt -TotalCount 8 -Encoding UTF8) -join "`n"
    if (& $headerOk $head) { Move-Item -Force $workTxt $target; return }
    Log "  $what try ${try}: header does not match: $(($head -replace '\s+', ' ').Trim())"
  }
  throw "$what could not be exported"
}


function Calc-Balloon {
  Menu "Calculate>Balloon"
  $calc = Wait-For { Find-Window "Calculation Parameters" } 30 "the calculation dialog"
  Start-Sleep -Milliseconds 300
  $res = Controls $calc "COMBOBOX" | Where-Object { ([G]::Items($_) | Where-Object { $_ -like "Intermediate*" }) } | Select-Object -First 1
  Select-Item $res ([G]::Items($res) | Where-Object { $_ -like "Intermediate*" } | Select-Object -First 1)
  Select-Item (Combo-With $calc "10") "10"
  $buttons = Controls $calc "BUTTON"
  $air = $buttons | Where-Object { [G]::Text($_) -eq "Enable Air Attenuation" } | Select-Object -First 1
  if ($air -and [G]::Checked($air)) { [G]::Click($air); Start-Sleep -Milliseconds 200 }
  $aes = $buttons | Where-Object { [G]::Text($_) -eq "AES2 Broadband (Pink Noise)" } | Select-Object -First 1
  if ($aes) { [G]::Click($aes); Start-Sleep -Milliseconds 200 }
  [G]::Click(($buttons | Where-Object { [G]::Text($_) -eq "&OK" } | Select-Object -First 1))
  Wait-For { -not (Find-Window "Calculation Parameters") } 600 "the balloon calculation" | Out-Null
}
