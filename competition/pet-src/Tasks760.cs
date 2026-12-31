using System;
using System.IO;
using System.Linq;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using System.Web.Script.Serialization;

partial class RouterPet {
    sealed class TaskCard760 {
        public string name {get;set;}
        public string platform {get;set;}
        public string workspaceId {get;set;}
        public string stage {get;set;}
        public string projectUuid {get;set;}
        public string editorTitle {get;set;}
        public bool headless {get;set;}
        public string petMode {get;set;}
        public string overview850 {get;set;}
        public bool working762 {get;set;}
        public bool paused {get;set;}
        public long created860 {get;set;}
        public long updated {get;set;}
    }
    Window tasks760;
    static TextBlock Caption760(string title,double size,string ink){
        return new TextBlock{Text=title,FontSize=size,Foreground=ColorOf(ink),TextWrapping=TextWrapping.Wrap,Margin=new Thickness(0,1,0,4)};
    }
    static Button TaskButton760(string label){
        return new Button{Content=label,MinWidth=70,Padding=new Thickness(10,4,10,4),Margin=new Thickness(0,4,7,0),Background=ColorOf("#F3F7FE"),BorderBrush=ColorOf("#CEDCF0"),Foreground=ColorOf("#264672")};
    }
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    static bool ViewEditor760(string title){
        if(String.IsNullOrWhiteSpace(title))return false;
        IntPtr host=IntPtr.Zero;
        int count=0;
        EnumWindows(delegate(IntPtr h,IntPtr unused){
            if(!ValidHost(h))return true;
            var text=new System.Text.StringBuilder(520);GetWindowText(h,text,520);
            string[] parts=text.ToString().Split('|');
            if(parts.Any(x=>String.Equals(x.Trim().Trim('*').Trim(),title,StringComparison.OrdinalIgnoreCase))){
                count++;host=h;
            }
            return true;
        },IntPtr.Zero);
        if(count!=1||host==IntPtr.Zero)return false;
        if(IsIconic(host))ShowWindow(host,9);
        return SetForegroundWindow(host);
    }
    static bool Inactive762(TaskCard760 row,bool paused,long now){
        if(row.stage=="已完成"||row.stage=="已取消"||row.stage=="已释放")return true;
        return !row.working762&&!paused&&row.updated>0&&now-row.updated>=1200000L;
    }
    static long Now762(){return (long)(DateTime.UtcNow-new DateTime(1970,1,1,0,0,0,DateTimeKind.Utc)).TotalMilliseconds;}
    static string HideMark762(string path){return System.IO.Path.ChangeExtension(path,"dismiss");}
    static bool Hidden762(string path,TaskCard760 card){
        var marker=HideMark762(path);
        long value;
        return File.Exists(marker)&&long.TryParse(File.ReadAllText(marker),out value)&&value>=card.updated;
    }
    static int Count762(){
        int n=0;var dir=TasksFolder761();
        if(Directory.Exists(dir))foreach(var f in Directory.GetFiles(dir,"*.json"))try{
            var row=new JavaScriptSerializer().Deserialize<TaskCard760>(File.ReadAllText(f));
            if(row!=null&&!Hidden762(f,row)&&!Inactive762(row,File.Exists(System.IO.Path.ChangeExtension(f,"pause")),Now762()))n++;
        }catch{}
        return n;
    }
    static void CheckTasks762(){
        var test=new TaskCard760{stage="原理图接线",updated=10};
        if(!Inactive762(test,false,1200010)||Inactive762(test,true,1200010)||Inactive762(test,false,1000))throw new Exception("idle task");
        test.working762=true;if(Inactive762(test,false,1200011))throw new Exception("busy task");
        test.working762=false;test.stage="已完成";if(!Inactive762(test,false,100))throw new Exception("terminal task");
    }

