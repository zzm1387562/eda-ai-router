using System;
using System.Collections.Generic;
using System.Linq;
using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Web.Script.Serialization;
using System.Windows.Interop;
using System.Windows.Threading;

partial class RouterPet {
    readonly Dictionary<string,RouterPet> siblings860=new Dictionary<string,RouterPet>();
    readonly Dictionary<string,int> numbers860=new Dictionary<string,int>();
    readonly TextBlock name860=Label(12,Brushes.White,true);
    Border badge860;
    TaskCard760 project860;
    RouterPet parent860;
    int index860,count860=1;
    long refresh860=-1000,admit860;
    IntPtr candidate860;
    bool admitted860;
    string argument860="",signature860="";
    DispatcherTimer timer860;
    bool Hidden860(){
        try{return File.Exists(FileName("hidden860"))&&File.ReadAllText(FileName("hidden860"))==editorKey44;}catch{return true;}
    }
    void Badge860(){
        badge860=new Border{CornerRadius=new CornerRadius(13),Background=ColorOf("#33466A"),Height=26,MaxWidth=147,Padding=new Thickness(10,0,10,0),Child=name860};
        name860.MaxWidth=127;name860.TextTrimming=TextTrimming.CharacterEllipsis;
        Add(card,badge860,5,147);
        Caption860(1,"当前工程");
    }
    void Caption860(int number,string project){
        name860.Text="工程 "+number+"  ·  "+project;
        badge860.ToolTip=name860.Text;
        badge860.Measure(new Size(190,26));
        Canvas.SetLeft(badge860,Math.Max(4,Math.Round((157-badge860.DesiredSize.Width)/2)));
    }
    static bool Safe860(string id){
        Guid value;
        return id!=null&&(Guid.TryParseExact(id,"D",out value)||Guid.TryParseExact(id,"N",out value));
    }
    static bool Eligible860(TaskCard760 x){
        return x!=null&&Safe860(x.workspaceId)&&System.Text.RegularExpressions.Regex.IsMatch(x.projectUuid??"",@"\A[A-Za-z0-9_-]{1,128}\z")&&x.stage!="已取消"&&x.stage!="已释放"&&x.stage!="已完成";
    }
    int No860(string key){
        int n;
        if(!numbers860.TryGetValue(key,out n)){
            n=1;while(numbers860.ContainsValue(n))n++;
            numbers860[key]=n;
        }
        return n;
    }
    void Bind860(TaskCard760 item,int num,int i,int count){
        string next=item==null?"":" "+item.workspaceId+" "+item.projectUuid;
        bool changed=next!=argument860;
        if(changed){
            generation40++;argument860=next;signature860="";
            raw="";latest=null;linkState38="";noticeUntil=0;
            if(results!=null){results.Hide();report.Text="";}
            if(ContextMenu.IsOpen)ContextMenu.IsOpen=false;
            if(!pinned)card.Visibility=Visibility.Hidden;
            SelectAction(-1);
        }
        project860=item;
        if(changed||count860!=count||index860!=i){
            count860=count;index860=i;positionedWindow=IntPtr.Zero;
            if(count>1)EndEntry44();
        }
        Caption860(num,item==null?"当前工程":item.name);
        string suffix=" · 工程 "+num;
        resume.Header="继续画图"+suffix;check.Header="检查电路 · 只读"+suffix;
        direct.ToolTip=item==null?"自动检测 AI 任务入口":item.platform+" · "+item.name;
    }
    void Refresh860(){
        if(parent860!=null||verifying||clock.ElapsedMilliseconds-refresh860<650)return;
        refresh860=clock.ElapsedMilliseconds;
        var items=new List<TaskCard760>();
        var dir=TasksFolder761();
        try{
            if(Directory.Exists(dir))foreach(var f in Directory.GetFiles(dir,"*.json")){
                var t=new JavaScriptSerializer().Deserialize<TaskCard760>(File.ReadAllText(f));
                if(!Eligible860(t)||Hidden762(f,t))continue;
                t.paused=File.Exists(System.IO.Path.ChangeExtension(f,"pause"));
                if(!t.paused&&!t.working762&&t.updated<floor40&&floor40>0)continue;
                if(items.All(x=>x.workspaceId!=t.workspaceId))items.Add(t);
            }
        }catch{return;}
        // A completion can remove its DB row before the provider returns its final report.
        foreach(var pet in siblings860.Values.Concat(new[]{this})){
            var task=pet.project860;
            if(task!=null&&(pet.working||pet.results!=null&&pet.results.IsVisible)&&!items.Any(t=>t.workspaceId==task.workspaceId)){
                task.working762=false;task.stage=pet.working?"正在接收报告":"任务已移出列表";
                items.Add(task);
            }
        }
        Reconcile860(items);
    }
    void Reconcile860(List<TaskCard760> items){
        var keys=new HashSet<string>(items.Select(t=>t.workspaceId));
        foreach(string k in numbers860.Keys.Where(k=>!keys.Contains(k)).ToArray())numbers860.Remove(k);
        items=items.OrderBy(x=>x.created860>0?x.created860:x.updated).ThenBy(x=>x.workspaceId).Take(8).ToList();
        foreach(var t in items)No860(t.workspaceId);
        items=items.OrderBy(t=>project860!=null&&project860.workspaceId==t.workspaceId?0:numbers860[t.workspaceId]).ToList();
        var children=new HashSet<string>(items.Skip(1).Select(t=>t.workspaceId));
        foreach(var k in siblings860.Keys.Where(k=>!children.Contains(k)).ToArray()){
            var child=siblings860[k];siblings860.Remove(k);child.generation40++;child.Close();
        }
        if(items.Count==0)Bind860(null,1,0,1);
        for(int i=0;i<items.Count;i++){
            var t=items[i];RouterPet w=this;
            if(i!=0&&!siblings860.TryGetValue(t.workspaceId,out w)){
                w=new RouterPet();w.parent860=this;
                w.prefs=prefs;w.Opacity=0;w.Start860();
                siblings860[t.workspaceId]=w;
            }
            w.Bind860(t,numbers860[t.workspaceId],i,items.Count);
        }
    }
    void Silence860(){
        if(IsVisible)Hide();
        foreach(var w in siblings860.Values){
            if(w.IsVisible)w.Hide();
            if(w.results!=null)w.results.Hide();
            if(w.tasks760!=null)w.tasks760.Hide();
            if(w.settingsWindow!=null)w.settingsWindow.Hide();
        }
        if(tasks760!=null)tasks760.Hide();
    }
    static bool Gate860(bool exists,bool minimized,bool foreground,bool wasVisible,long stable){
        return exists&&!minimized&&(wasVisible||foreground&&stable>=650);
    }
    bool Ready860(){
        var h=lifetimeWindow;
        bool visible=h!=IntPtr.Zero&&IsWindowVisible(h)&&ValidHost(h);
        bool foreground=visible&&GetAncestor(GetForegroundWindow(),3)==h;
        long now=clock.ElapsedMilliseconds;
        if(!visible||IsIconic(h)||h!=candidate860||!admitted860&&!foreground){
            candidate860=h;admit860=now;admitted860=false;
        }
        admitted860=Gate860(visible,!visible||IsIconic(h),foreground,admitted860,now-admit860);
        return admitted860;
    }
    void Start860(){
        CompositionTarget.Rendering+=RenderFrame;
        if(parent860!=null)return;
        timer860=new DispatcherTimer{Interval=TimeSpan.FromMilliseconds(200)};
        timer860.Tick+=delegate{Poll();};timer860.Start();
    }
    static int Columns860(Rect area,int size,int n){
        int best=1;double scale=0;
        for(int cols=1;cols<=n;cols++){
            double fit=Math.Min(area.Width/(320*cols),area.Height/(355*Math.Ceiling(n/(double)cols)));
            if(fit>=scale){scale=fit;best=cols;}
        }
        return best;
    }
    void Grid860(){
        if(count860<2||dragging)return;
        int cols=Columns860(area,prefs.Size,count860);
        int rows=(count860+cols-1)/cols;
        double zoom=Math.Min(prefs.Size*.01,Math.Min((area.Width-12)/(320*cols),(area.Height-12)/(355*rows)));
        Width=320*zoom;Height=355*zoom;
        Position(area.Right-Width*(1+index860%cols)-6,area.Bottom-Height*(1+index860/cols)-6);
    }
    void Paint860(){
        var t=project860;
        if(t==null)return;
        string stage=t.stage??"等待任务";
        string key=t.petMode+" "+t.updated+" "+stage+" "+t.working762+" "+t.paused;
        if(signature860!=key){
            signature860=key;
            int phase=stage.Contains("资料")||stage.Contains("选型")?1:stage.Contains("原理图")||stage.Contains("引脚")?2:
                stage.Contains("检查")||stage.Contains("复核")?4:stage.Contains("布")||stage.Contains("铜")||stage.Contains("走线")?3:0;
            latest=new Status{phase=t.paused?"idle":t.working762?"run":"step",stage=phase,detail=stage,at=t.updated,token=t.workspaceId};
            Paint(latest,false);
            title.Text=t.paused?"已暂停":stage;
            detail.Text=(t.platform??"AI")+" · "+ModeTitle870(t.petMode)+" · "+(t.paused?"等待恢复":t.working762?"执行中":"等待下一步");
            badge860.ToolTip=name860.Text+"\n"+t.overview850;
            lastAction=clock.ElapsedMilliseconds;
        }
        inFlight=t.working762||working;leaseCheck=clock.ElapsedMilliseconds;
        if(!pinned&&clock.ElapsedMilliseconds>until)card.Visibility=Visibility.Hidden;
        UpdatePose();UpdateNotice();
        if(noticeUntil==0&&title.Text!=stage&&!t.paused)signature860="";
    }
    void Followers860(){
        foreach(var w in siblings860.Values){
            w.lifetimeWindow=lifetimeWindow;w.autoVisible44=autoVisible44;w.editorKey44=editorKey44;
            w.first44.Remember(editorKey44);w.SyncLayer();w.Paint860();
        }
    }
    void Test860(){
        if(Gate860(false,false,true,true,5000)||Gate860(true,true,true,true,5000)||Gate860(true,false,false,false,5000)||Gate860(true,false,true,false,300)||!Gate860(true,false,true,false,700))throw new Exception("visibility gate");
        if(No860("a")!=1||No860("b")!=2||No860("a")!=1)throw new Exception("project identity");
        numbers860.Remove("a");if(No860("b")!=2||No860("c")!=1)throw new Exception("project reorder");
        numbers860.Clear();
        var oldArea=area;area=new Rect(0,0,1050,650);
        for(int n=2;n<=8;n++){
            var cells=new List<Rect>();
            for(int i=0;i<n;i++){
                count860=n;index860=i;Grid860();
                var r=new Rect(Left,Top,Width,Height);if(!area.Contains(r))throw new Exception("bounds");
                r.Inflate(-.1,-.1);if(cells.Any(c=>c.IntersectsWith(r)))throw new Exception("pet collision");
                cells.Add(r);
            }
        }
        index860=0;count860=1;area=oldArea;ResizeScene();
        var probe=new RouterPet();
        var sample=Enumerable.Range(1,3).Select(i=>new TaskCard760{workspaceId=Guid.NewGuid().ToString(),projectUuid=Guid.NewGuid().ToString("N"),name="同名测试",stage="布局",created860=i}).ToList();
        probe.Reconcile860(sample);
        var x=probe.siblings860[sample[1].workspaceId];
        if(probe.siblings860.Count!=2||!x.argument860.EndsWith(sample[1].projectUuid)||x.IsVisible||probe.IsVisible)throw new Exception("project ownership or silent startup");
        probe.Reconcile860(sample.AsEnumerable().Reverse().ToList());
        if(probe.siblings860[sample[1].workspaceId]!=x||!x.name860.Text.StartsWith("工程 2"))throw new Exception("number stability");
        probe.Reconcile860(sample.Take(1).ToList());
        if(probe.siblings860.Count!=0)throw new Exception("retired companions");
    }
}
