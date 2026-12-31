using System;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Controls;
using System.Web.Script.Serialization;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;


class PetOptions {
    public int Size=100, Alpha=100, Seconds=8;
    public bool Follow=true, Pin=false;
    public string Name="团子";
    public double DesktopX=24,DesktopY=22,HostX=24,HostY=22;
}
partial class RouterPet {
    [StructLayout(LayoutKind.Sequential)] struct Box {public int Left,Top,Right,Bottom;}
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h,out Box r);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
    [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h,int flag);
    [StructLayout(LayoutKind.Sequential)] struct MonitorInfo{public int Size;public Box Screen,Work;public int Flags;}
    [DllImport("user32.dll",EntryPoint="GetMonitorInfoW")]static extern bool GetMonitorInfo(IntPtr handle,ref MonitorInfo mi);
    PetOptions prefs=new PetOptions();
    bool pinned {get{return prefs.Pin;}set{prefs.Pin=value;SaveOptions();}}
    static bool verifying;
    static bool serviceMode;
    bool editorWasPresent;
    IntPtr host;


    Rect area=SystemParameters.WorkArea;
    TextBlock layerNote;
    static int Clamp(int n,int lo,int hi){return Math.Min(hi,Math.Max(lo,n));}
    void LoadOptions(){

        if(!verifying)try{
            string current=FileName("settings.json");
            bool migrate=!File.Exists(current);
            string path=current;
            if(migrate)foreach(string legacy in new[]{"pet-0761","pet-0760","pet-07544","pet-07543","pet-07542","pet-07541","pet-07540","pet-07539","pet-07538","pet-07537","pet-07536","pet-07535","pet-07534","pet-07533","pet-07532","pet-07531","pet-07530","pet-07529","pet-07528","pet-07527","pet-07526","pet-07525","pet-07524","pet-07523","pet-07522","pet-07521","pet-07520","pet-07519"}){
                path=System.IO.Path.Combine(System.IO.Path.GetDirectoryName(folder),legacy,"settings.json");
                if(File.Exists(path))break;
            }
            prefs=new JavaScriptSerializer().Deserialize<PetOptions>(File.ReadAllText(path))??new PetOptions();
            if(migrate){SaveOptions();}
        }catch{}
        ResetAnchor();
        prefs.Size=Clamp(prefs.Size,70,160);prefs.Alpha=Clamp(prefs.Alpha,40,100);prefs.Seconds=Clamp(prefs.Seconds,1,30);
        if(String.IsNullOrWhiteSpace(prefs.Name))prefs.Name="团子";
    }
    void SaveOptions(){
        if(!verifying)try{File.WriteAllText(FileName("settings.json"),new JavaScriptSerializer().Serialize(prefs));}catch{}
    }
    void ResizeScene(){
        double factor=Math.Min(prefs.Size*.01,Math.Min(area.Width/320,area.Height/355));
        factor=Math.Max(.1,factor);
        Width=320*factor;Height=355*factor;shift44=0;
        // One Viewbox for pet, text, cloud and progress, with the feet as anchor.
        Opacity=prefs.Alpha*.01;
        bool attached=host!=IntPtr.Zero;
        Position(area.Right-Width-(attached?prefs.HostX:prefs.DesktopX),area.Bottom-Height-(attached?prefs.HostY:prefs.DesktopY));
    }
    void SaveLocation(){
        if(count860>1)return;
        if(host!=IntPtr.Zero){prefs.HostX=area.Right-Left-Width;prefs.HostY=area.Bottom-Top-Height;}
        else{prefs.DesktopX=area.Right-Left-Width;prefs.DesktopY=area.Bottom-Top-Height;}
        SaveOptions();
    }
    static bool Candidate(string process,string title){
        string n=process.ToLowerInvariant().Replace("-","").Replace("_","").Replace(" ","");
        string t=title.ToLowerInvariant().Replace(" ","").Replace("-","");
        return n=="lcedapro"||n=="jlcedapro"||n=="easyedapro"||n=="嘉立创eda专业版"||
          ((n=="lceda"||n=="jlceda"||n=="easyeda"||n=="electron")&&
          (t.Contains("lcedapro")||t.Contains("easyedapro")||t.Contains("嘉立创eda专业版")));
    }
    delegate bool EnumProc(IntPtr h,IntPtr arg);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc fn,IntPtr arg);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h,System.Text.StringBuilder text,int count);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h,uint type);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int cx,int cy,uint flags);
    static bool ValidHost(IntPtr h){
        if(h==IntPtr.Zero||!IsWindowVisible(h))return false;
        try{
            uint pid;GetWindowThreadProcessId(h,out pid);
            using(var p=Process.GetProcessById((int)pid)){
                string n=p.ProcessName.ToLowerInvariant();
                if(!n.Contains("eda")&&n!="electron")return false;
                var t=new System.Text.StringBuilder(400);GetWindowText(h,t,400);
                return Candidate(n,t.ToString());
            }
        }catch{return false;}
    }
    static IntPtr FindHost(){
        var active=GetAncestor(GetForegroundWindow(),3);
        if(ValidHost(active)&&!IsIconic(active))return active;
        IntPtr found=IntPtr.Zero;long best=0;
        EnumWindows(delegate(IntPtr h,IntPtr arg){
            Box b;if(!IsWindowVisible(h)||!GetWindowRect(h,out b))return true;
            long w=b.Right-b.Left,t=b.Bottom-b.Top;
            long score=IsIconic(h)?1:(w>=300&&t>=200?w*t:0);
            if(score>best&&ValidHost(h)){found=h;best=score;}
            return true;
        },IntPtr.Zero);
        return found;
    }
    void ResetAnchor(){
        prefs.HostX=12;prefs.HostY=12;prefs.DesktopX=12;prefs.DesktopY=12;
    }
    void RevealPet(){
        autoVisible44=true;
        if(!String.IsNullOrEmpty(editorKey44)&&!first44.Seen.Contains(editorKey44)){
            first44.Remember(editorKey44);SaveEntry44();
        }
        try{File.Delete(FileName("off"));}catch{}
        ResetAnchor();SyncLayer(true);
    }
    static void SvcLog(string msg){
        try{File.AppendAllText(FileName("service.log"),DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss.fff ")+msg+"\r\n");}catch{}
    }
    static long nextHubTry;
    static bool HubListening(){
        int port=43256;
        try{
            string file=System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"eda-ai-router","local","0.88.1","hub.port");
            int p;if(File.Exists(file)&&int.TryParse(File.ReadAllText(file).Trim(),out p)&&p>=43255&&p<=43287)port=p;
        }catch{}
        try{
            using(var client=new System.Net.Sockets.TcpClient()){
                var task=client.ConnectAsync("127.0.0.1",port);
                return task.Wait(220)&&client.Connected;
            }
        }catch{return false;}
    }
    static void EnsureHub(){
        if(verifying)return;
        long now=Environment.TickCount;
        if(unchecked(now-nextHubTry)<0)return;
        nextHubTry=now+6000;
        try{
            if(HubListening())return;
            string root=System.IO.Path.GetFullPath(System.IO.Path.Combine(AppDomain.CurrentDomain.BaseDirectory,".."));
            string node=System.IO.Path.Combine(root,"runtime","node.exe");
            string script=System.IO.Path.Combine(root,"start-mcp.mjs");
            if(!File.Exists(node)||!File.Exists(script))return;
            var psi=new ProcessStartInfo(node,"\""+script+"\" --pet-hub");
            psi.UseShellExecute=false;psi.CreateNoWindow=true;psi.WorkingDirectory=root;
            try{psi.EnvironmentVariables.Remove("NODE_OPTIONS");psi.EnvironmentVariables.Remove("ELECTRON_RUN_AS_NODE");}catch{}
            using(var child=Process.Start(psi)){}
        }catch{}
    }
    IntPtr lifetimeWindow,positionedWindow;
    uint lifetimePid;
    long missingSince=-1;
    bool hasSeenEditor;
    static bool ShouldQuit(bool seen,long gone,long leaseAge){
        return leaseAge>12000||gone>=(seen?850:14000);
    }
    long generation40, lastSeen40, floor40;
    uint sessionPid40;
    static long Started40(uint pid){
        try{using(var p=Process.GetProcessById((int)pid))return p.StartTime.ToUniversalTime().Ticks/10000-62135596800000L;}
        catch{return 0;}
    }
    static bool Ended40(long missing,bool replacement,long started,long seen){
        return missing>=1500||(replacement&&seen>0&&started>seen);
    }
    bool Current40(string file){
        return File.GetLastWriteTimeUtc(file).Ticks/10000-62135596800000L>=floor40;
    }
    void Reset40(long stamp){
        generation40++;floor40=stamp;sessionPid40=0;lastSeen40=0;
        latest=null;raw="";linkState38="";old=false;noticeUntil=until=0;
        noticeTitle=noticeText="";workStage=0;inFlight=false;lastAction=clock.ElapsedMilliseconds;
        leaseCheck=lastAction-1000;previous=-1;motion=new Motion();SelectAction(-1);
        down=dragging=false;positionedWindow=IntPtr.Zero;
        if(IsMouseCaptured)ReleaseMouseCapture();
        if(results!=null){results.Hide();report.Text="";}
        if(settingsWindow!=null)settingsWindow.Hide();
        title.Text="等待 EDA 连接";number.Text="待机";detail.Text="等待新任务";
        foreach(var part in bars)part.Width=0;
        card.Visibility=pinned?Visibility.Visible:Visibility.Hidden;
        if(verifying)return;
        try{File.WriteAllText(FileName("epoch40"),stamp.ToString());}catch{}
        SvcLog("editor-session-ended");
    }
    void Observe40(bool missing,long now){
        if(missing){
            if(missingSince<0)missingSince=now;
            if(sessionPid40!=0&&Ended40(now-missingSince,false,0,lastSeen40))Reset40(TimeNow());
            return;
        }
        long started=0;
        if(sessionPid40!=lifetimePid){
            started=Started40(lifetimePid);editorStarted44=started;
            if(Ended40(0,sessionPid40!=0,started,lastSeen40))Reset40(started);
            if(sessionPid40==0){
                floor40=Math.Max(floor40,started);
                if(!verifying)try{File.WriteAllText(FileName("epoch40"),floor40.ToString());}catch{}
                lastAction=now;
            }
            sessionPid40=lifetimePid;
        }
        missingSince=-1;lastSeen40=TimeNow();
    }

    bool TrackEditor(){
        long now=clock.ElapsedMilliseconds;
        var front=GetAncestor(GetForegroundWindow(),3);
        if(front!=lifetimeWindow&&ValidHost(front)&&!IsIconic(front)){
            lifetimeWindow=front;GetWindowThreadProcessId(front,out lifetimePid);
        }
        uint id=0;
        if(lifetimeWindow!=IntPtr.Zero)GetWindowThreadProcessId(lifetimeWindow,out id);
        if(lifetimeWindow==IntPtr.Zero||!IsWindow(lifetimeWindow)||!IsWindowVisible(lifetimeWindow)||id!=lifetimePid){
            lifetimeWindow=FindHost();
            if(lifetimeWindow!=IntPtr.Zero)GetWindowThreadProcessId(lifetimeWindow,out lifetimePid);
        }
        bool missing=lifetimeWindow==IntPtr.Zero;
        Observe40(missing,now);
        CheckLaunch44(missing,now);
        if(serviceMode){
            if(missing){
                if(editorWasPresent)SvcLog("eda-lost");
                editorWasPresent=false;
                if(entering44&&desktop44)return false;
                if(IsVisible)Hide();
                if(settingsWindow!=null)settingsWindow.Hide();
                if(results!=null)results.Hide();
                return false;
            }
            if(!editorWasPresent){
                editorWasPresent=true;
                SvcLog("eda-found hwnd="+lifetimeWindow+" pid="+lifetimePid);
                ResetAnchor();
            }
            return true;
        }
        if(!missing){hasSeenEditor=true;missingSince=-1;}
        else if(missingSince<0)missingSince=now;
        long age=(long)(DateTime.UtcNow-File.GetLastWriteTimeUtc(FileName("attached"))).TotalMilliseconds;
        if(missing||age>12000){
            if(IsVisible)Hide();
            if(settingsWindow!=null)settingsWindow.Hide();
            if(results!=null)results.Hide();
            if(ShouldQuit(hasSeenEditor,missing?now-missingSince:0,age)){
                if(missing&&sessionPid40!=0)Reset40(TimeNow());
                if(missing&&age<=12000)try{File.WriteAllText(FileName("off"),"editor-closed");}catch{}
                Close();
            }
            return false;
        }
        return true;
    }
    void TestPlacement(){
        var original=area;var originalHost=host;host=new IntPtr(1);
        area=new Rect(1960,160,1090,680);
        foreach(var n in new[]{70,100,160}){
           prefs.Size=n;ResizeScene();
           if(!area.Contains(new Rect(Left,Top,Width,Height)))throw new Exception("host bounds");
           prefs.HostX=1800;prefs.HostY=1300;ResizeScene();
           if(!area.Contains(new Rect(Left,Top,Width,Height)))throw new Exception("old bounds");
        }
        host=originalHost;area=original;prefs.Size=100;ResizeScene();
    }
    Rect lastBounds860;
    int lastSize860;
    void SyncLayer(bool force=false){
        if(verifying||dragging)return;
        if(!autoVisible44){EndEntry44();if(IsVisible)Hide();return;}
        if(lifetimeWindow!=positionedWindow){force=true;ResetAnchor();}
        IntPtr prior=host,next=prefs.Follow?lifetimeWindow:IntPtr.Zero;
        bool attached=next!=IntPtr.Zero;
        if(next!=host||force){
            try{
                var helper=new WindowInteropHelper(this);
                helper.Owner=next;host=next;

            }catch{host=IntPtr.Zero;attached=false;}
            Topmost=!attached;
            if(settingsWindow!=null)settingsWindow.Topmost=Topmost;
            if(layerNote!=null)layerNote.Text=attached?"随 EDA 窗口移动和最小化":prefs.Follow?"正在等候 EDA 窗口":"切换到其他应用时仍然可见";
        }
        if(prefs.Follow&&!attached){if(IsVisible)Hide();return;}
        Rect bounds=SystemParameters.WorkArea;
        if(lifetimeWindow!=IntPtr.Zero){
            IntPtr anchor=lifetimeWindow;
            Box b;
            if(IsIconic(anchor)){
                first44.ForgetCandidate();
                EndEntry44();if(IsVisible)Hide();
                return;
            }
            if(!GetWindowRect(anchor,out b)){if(IsVisible)Hide();return;}
            var info=new MonitorInfo{Size=Marshal.SizeOf(typeof(MonitorInfo))};
            if(GetMonitorInfo(MonitorFromWindow(anchor,2),ref info)){
                b.Left=Math.Max(b.Left,info.Work.Left);b.Top=Math.Max(b.Top,info.Work.Top);
                b.Right=Math.Min(b.Right,info.Work.Right);b.Bottom=Math.Min(b.Bottom,info.Work.Bottom);
            }
            if(b.Right-b.Left<80||b.Bottom-b.Top<80){if(IsVisible)Hide();return;}
            var source=PresentationSource.FromVisual(this);
            Matrix m=source==null?Matrix.Identity:source.CompositionTarget.TransformFromDevice;
            bounds=new Rect(m.Transform(new Point(b.Left,b.Top)),m.Transform(new Point(b.Right,b.Bottom)));
        }
        if(lifetimeWindow!=IntPtr.Zero&&!ReadyEntry44(lifetimeWindow,bounds)){
            if(IsVisible&&!desktop44)Hide();
            return;
        }
        positionedWindow=lifetimeWindow;
        if(!attached){
            Rect initial=bounds;
            bounds=SystemParameters.WorkArea;
            if(force||next!=prior){
                area=bounds;ResizeScene();
                Left=Math.Max(initial.Left,initial.Right-Width-12);Top=Math.Max(initial.Top,initial.Bottom-Height-12);
            }
        }else if(force||bounds!=area||next!=prior){area=bounds;ResizeScene();}
        if(attached&&WindowState==WindowState.Minimized)WindowState=WindowState.Normal;
        if(force||bounds!=lastBounds860||lastSize860!=prefs.Size){Grid860();lastBounds860=bounds;lastSize860=prefs.Size;}
        if(!IsVisible){Opacity=prefs.Alpha*.01;Show();}
    }
    class AutoPref {public bool enabled=true;public long at=0;}
    CheckBox autoStart;
    void RefreshAuto(){
        if(verifying||autoStart==null)return;
        try{
            string file=FileName("eda-auto.json");
            autoStart.IsChecked=!File.Exists(file)||new JavaScriptSerializer().Deserialize<AutoPref>(File.ReadAllText(file)).enabled;
        }catch{}
    }
    StackPanel Row(StackPanel main,string caption){
        var line=new StackPanel{Orientation=Orientation.Horizontal,Margin=new Thickness(0,4,0,4)};
        var label=Label(13,muted,false);label.Width=86;label.Text=caption;line.Children.Add(label);main.Children.Add(line);
        return line;
    }
    void Range(StackPanel main,string text,int val,int lo,int hi,string unit,Action<int> changed){
        var row=Row(main,text);var current=Label(13,violet,true);
        var slider=new Slider{Minimum=lo,Maximum=hi,Value=val,TickFrequency=1,IsSnapToTickEnabled=true,Width=244,VerticalAlignment=VerticalAlignment.Center};
        current.Margin=new Thickness(18,0,0,0);current.Text=val+unit;
        slider.ValueChanged+=delegate{int n=(int)slider.Value;current.Text=n+unit;changed(n);ResizeScene();ShowProgress();SaveOptions();};
        row.Children.Add(slider);row.Children.Add(current);
    }
    void AddPetControls(StackPanel head){
        var label=Label(18,ink,true);label.Text="桌宠设置";label.Margin=new Thickness(0,0,0,8);head.Children.Add(label);
        var name=new TextBox{Text=prefs.Name,MaxLength=12,Padding=Pad(6,2),Width=150};
        Row(head,"昵称").Children.Add(name);
        name.TextChanged+=delegate{prefs.Name=name.Text.Trim().Length==0?"团子":name.Text.Trim();if(latest!=null)Paint(latest,old);SaveOptions();};
        Range(head,"体型大小",prefs.Size,70,160,"%",n=>prefs.Size=n);
        Range(head,"透明度",prefs.Alpha,40,100,"%",n=>prefs.Alpha=n);
        Range(head,"气泡停留",prefs.Seconds,1,30," 秒",n=>prefs.Seconds=n);
        var mode=new ComboBox{Width=216,FontSize=13,Padding=Pad(6,4)};
        mode.Items.Add("独立置顶");mode.Items.Add("跟随嘉立创 EDA 专业版");mode.SelectedIndex=prefs.Follow?1:0;
        Row(head,"显示图层").Children.Add(mode);
        layerNote=Label(12,muted,false);layerNote.Margin=new Thickness(86,0,0,8);
        layerNote.Text=prefs.Follow?(verifying||host!=IntPtr.Zero?"随 EDA 窗口移动和最小化":"正在等候 EDA 窗口"):"切换到其他应用时仍然可见";
        head.Children.Add(layerNote);
        mode.SelectionChanged+=delegate{prefs.Follow=mode.SelectedIndex==1;SyncLayer(true);SaveOptions();};
        autoStart=new CheckBox{Content="打开嘉立创 EDA 时自动显示桌宠",IsChecked=true,Foreground=ink,FontSize=13,Margin=new Thickness(0,3,0,6)};
        RefreshAuto();
        autoStart.Click+=delegate{
            try{
                string file=FileName("eda-auto.json"),tmp=file+".new";
                File.WriteAllText(tmp,new JavaScriptSerializer().Serialize(new AutoPref{enabled=autoStart.IsChecked==true,at=TimeNow()}));
                if(File.Exists(file))File.Replace(tmp,file,null);else File.Move(tmp,file);
            }catch{RefreshAuto();layerNote.Text="自动显示设置保存失败，请重试";}
        };
        head.Children.Add(autoStart);
        var hint=Label(12,muted,false);hint.Text="仅在 EDA 窗口就绪后显示。关闭后可从 EDA 菜单打开。";
        hint.Margin=new Thickness(0,0,0,10);head.Children.Add(hint);
        head.Children.Add(new Border{Height=1,Background=light,Margin=new Thickness(0,0,0,12)});
    }
}