    void OpenTasks760(string preview760=null){
        if(tasks760!=null){if(!tasks760.IsVisible)tasks760.Show();tasks760.WindowState=WindowState.Normal;tasks760.Activate();return;}
        var root=new StackPanel{Margin=new Thickness(19,14,19,14)};
        var view=new ScrollViewer{VerticalScrollBarVisibility=ScrollBarVisibility.Auto,Content=root};
        var pane=new Window{Title="AI 布线助手 · 多工程查看",Width=628,Height=562,MinWidth=485,MinHeight=280,Background=ColorOf("#F4F7FC"),FontFamily=FontFamily,WindowStartupLocation=WindowStartupLocation.CenterScreen,Content=view};
        tasks760=pane;
        var folder760=TasksFolder761();
        string last="";
        bool history=false;
        Action refresh=delegate{
            try{
                var files=preview760!=null?new[]{"0","1","2"}:Directory.Exists(folder760)?Directory.GetFiles(folder760,"*.json").OrderByDescending(f=>File.GetLastWriteTimeUtc(f)).ThenBy(f=>f).ToArray():new string[0];
                string mark=preview760!=null?"sample":"snapshot"+history+(Now762()/15000)+String.Join(";",files.Select(f=>f+File.GetLastWriteTimeUtc(f).Ticks+File.Exists(System.IO.Path.ChangeExtension(f,"pause"))));
                if(mark==last)return;
                root.Children.Clear();
                var nav=new DockPanel{LastChildFill=true};
                var archive=TaskButton760(history?"返回当前":"已收起");
                archive.Click+=delegate{history=!history;last="";};
                DockPanel.SetDock(archive,Dock.Right);nav.Children.Add(archive);
                nav.Children.Add(Caption760(preview760!=null?"多工程查看   ·   示例":(history?"已收起的任务":"多工程查看"),21,"#1D355A"));
                root.Children.Add(nav);
                root.Children.Add(Caption760(history?"继续原对话后自动显示。删除记录只移除卡片，保留工程。":"空闲 20 分钟自动收起。删除记录只移除卡片，保留工程。",13,"#526581"));
                int visible=0;


                foreach(var file in files){
                    TaskCard760 row;try{row=preview760==null?new JavaScriptSerializer().Deserialize<TaskCard760>(File.ReadAllText(file)):
                        new TaskCard760{workspaceId=Guid.NewGuid().ToString(),name=new[]{"STM32 四层核心板","USB-C 降压电源","ESP32 传感器板"}[int.Parse(file)],
                          overview850=file=="1"?"已放 18 件  ·  待核 1 件  ·  复查 0/2":"已放 42 件  ·  待核 0 件  ·  复查 1/2",platform=file=="2"?"DeepSeek":"Codex",stage=file=="0"?"PCB 走线":"原理图接线",updated=1798000000000+int.Parse(file)*35000,
                          projectUuid=new[]{"26ecb3d9","978b99f1","02a0d3c7"}[int.Parse(file)],editorTitle=""};
                    }catch{if(preview760!=null)throw;root.Children.Add(Caption760("一项工程状态暂时不可读，请刷新",13,"#945000"));continue;}
                    Guid key;if(row==null||!Guid.TryParse(row.workspaceId,out key))continue;
                    string token=row.workspaceId;
                    var flag=System.IO.Path.ChangeExtension(file,"pause");
                    bool paused=preview760==null?File.Exists(flag):file=="1";
                    bool inactive=preview760==null&&Inactive762(row,paused,Now762());
                    if(preview760==null&&(Hidden762(file,row)||history!=inactive))continue;
                    visible++;
                    var body=new StackPanel();
                    var header=Caption760(String.IsNullOrEmpty(row.name)?row.editorTitle:row.name,16,"#203B63");
                    int num860;
                    var service860=parent860??this;
                    if(preview760!=null)num860=int.Parse(file)+1;
                    else service860.numbers860.TryGetValue(token,out num860);
                    if(num860>0)header.Text="工程 "+num860+"  ·  "+header.Text;
                    header.FontWeight=FontWeights.SemiBold;body.Children.Add(header);
                    body.Children.Add(Caption760(row.platform+" · "+ModeTitle870(row.petMode)+"   ·   "+(paused?"已暂停":row.working762?"执行中 · "+row.stage:row.stage)+(row.headless?"   ·   后台":""),14,paused?"#B05C13":"#09695D"));
                    if(!String.IsNullOrEmpty(row.overview850))body.Children.Add(Caption760(row.overview850,13,"#325781"));
                    var date=new DateTime(1970,1,1,0,0,0,DateTimeKind.Utc).AddMilliseconds(row.updated).ToLocalTime();
                    var stamp=Caption760("最近更新 "+date.ToString("MM-dd HH:mm:ss")+"      "+(String.IsNullOrEmpty(row.projectUuid)?"等待工程":"工程 ID  "+row.projectUuid.Substring(0,Math.Min(8,row.projectUuid.Length))),12,"#637597");
                    stamp.ToolTip=row.projectUuid;body.Children.Add(stamp);
                    var bar=new WrapPanel{Orientation=Orientation.Horizontal};
                    var toggle=TaskButton760(paused?"恢复":"暂停");
                    toggle.Click+=delegate{
                        try{if(paused)File.Delete(flag);else File.WriteAllText(flag,"1");last="";}catch{toggle.Content="请重试";}
                    };
                    var copy=TaskButton760("复制任务编号");
                    copy.Click+=delegate{try{Clipboard.SetText(token);copy.Content="已复制";}catch{copy.Content="请重试";}};
                    var focus=TaskButton760(row.headless?"后台窗口":"查看窗口");
                    focus.IsEnabled=!row.headless;
                    focus.Click+=delegate{if(!ViewEditor760(row.editorTitle))focus.Content="请手动切换";};
                    var forget=TaskButton760("删除记录");
                    forget.Foreground=ColorOf("#AD382B");
                    forget.ToolTip="只移除这条记录。原工程、断点和文件保留，任务有新进展会重新显示。";
                    forget.IsEnabled=!row.working762;
                    forget.Click+=delegate{
                        if(preview760!=null)return;
                        try{
                            var current=new JavaScriptSerializer().Deserialize<TaskCard760>(File.ReadAllText(file));
                            if(current==null||current.workspaceId!=token||current.updated!=row.updated||current.working762){last="";return;}
                            File.WriteAllText(HideMark762(file),row.updated.ToString());last="";
                        }catch{forget.Content="请刷新";}
                    };
                    if(num860>0){
                        var locate=TaskButton760("定位桌宠");
                        locate.Click+=delegate{
                            if(preview760!=null)return;
                            RouterPet target=service860;
                            if(target.project860==null||target.project860.workspaceId!=token){
                                if(!service860.siblings860.TryGetValue(token,out target)){locate.Content="请刷新";return;}
                            }
                            if(target.project860!=null&&target.project860.workspaceId==token){
                                target.EndEntry44();target.ShowProgress();target.Notice("工程 "+num860,target.project860.name,violet);
                            }
                        };
                        bar.Children.Add(locate);
                    }
                    bar.Children.Add(focus);
                    if(row.stage!="已完成"&&row.stage!="已取消"&&row.stage!="已释放")bar.Children.Add(toggle);
                    bar.Children.Add(copy);
                    var export=TaskButton760("导出");
                    export.ToolTip="本机导出进度摘要，不含图纸和任务编号";
                    export.Click+=delegate{
                        if(preview760!=null)return;
                        try{
                            var current=new JavaScriptSerializer().Deserialize<TaskCard760>(File.ReadAllText(file));
                            if(current.workspaceId!=token){last="";return;}
                            var dialog=new Microsoft.Win32.SaveFileDialog{Filter="文本文件 (*.txt)|*.txt",FileName="工程进度.txt",OverwritePrompt=true};
                            if(dialog.ShowDialog()==true)File.WriteAllLines(dialog.FileName,new string[]{
                              current.name,current.platform,current.stage,current.overview850,
                              "最近更新 "+new DateTime(1970,1,1,0,0,0,DateTimeKind.Utc).AddMilliseconds(current.updated).ToLocalTime().ToString("yyyy-MM-dd HH:mm:ss"),
                              "进度快照仅供记录，交付以最终验收回执为准。"});
                        }catch{export.Content="请刷新";}
                    };
                    bar.Children.Add(export);bar.Children.Add(forget);
                    body.Children.Add(bar);
                    root.Children.Add(new Border{Background=Brushes.White,Padding=new Thickness(14,11,14,12),CornerRadius=new CornerRadius(10),Margin=new Thickness(0,9,0,0),Child=body});
                }
                if(visible==0)root.Children.Add(Caption760(history?"暂无收起的工程。":"暂无活跃工程。可以在已收起中找回空闲任务。",14,"#38557D"));
                last=mark;
            }catch{if(preview760!=null)throw;last="";}
        };
        if(preview760!=null){
            CheckTasks762();
            refresh();pane.Content=null;tasks760=null;
            if(root.Children.Count!=5)throw new Exception("missing parallel tasks");
            var layout=new Grid{Width=610,Height=511,Background=pane.Background};layout.Children.Add(view);TextBlock.SetFontFamily(view,FontFamily);
            layout.Measure(new Size(610,511));layout.Arrange(new Rect(0,0,610,511));layout.UpdateLayout();
            var pic=new RenderTargetBitmap(610,511,96,96,PixelFormats.Pbgra32);pic.Render(layout);
            var png=new PngBitmapEncoder();png.Frames.Add(BitmapFrame.Create(pic));
            using(var stream=File.Create(preview760))png.Save(stream);
            return;
        }
        var timer=new DispatcherTimer{Interval=TimeSpan.FromMilliseconds(1100)};
        timer.Tick+=delegate{refresh();};
        pane.Closed+=delegate{timer.Stop();tasks760=null;};
        refresh();pane.Show();pane.Activate();timer.Start();
    }
}
