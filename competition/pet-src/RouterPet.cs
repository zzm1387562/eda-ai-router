using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;

// 60 fps source. Each action has an entrance, a continuous work cycle and a return.
class Motion {
    public static readonly string[] Names={"idle","read","draw","office","inspect","grab","phone","sleep"};
    public static readonly int[] Length={192,324,336,336,456,60,312,312};
    static readonly int[] Start={0,97,92,96,190,0,90,66}, End={192,223,233,272,346,60,240,240}, Early={0,80,70,69,124,0,90,66};
    public int Clip, Target, Dir=1;
    public double Frame;
    public bool Exit;
    public int Index { get { return (int)Frame; } }
    public static double Ease(double t){ t=Math.Max(0,Math.Min(1,t));return t*t*(3-2*t); }
    public void Enter(int n){ Clip=n; Frame=0; Exit=false; Dir=1; }
    public void Choose(int n) {
        Target=n;
        if(Clip==5)return;
        if(Clip==0){if(n!=0)Enter(n);return;}
        if(n==Clip) {
            if(Exit && (Frame<=End[Clip]||Frame>=Length[Clip])){Exit=false;Dir=1;}
        } else if(!Exit) {
            Exit=true; Dir=(Frame<Early[Clip]||Frame>=Length[Clip])?-1:1;
        }
    }
    public Motion After(double dt){ Motion next=(Motion)MemberwiseClone(); next.Advance(dt); return next; }
    void Advance(double step){
        int c=Clip,len=Length[c];
        if(c==0){Frame=(Frame+step)%len;return;}
        if(c==5){
            if(!Exit)Frame=Math.Min(59,Frame+step);
            else {Frame-=step*1.5*(1.05+1.05*Ease(Frame/15));if(Frame<=0)Enter(Target);}
            return;
        }
        if(c==6||c==7){
            if(!Exit){Frame+=step;if(Frame>=240)Frame+=Start[c]-240;}
            else {
                // Take the shorter path back to neutral. Slow down at the arms and eyes.
                if(Frame>=Start[c]&&Frame<240&&Dir>0&&Frame<(Start[c]+240)*.5)Dir=-1;
                double left=Dir<0?Frame:len-Frame;
                Frame+=step*Dir*(1.45+1.85*Ease((left-24)/68));
                if(Frame<0||Frame>=len)Enter(Target);
            }
            return;
        }
        if(Exit){
            if(Frame>=len){
                Frame-=step*1.65;
                if(Frame<len){Dir=1;Frame=End[c]-1;}
                return;
            }
            double dist=Dir<0?Frame:len-Frame;
            Frame+=step*Dir*(1+(c==2||c==3?.92:1.25)*Ease(dist/110));
            if(Frame<0||Frame>=len)Enter(Target);
            return;
        }
        if(c==4){
            Frame+=step*Dir*(Dir<0?.88:1);
            if(Dir>0&&Frame>=346){Dir=-1;Frame=692-Frame;}
            else if(Dir<0&&Frame<=190){Dir=1;Frame=380-Frame;}
            return;
        }
        if(c==3){Frame+=step;if(Frame>=272)Frame-=176;return;}
        double pace=c!=1||Frame<97?1:Frame>=len?.74:.54+.4*Ease((Frame-125)/30);
        double old=Frame;Frame+=step*pace;
        if(old<End[c]&&Frame>=End[c])Frame+=len-End[c];
        if(Frame>=len+24)Frame+=Start[c]-len-24;
    }
}
class Sheets {
    readonly Dictionary<int,BitmapSource> images=new Dictionary<int,BitmapSource>();
    readonly LinkedList<int> recent=new LinkedList<int>();
    readonly HashSet<int> pending=new HashSet<int>();
    public volatile bool Broken;
    public static BitmapSource Load(int clip,int sheet){
        var file=System.IO.Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"frames",(clip==8?"jump":Motion.Names[clip])+"-"+sheet.ToString("00")+".png");
        using(var stream=File.OpenRead(file)){
            var frame=BitmapFrame.Create(stream,BitmapCreateOptions.IgnoreColorProfile,BitmapCacheOption.OnLoad);
            var bitmap=new FormatConvertedBitmap(frame,PixelFormats.Pbgra32,null,0);
            // Materialise the pixels on a worker so the UI never decodes a sheet.
            var copy=new WriteableBitmap(bitmap);copy.Freeze();return copy;
        }
    }
    public BitmapSource Get(int c,int i){
        int key=c*100+i/12;
        lock(images){
            BitmapSource hit;
            if(images.TryGetValue(key,out hit)){recent.Remove(key);recent.AddFirst(key);return hit;}
            if(!Broken&&pending.Add(key))ThreadPool.QueueUserWorkItem(delegate{
                try {
                    BitmapSource sheet=Load(c,i/12);
                    lock(images){
                        pending.Remove(key);images[key]=sheet;recent.AddFirst(key);
                        while(recent.Count>22){images.Remove(recent.Last.Value);recent.RemoveLast();}
                    }
                }catch{Broken=true;}
            });
            return null;
        }
    }
}
class Status {
    public string token {get;set;}
    public int stage {get;set;}
    public string detail {get;set;}
    public string phase {get;set;}
    public long at {get;set;}
    public int pid {get;set;}
}
partial class RouterPet : Window {
    static readonly string folder=System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"eda-ai-router","pet-0762");
    static string FileName(string f){return System.IO.Path.Combine(folder,f);}
    static readonly string[] stages={"准备设计","查元器件","画原理图","画 PCB","检查 PCB"};
    static readonly Brush ink=ColorOf("#242944"), muted=ColorOf("#59617A"), violet=ColorOf("#6550D6"), green=ColorOf("#098571"), light=ColorOf("#E6E7F2"), amber=ColorOf("#B45919");
    static Brush ColorOf(string h){return (Brush)new BrushConverter().ConvertFromString(h);}
    static Thickness Pad(double x,double y){return new Thickness(x,y,x,y);}
    static TextBlock Label(double size,Brush color,bool bold){
        return new TextBlock{FontSize=size,Foreground=color,FontWeight=bold?FontWeights.SemiBold:FontWeights.Normal,VerticalAlignment=VerticalAlignment.Center};
    }
    readonly Canvas root=new Canvas(), viewport=new Canvas{Width=208,Height=208,ClipToBounds=true};
    readonly Image sprite=new Image{Width=832,Height=624,Stretch=Stretch.Fill};
    readonly Canvas card=new Canvas{Width=228,Height=158};
    readonly TextBlock title=Label(17,ink,true),number=Label(13,ColorOf("#0679C2"),true),detail=Label(13,muted,false);
    static void CenterText(Canvas panel,TextBlock text,int width,int y,int h){
        text.TextAlignment=TextAlignment.Center;
        var fit=new Viewbox{Stretch=Stretch.Uniform,StretchDirection=StretchDirection.DownOnly,Width=width,Height=h,Child=text};
        Add(panel,fit,(228-width)/2,y);
    }
    readonly Border[] bars=new Border[4];
    static readonly Sheets cache=new Sheets();
    Motion motion=new Motion();
    readonly Stopwatch clock=Stopwatch.StartNew();
    long tick,until,heartbeat=-3000;
    int previous=-1;
    bool down,dragging;
    Point pointer;
    double startLeft,startTop;
    Status latest;
    string raw="";
    static void Add(Canvas canvas,UIElement item,int x,int y){
        Canvas.SetLeft(item,x);Canvas.SetTop(item,y);canvas.Children.Add(item);
    }
    public RouterPet(){
        Title="AI 布线助手 · 桌宠";WindowStyle=WindowStyle.None;ResizeMode=ResizeMode.NoResize;
        AllowsTransparency=true;Background=Brushes.Transparent;Topmost=true;ShowActivated=false;ShowInTaskbar=false;
        FontFamily=new FontFamily("Microsoft YaHei UI");Content=new Viewbox{Child=root,Stretch=Stretch.Uniform};
        root.Width=320;root.Height=355;root.HorizontalAlignment=HorizontalAlignment.Left;root.VerticalAlignment=VerticalAlignment.Top;
        TextOptions.SetTextFormattingMode(root,TextFormattingMode.Ideal);
        LoadOptions();LoadEntry44();ResizeScene();
        Add(root,viewport,112,147);Add(viewport,sprite,0,0);Add(root,card,0,0);
        viewport.Cursor=Cursors.Hand;
        var cloud=new Image{Width=228,Height=158,Stretch=Stretch.Fill,
            Source=new BitmapImage(new Uri(System.IO.Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"bubble.png"))),
            RenderTransformOrigin=new Point(.5,.5), RenderTransform=new ScaleTransform(-1,1)};
        Add(card,cloud,0,0);
        CenterText(card,number,72,27,20);CenterText(card,title,150,51,25);CenterText(card,detail,178,79,21);
        for(int i=0;i<4;i++){
            var track=new Border{Width=29,Height=5,CornerRadius=new CornerRadius(3),Background=light};
            bars[i]=new Border{Height=5,CornerRadius=new CornerRadius(3),HorizontalAlignment=HorizontalAlignment.Left};
            track.Child=bars[i];Add(card,track,50+i*33,108);
        }
        Badge860();
        // Same top-level command on the pet sprite and its progress bubble.
        var menu=new ContextMenu{FontFamily=FontFamily,FontSize=14,MinWidth=184};
        direct=new MenuItem{Header="连接"};
        direct.Click+=delegate{Change870("reconnect",null,null);};menu.Items.Add(direct);
        var tasksItem=new MenuItem{Header="多工程查看",FontWeight=FontWeights.SemiBold,Foreground=ColorOf("#5442BE"),ToolTip="查看并行工程、切换窗口、暂停或恢复"};
        tasksItem.Click+=delegate{OpenTasks760(verificationPanel761);};menu.Items.Add(tasksItem);
        menu.Opened+=delegate{
            try{int n=Count762();
                tasksItem.Header=n==0?"多工程查看":"多工程查看  ("+n+")";
            }catch{tasksItem.Header="多工程查看";}
        };
        check=new MenuItem{Header="检查电路 · 只读"};
        check.Click+=delegate{RunCommand("check");};menu.Items.Add(check);
        resume=new MenuItem{Header="继续画图"};
        resume.Click+=delegate{RunCommand("continue");};menu.Items.Add(resume);
        menu.Items.Add(new Separator());
        menu.Items.Add(BuildActionMenu());
        Setup870(menu);

        var settings=new MenuItem{Header="设置"};
        settings.Click+=delegate{OpenSettings();};menu.Items.Add(settings);
        var pin=new MenuItem{Header="一直显示进度气泡",IsCheckable=true,IsChecked=pinned};
        pin.Click+=delegate{pinned=pin.IsChecked;ShowProgress();};menu.Items.Add(pin);
        var exit=new MenuItem{Header="隐藏桌宠（从 EDA 菜单恢复）"};
        exit.Header="隐藏全部桌宠（从 EDA 菜单恢复）";exit.Click+=delegate{var master=parent860??this;master.autoVisible44=false;master.EndEntry44();master.Silence860();try{File.WriteAllText(FileName("hidden860"),master.editorKey44);}catch{}try{File.WriteAllText(FileName("off"),"off");}catch{}if(!serviceMode)master.Close();};menu.Items.Add(exit);
        ContextMenu=menu;
        viewport.ContextMenu=menu;card.ContextMenu=menu;

        MouseLeftButtonDown+=delegate(object sender,MouseButtonEventArgs e){
            EndEntry44();down=true;pointer=PointToScreen(e.GetPosition(this));startLeft=Left;startTop=Top;CaptureMouse();
        };
        MouseMove+=delegate(object sender,MouseEventArgs e){
            if(!down)return;
            var delta=PointToScreen(e.GetPosition(this))-pointer;
            if(!dragging&&delta.Length<6)return;
            if(!dragging){dragging=true;motion.Enter(5);}
            delta=PresentationSource.FromVisual(this).CompositionTarget.TransformFromDevice.Transform(delta);
            Position(startLeft+delta.X,startTop+delta.Y);
        };
        MouseLeftButtonUp+=delegate{if(down&&!dragging){if(parent860==null)Poll();else Paint860();ShowProgress();}ReleaseMouseCapture();};
        LostMouseCapture+=delegate{down=false;if(dragging){dragging=false;motion.Exit=true;SaveLocation();}};
        Closed+=delegate{
            CompositionTarget.Rendering-=RenderFrame;
            if(parent860!=null)return;
            if(timer860!=null)timer860.Stop();
            foreach(var w in siblings860.Values)w.Close();
            try{File.Delete(FileName("alive"));}catch{}SvcLog("window-closed");
        };
    }
    Window settingsWindow;
    TextBox report;
    MenuItem direct,check,resume;
    bool working;
    static Button ActionButton(string text,Brush color){
        var button=new Button{Content=text,FontSize=14,FontWeight=FontWeights.SemiBold,Height=38,Width=125,
            Foreground=Brushes.White,Background=color,BorderThickness=new Thickness(0),Cursor=Cursors.Hand};
        var border=new FrameworkElementFactory(typeof(Border));
        border.SetValue(Border.BackgroundProperty,new TemplateBindingExtension(Button.BackgroundProperty));
        border.SetValue(Border.CornerRadiusProperty,new CornerRadius(9));
        var content=new FrameworkElementFactory(typeof(ContentPresenter));
        content.SetValue(FrameworkElement.HorizontalAlignmentProperty,HorizontalAlignment.Center);
        content.SetValue(FrameworkElement.VerticalAlignmentProperty,VerticalAlignment.Center);
        border.AppendChild(content);button.Template=new ControlTemplate(typeof(Button)){VisualTree=border};
        button.MouseEnter+=delegate{if(button.IsEnabled)button.Opacity=.83;};
        button.MouseLeave+=delegate{button.Opacity=button.IsEnabled?1:.5;};
        return button;
    }
    void OpenSettings(bool viewOnly=false){
        if(settingsWindow==null){
            settingsWindow=new Window{Title="AI 布线助手 · 设置",Owner=viewOnly?null:this,Topmost=Topmost,Width=480,Height=Math.Min(590,SystemParameters.WorkArea.Height),MinWidth=480,MinHeight=380,
               Background=ColorOf("#F7F8FD"),FontFamily=FontFamily,WindowStartupLocation=WindowStartupLocation.CenterScreen};
            settingsWindow.Closing+=delegate(object s,System.ComponentModel.CancelEventArgs e){e.Cancel=true;settingsWindow.Hide();};
            var body=new DockPanel{Margin=new Thickness(22)};
            var head=new StackPanel();DockPanel.SetDock(head,Dock.Top);body.Children.Add(head);
            AddPetControls(head);
            BoardControls(head);
            settingsWindow.Content=new ScrollViewer{Content=body,VerticalScrollBarVisibility=ScrollBarVisibility.Auto};
        }
        if(!viewOnly){
            bool refresh=!settingsWindow.IsVisible;
            if(settingsWindow.WindowState==WindowState.Minimized)settingsWindow.WindowState=WindowState.Normal;
            settingsWindow.Show();
            settingsWindow.WindowState=WindowState.Normal;
            settingsWindow.Topmost=true;
            settingsWindow.Activate();
            try{settingsWindow.Focus();}catch{}
            if(refresh){RefreshAuto();BoardRequest(false);}
        }
    }
    void Position(double x,double y){
        var r=area;
        Left=Math.Max(r.Left,Math.Min(r.Right-Width,x));Top=Math.Max(r.Top,Math.Min(r.Bottom-Height,y));
    }
    void ShowProgress(){ until=clock.ElapsedMilliseconds+1000*prefs.Seconds;card.Visibility=Visibility.Visible; }
    void Paint(Status s,bool stale){
        bool done=s.phase=="done",cancel=s.phase=="cancel",warning=s.phase=="issue"||s.phase=="error";
        bool rest=stale||done||cancel||s.phase=="idle";
        int n=s.stage;
        if(n<0||n>4)return;
        title.Text=done?"验收完成":cancel?"已取消":stale?"等待新进度":s.phase=="idle"?prefs.Name+" · 待机":stages[n];
        number.Text=n==0?(rest?"待机":"准备中"):n+" / 4";
        number.Foreground=warning?amber:done?green:ColorOf("#0679C2");
        string prefix=stale?"上次 · ":s.phase=="issue"?"待修正 · ":s.phase=="error"?"未成功 · ":s.phase=="next"?"下一步 · ":s.phase=="run"?"正在 · ":"";
        detail.Text=prefix+s.detail;
        for(int i=0;i<4;i++){
            bars[i].Width=i<n-1||done?29:i==n-1?14:0;
            bars[i].Background=done?green:warning&&i==n-1?amber:ColorOf("#0B91E0");
        }
        workStage=rest?0:n;
    }
    static long TimeNow(){return DateTime.UtcNow.Ticks/10000-62135596800000L;}
    bool old;
    long lastAction,leaseCheck=-1000,legacyCheck;
    bool inFlight;
    int workStage;
    int selectedAction=-1;
    static readonly string[] actionNames={"站立待机","看书查资料","趴桌画图","使用电脑","检查 PCB","被拎起","摸鱼刷手机","站立打瞌睡"};
    readonly MenuItem[] choices=new MenuItem[Motion.Names.Length+1];
    MenuItem BuildActionMenu(){
        var picker=new MenuItem{Header="选择动作"};
        for(int i=-1;i<Motion.Names.Length;i++){
            int choice=i;
            if(i==0)picker.Items.Add(new Separator());
            var item=new MenuItem{Header=i<0?"自动跟随":actionNames[i],IsCheckable=true,IsChecked=i<0,MinWidth=158};
            item.Click+=delegate{SelectAction(choice);UpdatePose();};
            choices[i+1]=item;picker.Items.Add(item);
        }
        return picker;
    }
    void SelectAction(int value){
        if(value>=0)EndEntry44();
        selectedAction=value;
        for(int i=0;i<choices.Length;i++)choices[i].IsChecked=i==value+1;
    }
    void FollowNewCommand(Status prior,Status next){
        if(selectedAction<0||next==null||next.phase=="idle")return;
        if(prior==null||next.token!=prior.token||String.IsNullOrEmpty(next.token)&&next.at!=prior.at)
            SelectAction(-1);
    }
    static int SelectPose(int stage,long elapsed,bool busy){
        if(busy||elapsed<30000)return stage;
        return elapsed<90000?6:7;
    }
    void UpdatePose(){
        long now=clock.ElapsedMilliseconds;
        if(now-leaseCheck>=1000){
            leaseCheck=now;
            inFlight=false;
            try{
                foreach(string f in Directory.EnumerateFiles(folder,"*.busy")){
                    if(Current40(f)&&DateTime.UtcNow-File.GetLastWriteTimeUtc(f)<TimeSpan.FromSeconds(16)){inFlight=true;break;}
                }
            }catch{}
        }
        if(inFlight)lastAction=now;
        int target=selectedAction>=0?selectedAction:SelectPose(workStage,now-lastAction,inFlight);
        if(motion.Target!=target){
            motion.Choose(target);
            if(motion.Clip==5&&!dragging)motion.Exit=target!=5;
            if(!verifying)cache.Get(target,0);
        }
    }
    string linkState38="";
    void Poll(){
        if(serviceMode&&clock.ElapsedMilliseconds-heartbeat>2000){heartbeat=clock.ElapsedMilliseconds;try{File.WriteAllText(FileName("alive"),Process.GetCurrentProcess().Id.ToString());}catch{}}
        if(!TrackEditor()||!Ready860()){
            admitted860=false;Silence860();return;
        }
        Refresh860();
        SyncLayer();
        if(serviceMode&&!entering44)EnsureHub();
        if(settingsWindow!=null&&settingsWindow.IsVisible)RefreshAuto();
        if(clock.ElapsedMilliseconds-legacyCheck>=5000){
            legacyCheck=clock.ElapsedMilliseconds;
            try{
                foreach(var oldVersion in new[]{"17","18","19","20","21","22","23","24","25","26","27","28","29","30","31","32","33","34","35","36","37","38","39","40","41","42","43","44"}){
                    string oldAlive=System.IO.Path.Combine(System.IO.Path.GetDirectoryName(folder),"pet-075"+oldVersion,"alive");
                    if(DateTime.UtcNow-File.GetLastWriteTimeUtc(oldAlive)<TimeSpan.FromSeconds(6)){
                        RetireLegacy();break;
                    }
                }
            }catch{}
        }
        try{
            if(File.Exists(FileName("show-pet"))&&DateTime.UtcNow-File.GetLastWriteTimeUtc(FileName("show-pet"))<TimeSpan.FromSeconds(15)){
                string request=File.ReadAllText(FileName("show-pet"));
                if(request=="settings"||request=="show"){
                    File.Delete(FileName("show-pet"));
                    try{File.Delete(FileName("hidden860"));}catch{}
                    RevealPet();
                    if(request=="settings")OpenSettings();
                }
            }
        }catch{}
        if(project860!=null){Paint860();Followers860();return;}
        if(clock.ElapsedMilliseconds-heartbeat>2000){
            heartbeat=clock.ElapsedMilliseconds;
            try{File.WriteAllText(FileName("alive"),Process.GetCurrentProcess().Id.ToString());}catch{}
        }
        if(!pinned&&clock.ElapsedMilliseconds>until)card.Visibility=Visibility.Hidden;
        try{
            string value="";
            if(File.Exists(FileName("state.json"))&&Current40(FileName("state.json"))){
                using(var input=new FileStream(FileName("state.json"),FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete))
                using(var reader=new StreamReader(input)){value=reader.ReadToEnd();}
            }
            bool changed=value!=raw||latest==null;
            if(changed){
                var prior=latest;
                latest=value==""?new Status{phase="idle",detail="开始设计后自动跟随",at=TimeNow()}:new JavaScriptSerializer().Deserialize<Status>(value);
                if(latest==null||latest.at<floor40)latest=new Status{phase="idle",at=TimeNow()};
                FollowNewCommand(prior,latest);
                raw=value;
            }
            long age=TimeNow()-latest.at;
            if(changed&&latest.phase!="idle"&&age>=-5000&&age<30000)
                lastAction=Math.Max(lastAction,clock.ElapsedMilliseconds-Math.Max(age,0));
            bool stale=latest.phase!="idle"&&age>(latest.phase=="done"||latest.phase=="cancel"?60000:600000);
            UpdatePose();
            if(inFlight&&latest.phase=="run")stale=false;
            if(latest.phase=="run"&&age>20000&&!inFlight)stale=true;
            bool attached=Current40(FileName("attached"))&&DateTime.UtcNow-File.GetLastWriteTimeUtc(FileName("attached"))<TimeSpan.FromSeconds(18);
            bool waiting=attached&&!inFlight&&!stale&&age>=6000&&(latest.phase=="step"||latest.phase=="next");
            string link=attached?(waiting?"waiting":"ok"):"offline";
            if(changed||old!=stale||linkState38!=link){
                Paint(latest,stale);old=stale;linkState38=link;
                if(!attached){title.Text="等待 EDA 连接";detail.Text="请启用同版布线助手";}
                else if(waiting){title.Text="等待 AI 下一步";detail.Text="上次 · "+latest.detail;}
                else if(latest.phase=="idle"){title.Text="EDA 已连接";detail.Text="等待平台发起任务";}
            }
        }catch{}
        UpdatePose();UpdateNotice();
        if(cache.Broken){detail.Text="动画文件异常，请重新完整解压";ShowProgress();}
    }
    void Display(BitmapSource sheet,int frame){
        int cell=frame%12;
        sprite.Source=sheet;Canvas.SetLeft(sprite,-208*(cell%4));Canvas.SetTop(sprite,-208*(cell/4));
    }
    void RenderFrame(object sender,EventArgs e){
        long now=clock.ElapsedMilliseconds;
        double step=Math.Min(3,(now-tick)*.06);tick=now;
        if(entering44&&AdvanceEntry44(now))return;
        if(!IsVisible)return;
        Motion next=motion.After(step);
        BitmapSource sheet=cache.Get(next.Clip,next.Index);
        if(sheet==null)return;
        motion=next;
        int key=motion.Clip*1000+motion.Index;
        if(key==previous)return;
        if(key/12!=previous/12||previous<0||motion.Index%12<2){
            for(int i=1;i<=4;i++){
                Motion upcoming=motion.After(10*i);
                cache.Get(upcoming.Clip,upcoming.Index);
            }
            cache.Get(motion.Target,0);cache.Get(5,0);
        }
        previous=key;Display(sheet,motion.Index);
    }
    // Offline rendering test uses the same window layout and frames without opening a window.
    string verificationPanel761=null;
    // The task directory is shared across minor updates so paused tasks stay paused.
    static string TasksFolder761(){return System.IO.Path.Combine(System.IO.Path.GetDirectoryName(folder),"pet-0760","tasks");}

    void Verify(string dest){
        Test860();TestEntry44(dest);Swap870(dest+".change.png");
        if(viewport.ContextMenu!=ContextMenu||card.ContextMenu!=ContextMenu)throw new Exception("missing pet menu");
        var taskEntry=ContextMenu.Items[1] as MenuItem;
        if(taskEntry==null||taskEntry.Header.ToString()!="多工程查看")throw new Exception("task menu");
        verificationPanel761=dest+".parallel.png";
        taskEntry.RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent,taskEntry));
        verificationPanel761=null;
        if(!File.Exists(dest+".parallel.png"))throw new Exception("parallel pane");
        var menu761=ContextMenu;
        menu761.Measure(new Size(320,500));menu761.Arrange(new Rect(new Point(0,0),menu761.DesiredSize));menu761.UpdateLayout();
        if(menu761.ActualWidth>0&&menu761.ActualHeight>0){
         var im761=new RenderTargetBitmap((int)Math.Ceiling(menu761.ActualWidth),(int)Math.Ceiling(menu761.ActualHeight),96,96,PixelFormats.Pbgra32);
         im761.Render(menu761);
         var png761=new PngBitmapEncoder();png761.Frames.Add(BitmapFrame.Create(im761));
         using(var stream=File.Create(dest+".menu.png"))png761.Save(stream);
        }
        if(Ended40(500,false,0,100)||Ended40(0,true,10,100)||!Ended40(1501,false,0,100)||!Ended40(0,true,101,100))throw new Exception("session transitions");
        latest=new Status{phase="run",stage=3};workStage=3;inFlight=true;SelectAction(3);noticeUntil=999;
        Reset40(123);
        if(latest!=null||workStage!=0||inFlight||selectedAction!=-1||noticeUntil!=0||floor40!=123)throw new Exception("reset test");
        if(ShouldQuit(true,0,4300)||ShouldQuit(true,200,1000)||!ShouldQuit(true,900,300)||!ShouldQuit(true,0,12001)||ShouldQuit(false,3500,6000))throw new Exception("editor lifetime");
        if(SelectPose(3,29999,false)!=3||SelectPose(3,30000,false)!=6||SelectPose(3,89999,false)!=6||
           SelectPose(3,90000,false)!=7||SelectPose(4,900000,true)!=4)throw new Exception("idle transitions");
        for(int n=0;n<Motion.Names.Length;n++){
            int limit=Motion.Length[n]+(n==1||n==2?24:0);
            for(int j=0;j<limit;j+=12){
                var image=Sheets.Load(n,j/12);
                if(image.PixelWidth!=960||image.PixelHeight!=720)throw new Exception("atlas");
            }
            Motion m=new Motion();m.Choose(n);
            for(int j=0;j<2500;j++){
                m=m.After(1.23);
                if(m.Clip!=n||m.Index<0||m.Index>=limit)throw new Exception("loop");
                if(n>=6&&j>500&&(m.Frame<(n==6?90:66)||m.Frame>=240))throw new Exception("idle intro or outro repeated");
                if(n>=6&&j%11==0){
                    var e=m.After(0);e.Choose(3);
                    for(int k=0;k<90&&e.Clip!=3;k++)e=e.After(1);
                    if(e.Clip!=3)throw new Exception("slow wake");
                }
                if(n>0&&n<5&&j>500&&m.Frame<new int[]{0,97,92,96,190}[n])throw new Exception("intro repeated");
            }
            m.Choose(0);if(n==5)m.Exit=true;
            for(int j=0;j<500;j++)m=m.After(1);
            if(m.Clip!=0)throw new Exception("exit");
        }
        if(((MenuItem)ContextMenu.Items[0]).Header.ToString()!="重新连接本工程")throw new Exception("menu");
        if(((MenuItem)ContextMenu.Items[5]).Header.ToString()!="选择动作")throw new Exception("action menu");
        for(int i=0;i<choices.Length;i++){
            choices[i].RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent));
            int expected=i==0?0:i-1;
            for(int j=0;j<choices.Length;j++)if(choices[j].IsChecked!=(i==j))throw new Exception("action check");
            for(int j=0;j<500;j++)motion=motion.After(1);
            if(motion.Clip!=expected||motion.Target!=expected)throw new Exception("action preview "+i);
        }
        FollowNewCommand(new Status{token="a"},new Status{token="a",phase="step"});
        if(selectedAction!=7)throw new Exception("same command");
        FollowNewCommand(new Status{token="a"},new Status{token="b",phase="run"});
        if(selectedAction!=-1||!choices[0].IsChecked)throw new Exception("resume follow");
        choices[6].RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent));
        for(int j=0;j<500;j++)motion=motion.After(1);
        choices[0].RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent));
        for(int j=0;j<120;j++)motion=motion.After(1);
        if(motion.Clip!=0||selectedAction!=-1)throw new Exception("manual landing");
        if(prefs.HostX!=12||prefs.HostY!=12)throw new Exception("anchor");
        if(!Candidate("lceda-pro","test")||!Candidate("JLCEDA-Pro","demo")||Candidate("notepad","EDA"))throw new Exception("window filter");
        ShowProgress();
        var group=new DrawingVisual();
        using(var dc=group.RenderOpen()){
            dc.DrawRectangle(ColorOf("#EEF1F8"),null,new Rect(0,0,1280,355));
            for(int i=1;i<=4;i++){
                int f=new int[]{0,151,158,193,262}[i];
                Paint(new Status{stage=i,detail=new string[]{"","比对器件参数","绘制原理图连线","绘制 PCB 走线","检查设计规则"}[i],phase="run"},false);
                Caption860(i,new[]{"","主控最小系统","电源管理","传感器板","接口板"}[i]);
                Display(Sheets.Load(i,f/12),f);
                root.Measure(new Size(320,355));root.Arrange(new Rect(0,0,320,355));root.UpdateLayout();
                var bitmap=new RenderTargetBitmap(320,355,96,96,PixelFormats.Pbgra32);bitmap.Render(root);
                dc.DrawImage(bitmap,new Rect((i-1)*320,0,320,355));
            }
        }
        var result=new RenderTargetBitmap(1280,355,96,96,PixelFormats.Pbgra32);result.Render(group);
        var encoder=new PngBitmapEncoder();encoder.Frames.Add(BitmapFrame.Create(result));
        using(var stream=File.Create(dest))encoder.Save(stream);
        foreach(var n in new[]{70,100,160}){
            prefs.Size=n;ResizeScene();
            if(Math.Abs(Width-320*n*.01)>.01||Math.Abs(Height-355*n*.01)>.01)throw new Exception("pet size");
            Paint(new Status{stage=3,detail="预览较长的标题和步骤时气泡的宽度高度以及位置保持不变",phase="error"},false);
            root.Measure(new Size(320,355));root.Arrange(new Rect(0,0,320,355));root.UpdateLayout();
            var textRect=detail.TransformToAncestor(card).TransformBounds(new Rect(detail.RenderSize));
            if(textRect.Left<24||textRect.Right>204||textRect.Top<78||textRect.Bottom>101)throw new Exception("cloud bounds");
        }
        prefs.Size=100;ResizeScene();OpenSettings(true);
        SetBoard(new BoardValues{references=2,layers=2});
        TestPlacement();
        var panel=(ScrollViewer)settingsWindow.Content;
        var layout=new Grid{Width=464,Height=588,Background=settingsWindow.Background};
        settingsWindow.Content=null;
        TextBlock.SetFontFamily(panel,FontFamily);layout.Children.Add(panel);
        layout.Measure(new Size(464,588));layout.Arrange(new Rect(0,0,464,588));layout.UpdateLayout();
        var pic=new RenderTargetBitmap(464,588,96,96,PixelFormats.Pbgra32);pic.Render(layout);
        var page=new PngBitmapEncoder();page.Frames.Add(BitmapFrame.Create(pic));
        using(var stream=File.Create(dest+".settings.png"))page.Save(stream);
    }
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool PostMessage(IntPtr wnd,uint msg,IntPtr wp,IntPtr lp);
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool ShowWindow(IntPtr wnd,int cmd);
    static void RetireLegacy(){
        // Old builds used a per-version mutex. Only retire this user's known installed pet windows.
        var root=System.IO.Path.GetDirectoryName(folder);
        var names=new Dictionary<int,string>();
        using(var us=Process.GetCurrentProcess()){
            foreach(var p in Process.GetProcessesByName("RouterPet"))using(p)try{
                if(p.Id==us.Id||p.SessionId!=us.SessionId)continue;
                foreach(string channel in new[]{"portable","codex"}){
                    string exe761=System.IO.Path.Combine(root,"releases","0.76.1-"+channel+"-pet.1","pet","RouterPet.exe");
                    if(String.Equals(p.MainModule.FileName,exe761,StringComparison.OrdinalIgnoreCase))
                        names[p.Id]=System.IO.Path.Combine(root,"pet-0761","off");
                    string exe760=System.IO.Path.Combine(root,"releases","0.76.0-"+channel+"-pet.1","pet","RouterPet.exe");
                    if(String.Equals(p.MainModule.FileName,exe760,StringComparison.OrdinalIgnoreCase))
                        names[p.Id]=System.IO.Path.Combine(root,"pet-0760","off");
                }
                foreach(string version in new[]{"17","18","19","20","21","22","23","24","25","26","27","28","29","30","31","32","33","34","35","36","37","38","39","40","41","42","43","44"}){
                    foreach(string channel in new[]{"portable","codex"}){
                        string expected=System.IO.Path.Combine(root,"releases","0.75."+version+"-"+channel+"-pet.1","pet","RouterPet.exe");
                        if(String.Equals(p.MainModule.FileName,expected,StringComparison.OrdinalIgnoreCase))
                            names[p.Id]=System.IO.Path.Combine(root,"pet-075"+version,"off");
                    }
                }
            }catch{}
        }
        if(names.Count==0)return;
        EnumWindows(delegate(IntPtr h,IntPtr arg){
            uint pid;GetWindowThreadProcessId(h,out pid);string marker;
            if(!names.TryGetValue((int)pid,out marker))return true;
            var t=new System.Text.StringBuilder(80);GetWindowText(h,t,80);
            if(t.ToString()=="AI 布线助手 · 桌宠"){
                try{File.WriteAllText(marker,"off");}catch{}
                PostMessage(h,0x0010,IntPtr.Zero,IntPtr.Zero);
            }
            return true;
        },IntPtr.Zero);
    }
    [STAThread] static int Main(string[] args){
        try{
            if(args.Length==2&&args[0]=="--verify"){verifying=true;new RouterPet().Verify(args[1]);return 0;}
            if(args.Length==1&&args[0]=="--show-editor"){var host=FindHost();if(host!=IntPtr.Zero)ShowWindow(host,9);return 0;}
            if(args.Length==1&&args[0]=="--bridge"){
                var b=System.IO.Path.GetFullPath(System.IO.Path.Combine(AppDomain.CurrentDomain.BaseDirectory,".."));
                using(var child=Process.Start(new ProcessStartInfo(System.IO.Path.Combine(b,@"runtime\node.exe"),"\""+System.IO.Path.Combine(b,"start-mcp.mjs")+"\" --pet-hub"){
                    UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=b})){return child==null?1:0;}
            }
            Directory.CreateDirectory(folder);
            bool login=args.Length==2&&args[0]=="--service"&&args[1]=="--login";
            bool service=login||(args.Length==1&&args[0]=="--service");
            // Signal the existing service if the watchdog beat the login shortcut.
            loginEvent44=new EventWaitHandle(false,EventResetMode.AutoReset,@"Local\JLCEdaRouterLogin44");
            if(login)loginEvent44.Set();
            if(args.Length==0){
                if(FindHost()==IntPtr.Zero)return 0;
                File.Delete(FileName("off"));File.WriteAllText(FileName("show-pet"),"show");
            }else if(!service&&(args.Length!=1||args[0]!="--auto"||File.Exists(FileName("off"))))return 0;
            if(!service&&DateTime.UtcNow-File.GetLastWriteTimeUtc(FileName("attached"))>TimeSpan.FromSeconds(12))return 0;
            if(service)serviceMode=true;
            SvcLog("main-start service="+service+" args="+String.Join(" ",args)+" exe="+System.Reflection.Assembly.GetExecutingAssembly().Location);
            AppDomain.CurrentDomain.UnhandledException+=delegate(object s,UnhandledExceptionEventArgs ev){SvcLog("unhandled "+ev.ExceptionObject);};
            bool created;
            using(var gate=new Mutex(true,@"Local\JLCEdaRouterCompanion",out created)){
                try{RetireLegacy();}catch{}
                if(!created){
                    try{if(!gate.WaitOne(850))return 0;}catch(AbandonedMutexException){}
                }
                var app=new Application{ShutdownMode=ShutdownMode.OnMainWindowClose};
                app.DispatcherUnhandledException+=delegate(object s,System.Windows.Threading.DispatcherUnhandledExceptionEventArgs ev){SvcLog("dispatcher-exception "+ev.Exception);};
                app.Exit+=delegate(object s,ExitEventArgs ev){SvcLog("app-exit code="+ev.ApplicationExitCode);};
                var pet=new RouterPet();
                app.MainWindow=pet;
                pet.Opacity=0;
                pet.Start860();
                app.Run();
            }
            return 0;
        }catch(Exception e){SvcLog("fatal "+e);Console.Error.WriteLine(e);return 1;}
    }
}

